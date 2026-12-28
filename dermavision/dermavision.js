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
let gatekeeperModel = null;
let faceModel = null;
let gatekeeperPromise = null;
let faceGatekeeperPromise = null;
let webcamStream = null;
let lastProbability = null; // raw sigmoid P(class = 1)
let currentObjectUrl = null;

// Curated ImageNet keywords for clearly non-skin objects/scenes.
// Intentionally excludes ambiguous textures (e.g. "band aid", "tick", "spot", "velvet", "dough")
// that MobileNet can sometimes predict on genuine close-up dermoscopic skin-lesion images.
const NON_SKIN_KEYWORDS = [
  // Musical instruments
  'guitar', 'violin', 'cello', 'piano', 'keyboard', 'drum', 'banjo', 'ukulele',
  'trumpet', 'saxophone', 'flute', 'harp', 'organ', 'accordion',
  // Vehicles
  'car', 'sports car', 'convertible', 'sedan', 'coupe', 'limousine', 'cab', 'taxi',
  'minivan', 'suv', 'truck', 'pickup', 'bus', 'tractor', 'ambulance', 'police van',
  'bicycle', 'bike', 'motorcycle', 'moped', 'scooter', 'airplane', 'airliner', 'jet',
  'boat', 'ship', 'yacht', 'canoe', 'train', 'locomotive', 'tram', 'wheel', 'tire',
  // Flowers & plants
  'flower', 'daisy', 'rose', 'sunflower', 'tulip', 'orchid', 'lily', 'lotus',
  'daffodil', 'lavender', 'bouquet', 'blossom', 'petal', 'vase', 'flowerpot',
  'pot', 'tree', 'palm', 'pine', 'forest', 'grass', 'leaf', 'fern', 'cactus',
  'lady\'s slipper', 'hip', 'rapeseed', 'corn', 'broccoli', 'cabbage', 'cauliflower',
  // Electronics & everyday objects
  'laptop', 'notebook computer', 'desktop computer', 'monitor', 'screen', 'television',
  'mouse', 'remote control', 'cellular telephone', 'smartphone', 'iphone', 'ipod',
  'camera', 'reflex camera', 'microphone', 'headphone', 'speaker', 'printer',
  'clock', 'watch', 'sunglass', 'glasses', 'umbrella', 'backpack', 'suitcase',
  // Furniture & household
  'chair', 'armchair', 'sofa', 'couch', 'table', 'desk', 'bed', 'pillow', 'lamp',
  'bookcase', 'wardrobe', 'door', 'window', 'bottle', 'wine bottle', 'water bottle',
  'cup', 'mug', 'coffee mug', 'pitcher', 'teapot', 'plate', 'bowl', 'spoon', 'fork',
  'knife', 'pan', 'frying pan', 'book', 'comic book', 'envelope', 'notebook',
  // Food & drinks
  'pizza', 'cheeseburger', 'hamburger', 'hotdog', 'sandwich', 'burrito', 'taco',
  'cake', 'cupcake', 'ice cream', 'banana', 'apple', 'orange', 'lemon', 'strawberry',
  'pineapple', 'watermelon', 'grape', 'espresso', 'coffee', 'soup', 'pasta',
  // Animals & pets
  'dog', 'puppy', 'retriever', 'terrier', 'poodle', 'bulldog', 'husky', 'shepherd',
  'beagle', 'pug', 'chihuahua', 'cat', 'kitten', 'tabby', 'persian', 'siamese',
  'bird', 'parrot', 'eagle', 'owl', 'duck', 'penguin', 'flamingo', 'swan',
  'fish', 'goldfish', 'shark', 'whale', 'dolphin', 'horse', 'zebra', 'cow', 'sheep',
  'lion', 'tiger', 'leopard', 'bear', 'panda', 'elephant', 'giraffe', 'monkey',
  'butterfly', 'dragonfly', 'bee', 'spider', 'snake', 'lizard', 'turtle', 'frog',
  // Buildings, clothing & outdoor scenes
  'building', 'house', 'church', 'mosque', 'castle', 'skyscraper', 'tower', 'bridge',
  'stadium', 'palace', 'mountain', 'alp', 'volcano', 'cliff', 'beach', 'seashore',
  'ocean', 'lake', 'river', 'waterfall', 'street', 'highway', 'fence', 'shoe',
  'sneaker', 'boot', 'hat', 'cap', 'helmet', 'shirt', 'suit', 'dress', 'tie', 'jean',
  // Portraits, facial accessories, hair & common webcam-selfie classes
  // (ImageNet-1k has no generic "face" class, so MobileNet often predicts these on webcam selfies)
  'eyeglasses', 'spectacles', 'wig', 'hair spray', 'hair slide',
  'lipstick', 'face powder', 'bow tie', 'neck brace', 'mask', 'ski mask',
  'gas mask', 'oxygen mask', 'gasmask', 'bonnet', 'shower cap', 'sombrero',
  'cowboy hat', 'beanie', 'jersey', 't-shirt', 'sweatshirt', 'cardigan', 'hoodie',
  'stole', 'scarf', 'pajama', 'bikini', 'maillot', 'bra', 'kimono',
  'groom', 'bride', 'academic gown', 'lab coat', 'trench coat', 'fur coat',
  'scuba diver', 'snorkel', 'seat belt', 'curtain', 'window shade', 'shower curtain',
  'studio couch', 'lampshade', 'bookshelf', 'wardrobe', 'headset', 'earphone',
  'toothbrush', 'comb', 'brush', 'mirror', 'hand-held computer',
];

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

    // Load optional MobileNetV2 + BlazeFace gatekeepers in the background for OOD rejection
    gatekeeperPromise = loadGatekeeper();
    faceGatekeeperPromise = loadFaceGatekeeper();
  } catch (err) {
    console.error('DermaVision model load failed:', err);
    el.metricBackend.textContent = 'Error';
    setModelStatus('error', `Could not load model: ${err.message || err}`);
  }
}

