/**
 * DermaVision AI - 100% Client-Side Skin Lesion Classifier
 * Heuser College · AS Computer Science CRP · Homework 11
 *
 * Inference runs strictly inside the user's browser via TensorFlow.js.
 * Zero images or pixel data are ever transmitted to any server.
 */

const MODEL_URL = '/dermavision/model/model.json';
const INPUT_SIZE = 28; // dermavision_inference.h5 expects [null, 28, 28, 3]

// Exact model file sizes exported from dermavision_inference.h5
const MODEL_SIZE_BYTES = 424290;
const MODEL_JSON_BYTES = 14430;
const MODEL_BIN_BYTES = 409860;
const SIZE_LIMIT_BYTES = 50 * 1024 * 1024;

// Binary sigmoid output labels (0 = Benign Nevi, 1 = Melanoma)
const CLASS_LABELS = {
  0: 'Benign Nevi',
  1: 'Melanoma',
};

let model = null;
let webcamStream = null;
let lastProbability = null; // raw sigmoid P(class = 1)
let currentObjectUrl = null;

// DOM references
const el = {
  navStatusDot: document.getElementById('navStatusDot'),
  navStatusText: document.getElementById('navStatusText'),
  metricSize: document.getElementById('metricSize'),
  metricBackend: document.getElementById('metricBackend'),
  modelStatusBox: document.getElementById('modelStatusBox'),
  modelSpinner: document.getElementById('modelSpinner'),
  modelStatusMsg: document.getElementById('modelStatusMsg'),

  tabUpload: document.getElementById('tabUpload'),
  tabWebcam: document.getElementById('tabWebcam'),
  panelUpload: document.getElementById('panelUpload'),
  panelWebcam: document.getElementById('panelWebcam'),

  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  dropPlaceholder: document.getElementById('dropPlaceholder'),
  previewWrapper: document.getElementById('previewWrapper'),
  previewImage: document.getElementById('previewImage'),

  webcamVideo: document.getElementById('webcamVideo'),
  webcamPlaceholder: document.getElementById('webcamPlaceholder'),
  btnStartCam: document.getElementById('btnStartCam'),
  btnCapture: document.getElementById('btnCapture'),
  btnStopCam: document.getElementById('btnStopCam'),
  webcamError: document.getElementById('webcamError'),
  captureCanvas: document.getElementById('captureCanvas'),

  btnAnalyze: document.getElementById('btnAnalyze'),
  btnClear: document.getElementById('btnClear'),
  modelInputCanvas: document.getElementById('modelInputCanvas'),

  inferenceTime: document.getElementById('inferenceTime'),
  resultHero: document.getElementById('resultHero'),
  resultBadge: document.getElementById('resultBadge'),
  resultLabel: document.getElementById('resultLabel'),
  resultSubtitle: document.getElementById('resultSubtitle'),
  probBenignVal: document.getElementById('probBenignVal'),
  probBenignBar: document.getElementById('probBenignBar'),
  probMalignantVal: document.getElementById('probMalignantVal'),
  probMalignantBar: document.getElementById('probMalignantBar'),

  thresholdSlider: document.getElementById('thresholdSlider'),
  thresholdVal: document.getElementById('thresholdVal'),

  budgetText: document.getElementById('budgetText'),
  budgetFill: document.getElementById('budgetFill'),
  fileJsonSize: document.getElementById('fileJsonSize'),
  fileBinSize: document.getElementById('fileBinSize'),
};

function updateSizeUI() {
  const totalMB = MODEL_SIZE_BYTES / (1024 * 1024);
  const pct = (MODEL_SIZE_BYTES / SIZE_LIMIT_BYTES) * 100;
  el.metricSize.textContent = `${totalMB.toFixed(2)} MB`;
  el.budgetText.textContent = `${totalMB.toFixed(2)} MB / 50.00 MB (${pct.toFixed(2)}%)`;
  el.budgetFill.style.width = `${Math.max(pct, 0.8).toFixed(2)}%`;
  el.fileJsonSize.textContent = `${(MODEL_JSON_BYTES / 1024).toFixed(2)} KB · Topology & manifest`;
  el.fileBinSize.textContent = `${(MODEL_BIN_BYTES / 1024).toFixed(2)} KB · Float32 weights`;
}

function setModelStatus(state, message) {
  el.modelStatusBox.className = `status-box ${state === 'ready' ? 'ready' : state === 'error' ? 'error' : ''}`;
  el.modelSpinner.style.display = state === 'loading' ? 'block' : 'none';
  el.modelStatusMsg.textContent = message;

  el.navStatusDot.className = `status-dot ${state === 'loading' ? 'loading' : state === 'error' ? 'error' : ''}`;
  el.navStatusText.textContent =
    state === 'ready'
      ? 'TF.js Ready · 100% Client-Side'
      : state === 'error'
      ? 'Model Load Error'
      : 'Loading TF.js Model…';
}