async function loadFaceGatekeeper() {
  if (typeof blazeface === 'undefined') {
    console.warn('BlazeFace script not available; falling back to native FaceDetector if supported.');
    return;
  }
  try {
    faceModel = await blazeface.load();
    console.log('DermaVision face gatekeeper ready (BlazeFace).');
  } catch (err) {
    console.warn('BlazeFace gatekeeper failed to load:', err);
    faceModel = null;
  }
}

async function loadGatekeeper() {
  if (typeof mobilenet === 'undefined') {
    console.warn('MobileNet gatekeeper script not available; falling back to pixel-distribution check.');
    return;
  }
  try {
    gatekeeperModel = await mobilenet.load({ version: 2, alpha: 0.5 });
    console.log('DermaVision OOD gatekeeper ready (MobileNetV2 alpha 0.5).');
  } catch (err) {
    console.warn('MobileNet gatekeeper failed to load; falling back to pixel-distribution check:', err);
    gatekeeperModel = null;
  }
}

function matchesNonSkinKeyword(className) {
  const normalized = className.toLowerCase();
  return NON_SKIN_KEYWORDS.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(normalized);
  });
}

async function checkHumanFace(sourceEl) {
  // 1. Cross-browser TensorFlow.js BlazeFace detector (~0.45 MB)
  if (faceModel) {
    try {
      const predictions = await faceModel.estimateFaces(sourceEl, false);
      if (predictions && predictions.length > 0) {
        const bestProb = Math.max(
          ...predictions.map((p) => (Array.isArray(p.probability) ? p.probability[0] : p.probability || 1))
        );
        if (bestProb >= 0.70) {
          return `Detected a human face (${(bestProb * 100).toFixed(0)}% match). DermaVision requires a close-up photo of an individual skin lesion, not a face or portrait.`;
        }
      }
    } catch (err) {
      console.warn('BlazeFace check skipped:', err);
    }
  }

  // 2. Fallback to native browser FaceDetector API when available (0 KB extra download).
  if (typeof window !== 'undefined' && typeof window.FaceDetector !== 'undefined') {
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const faces = await detector.detect(sourceEl);
      if (faces && faces.length > 0) {
        return 'Detected a human face. DermaVision requires a close-up photo of an individual skin lesion, not a face or portrait.';
      }
    } catch (err) {
      console.warn('Native FaceDetector check skipped:', err);
    }
  }
  return null;
}

// Rare ImageNet classes that can resemble genuine close-up dermoscopic lesions.
// Any OTHER confident ImageNet object (pen, cup, phone, blanket, hand, etc.) is rejected.
const AMBIGUOUS_LESION_LABELS = [
  'band aid',
  'tick',
  'chiton',
  'nematode',
  'flatworm',
  'sea anemone',
  'slug',
];

function isAmbiguousLesionLabel(className) {
  const normalized = className.toLowerCase();
  return AMBIGUOUS_LESION_LABELS.some((lbl) => normalized.includes(lbl));
}

async function waitForGatekeepers(timeoutMs = 4000) {
  const pending = [];
  if (gatekeeperPromise) pending.push(gatekeeperPromise);
  if (faceGatekeeperPromise) pending.push(faceGatekeeperPromise);
  if (pending.length === 0) return;

  await Promise.race([
    Promise.allSettled(pending),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

async function checkNonSkinObject(sourceEl) {
  if (!gatekeeperModel) return null;
  try {
    const predictions = await gatekeeperModel.classify(sourceEl, 5);
    for (const pred of predictions) {
      const primaryLabel = pred.className.split(',')[0].trim();
      const pct = (pred.probability * 100).toFixed(0);

      // 1. Strict block for known non-skin / selfie / everyday object keywords at low confidence
      if (matchesNonSkinKeyword(pred.className) && pred.probability >= 0.12) {
        return `Detected non-skin object ("${primaryLabel}", ${pct}% match). Please show a close-up photo of a skin lesion only.`;
      }

      // 2. Strict allowlist-style rejection: if MobileNetV2 confidently recognizes ANY
      //    unrelated everyday object (even if not in our keyword list), reject it.
      if (!isAmbiguousLesionLabel(pred.className) && pred.probability >= 0.25) {
        return `Unsupported object detected ("${primaryLabel}", ${pct}% match). DermaVision only accepts close-up skin-lesion photos.`;
      }
    }
  } catch (err) {
    console.warn('Gatekeeper classification skipped:', err);
  }
  return null;
}

function checkSkinPixelDistribution(sourceEl) {
  const size = 96;
  const offscreen = document.createElement('canvas');
  offscreen.width = size;
  offscreen.height = size;
  const ctx = offscreen.getContext('2d');
  ctx.drawImage(sourceEl, 0, 0, size, size);

  const { data } = ctx.getImageData(0, 0, size, size);
  const totalPixels = size * size;
  let colorPixels = 0;
  let skinLikePixels = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC > 14) {
      colorPixels++;
    }

    // Inclusive YCbCr chrominance check supporting light, medium, olive, brown,
    // and deep dark skin tones as well as pinkish/reddish or dark melanin lesions.
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

    lumaSum += y;
    lumaSqSum += y * y;

    const inYCbCrSkin = cb >= 70 && cb <= 134 && cr >= 124 && cr <= 184 && y >= 18;
    const inWarmDarkLesion = r >= 25 && r > g * 1.05 && r > b * 1.08 && y < 110;
    if (inYCbCrSkin || inWarmDarkLesion) {
      skinLikePixels++;
    }
  }

  const colorRatio = colorPixels / totalPixels;
  const skinRatio = skinLikePixels / totalPixels;
  const lumaMean = lumaSum / totalPixels;
  const lumaStd = Math.sqrt(Math.max(0, lumaSqSum / totalPixels - lumaMean * lumaMean));

  if (colorRatio < 0.08) {
    return 'Image appears mostly grayscale or monochrome (e.g., a document, diagram, or screenshot). Please upload a color close-up photo of a skin lesion.';
  }
  if (skinRatio < 0.55) {
    return `Only ${(skinRatio * 100).toFixed(0)}% of pixels fall within human skin/lesion color ranges. Please show a clear, close-up photo of a skin lesion.`;
  }
  if (lumaStd < 6.0) {
    return 'No clear skin lesion detected (image appears flat or uniform, like a plain wall or covered lens). Please show a centered close-up of a skin lesion.';
  }
  return null;
}

function renderUnsupported(reason, elapsedMs) {
  lastProbability = null;
  el.resultHero.className = 'result-hero unsupported';
  el.resultBadge.textContent = 'Unsupported Image';
  el.resultLabel.textContent = 'Unsupported Image';
  el.resultSubtitle.textContent = reason;
  el.probBenignVal.textContent = '—';
  el.probBenignBar.style.width = '0%';
  el.probMalignantVal.textContent = '—';
  el.probMalignantBar.style.width = '0%';
  if (typeof elapsedMs === 'number') {
    el.inferenceTime.textContent = `${elapsedMs} ms`;
  }
  updateActionButtons();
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

    // Ensure BlazeFace & MobileNetV2 gatekeepers have finished loading (up to 4s)
    // so quick webcam captures don't bypass the unsupported-image checks.
    await waitForGatekeepers(4000);

    // Multi-layer out-of-distribution (OOD) validation BEFORE calling the CNN:
    // 1. Native browser FaceDetector API rejects ordinary face/selfie images (when supported).
    // 2. MobileNetV2 object gatekeeper rejects clearly non-skin objects and selfie/portrait classes.
    // 3. Inclusive YCbCr skin/lesion pixel check rejects grayscale docs and non-skin scenes.
    const faceRejectReason = await checkHumanFace(sourceEl);
    if (faceRejectReason) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      renderUnsupported(faceRejectReason, elapsedMs);
      return;
    }

    const objectRejectReason = await checkNonSkinObject(sourceEl);
    if (objectRejectReason) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      renderUnsupported(objectRejectReason, elapsedMs);
      return;
    }

    const pixelRejectReason = checkSkinPixelDistribution(sourceEl);
    if (pixelRejectReason) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      renderUnsupported(pixelRejectReason, elapsedMs);
      return;
    }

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