async function loadModel() {
  if (typeof tf === 'undefined') {
    setModelStatus('error', 'TensorFlow.js failed to load. Check your internet connection for the TF.js library script.');
    el.metricBackend.textContent = 'Unavailable';
    return;
  }

  try {
    setModelStatus('loading', 'Initializing TensorFlow.js and loading model weights (0.40 MB)…');
    const t0 = performance.now();
    await tf.ready();
    model = await tf.loadLayersModel(MODEL_URL);

    // Warm up the model once so the first user prediction is snappy
    tf.tidy(() => {
      const dummy = tf.zeros([1, INPUT_SIZE, INPUT_SIZE, 3]);
      model.predict(dummy);
    });

    const loadMs = Math.round(performance.now() - t0);
    const backendName = tf.getBackend().toUpperCase();
    el.metricBackend.textContent = backendName;
    setModelStatus('ready', `Model loaded in ${loadMs} ms on ${backendName}. Ready to analyze images locally.`);
    updateActionButtons();
  } catch (err) {
    console.error('DermaVision model load failed:', err);
    el.metricBackend.textContent = 'Error';
    setModelStatus('error', `Could not load model: ${err.message || err}`);
  }
}

function updateActionButtons() {
  const hasImage = !el.previewWrapper.classList.contains('hidden') && el.previewImage.src;
  el.btnAnalyze.disabled = !(model && hasImage);
  el.btnClear.disabled = !hasImage && lastProbability === null;
}

function drawToModelPreview(sourceEl) {
  const ctx = el.modelInputCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  ctx.drawImage(sourceEl, 0, 0, INPUT_SIZE, INPUT_SIZE);
}

function clearModelPreview() {
  const ctx = el.modelInputCanvas.getContext('2d');
  ctx.clearRect(0, 0, INPUT_SIZE, INPUT_SIZE);
}

function renderPrediction(probMalignant, elapsedMs) {
  lastProbability = probMalignant;
  const probBenign = 1 - probMalignant;
  const threshold = parseFloat(el.thresholdSlider.value);
  const isMalignant = probMalignant >= threshold;

  const benignPct = (probBenign * 100).toFixed(1);
  const malignantPct = (probMalignant * 100).toFixed(1);

  el.probBenignVal.textContent = `${benignPct}%`;
  el.probBenignBar.style.width = `${benignPct}%`;
  el.probMalignantVal.textContent = `${malignantPct}%`;
  el.probMalignantBar.style.width = `${malignantPct}%`;

  el.resultHero.className = `result-hero ${isMalignant ? 'malignant' : 'benign'}`;
  el.resultBadge.textContent = isMalignant
    ? `Above Threshold (${threshold.toFixed(2)})`
    : `Below Threshold (${threshold.toFixed(2)})`;
  el.resultLabel.textContent = isMalignant ? CLASS_LABELS[1] : CLASS_LABELS[0];

  const confidencePct = isMalignant ? malignantPct : benignPct;
  el.resultSubtitle.textContent =
    `Model confidence: ${confidencePct}% (raw sigmoid output: ${probMalignant.toFixed(4)}). ` +
    `Educational demo only — not a medical diagnosis.`;

  if (typeof elapsedMs === 'number') {
    el.inferenceTime.textContent = `${elapsedMs} ms`;
  }
  updateActionButtons();
}

function resetPrediction() {
  lastProbability = null;
  el.resultHero.className = 'result-hero empty';
  el.resultBadge.textContent = 'Awaiting Image';
  el.resultLabel.textContent = 'Upload or capture an image';
  el.resultSubtitle.textContent =
    'Once analyzed, the model’s binary sigmoid probability and class breakdown will appear here.';
  el.probBenignVal.textContent = '—';
  el.probBenignBar.style.width = '0%';
  el.probMalignantVal.textContent = '—';
  el.probMalignantBar.style.width = '0%';
  el.inferenceTime.textContent = '— ms';
}

async function analyzeSource(sourceEl) {
  if (!model) {
    setModelStatus('error', 'Model is not loaded yet. Please wait a moment and try again.');
    return;
  }

  try {
    drawToModelPreview(sourceEl);
    const t0 = performance.now();

    const probability = tf.tidy(() => {
      // Read 28x28 RGB pixels directly from the preview canvas and scale to [0, 1]
      const imgTensor = tf.browser
        .fromPixels(el.modelInputCanvas, 3)
        .toFloat()
        .div(255.0)
        .expandDims(0); // [1, 28, 28, 3]

      const pred = model.predict(imgTensor);
      return pred.dataSync()[0];
    });

    const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
    if (!Number.isFinite(probability)) {
      throw new Error('Model returned a non-finite output.');
    }

    renderPrediction(probability, elapsedMs);
  } catch (err) {
    console.error('Inference error:', err);
    setModelStatus('error', `Prediction failed: ${err.message || err}`);
  }
}

function handleSelectedFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    return;
  }

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
  }
  currentObjectUrl = URL.createObjectURL(file);

  el.previewImage.onload = () => {
    el.dropPlaceholder.classList.add('hidden');
    el.previewWrapper.classList.remove('hidden');
    drawToModelPreview(el.previewImage);
    resetPrediction();
    updateActionButtons();
    if (model) {
      analyzeSource(el.previewImage);
    }
  };
  el.previewImage.src = currentObjectUrl;
}

function clearImage() {
  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
  el.fileInput.value = '';
  el.previewImage.removeAttribute('src');
  el.previewWrapper.classList.add('hidden');
  el.dropPlaceholder.classList.remove('hidden');
  clearModelPreview();
  resetPrediction();
  updateActionButtons();
}

// Mode switching
function switchMode(mode) {
  const isUpload = mode === 'upload';
  el.tabUpload.classList.toggle('active', isUpload);
  el.tabUpload.setAttribute('aria-selected', String(isUpload));
  el.tabWebcam.classList.toggle('active', !isUpload);
  el.tabWebcam.setAttribute('aria-selected', String(!isUpload));
  el.panelUpload.classList.toggle('hidden', !isUpload);
  el.panelWebcam.classList.toggle('hidden', isUpload);
  if (isUpload) {
    stopCamera();
  }
}

async function startCamera() {
  el.webcamError.classList.add('hidden');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    el.webcamError.textContent = 'Webcam access is not supported in this browser.';
    el.webcamError.classList.remove('hidden');
    return;
  }

  try {
    webcamStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
      audio: false,
    });
    el.webcamVideo.srcObject = webcamStream;
    el.webcamVideo.classList.remove('hidden');
    el.webcamPlaceholder.classList.add('hidden');
    el.btnStartCam.classList.add('hidden');
    el.btnCapture.classList.remove('hidden');
    el.btnStopCam.classList.remove('hidden');
  } catch (err) {
    el.webcamError.textContent = `Camera permission denied or unavailable: ${err.message}`;
    el.webcamError.classList.remove('hidden');
  }
}

function stopCamera() {
  if (webcamStream) {
    webcamStream.getTracks().forEach((track) => track.stop());
    webcamStream = null;
  }
  el.webcamVideo.srcObject = null;
  el.webcamVideo.classList.add('hidden');
  el.webcamPlaceholder.classList.remove('hidden');
  el.btnStartCam.classList.remove('hidden');
  el.btnCapture.classList.add('hidden');
  el.btnStopCam.classList.add('hidden');
}

function captureFromWebcam() {
  if (!webcamStream || !el.webcamVideo.videoWidth) return;

  const w = el.webcamVideo.videoWidth;
  const h = el.webcamVideo.videoHeight;
  // Center-crop square frame so aspect ratio matches skin lesion crops better
  const side = Math.min(w, h);
  const sx = (w - side) / 2;
  const sy = (h - side) / 2;

  el.captureCanvas.width = side;
  el.captureCanvas.height = side;
  const ctx = el.captureCanvas.getContext('2d');
  ctx.drawImage(el.webcamVideo, sx, sy, side, side, 0, 0, side, side);

  const dataUrl = el.captureCanvas.toDataURL('image/jpeg', 0.92);
  el.previewImage.onload = () => {
    el.dropPlaceholder.classList.add('hidden');
    el.previewWrapper.classList.remove('hidden');
    updateActionButtons();
    analyzeSource(el.previewImage);
  };
  el.previewImage.src = dataUrl;
  switchMode('upload');
}

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
  updateSizeUI();
  loadModel();

  el.tabUpload.addEventListener('click', () => switchMode('upload'));
  el.tabWebcam.addEventListener('click', () => switchMode('webcam'));

  el.dropZone.addEventListener('click', () => el.fileInput.click());
  el.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      el.fileInput.click();
    }
  });
  el.fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    el.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.dropZone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    el.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.dropZone.classList.remove('dragover');
    });
  });
  el.dropZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleSelectedFile(file);
  });

  el.btnAnalyze.addEventListener('click', () => {
    if (!el.previewWrapper.classList.contains('hidden')) {
      analyzeSource(el.previewImage);
    }
  });
  el.btnClear.addEventListener('click', clearImage);

  el.btnStartCam.addEventListener('click', startCamera);
  el.btnCapture.addEventListener('click', captureFromWebcam);
  el.btnStopCam.addEventListener('click', stopCamera);

  el.thresholdSlider.addEventListener('input', () => {
    el.thresholdVal.textContent = parseFloat(el.thresholdSlider.value).toFixed(2);
    if (lastProbability !== null) {
      renderPrediction(lastProbability);
    }
  });
});

window.addEventListener('beforeunload', stopCamera);
