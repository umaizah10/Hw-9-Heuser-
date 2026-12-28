# My Digital World — Heuser College AS CS CRP

Integrated Flask web application hosting my CS CRP projects:
- **Homework 6 (`/game/`)** — Interactive Virtual Pet game
- **Homework 8 (`/portfolio/`)** — Personal engineering portfolio
- **Homework 9 (`/api/`)** — Digital Art Museum (Art Institute of Chicago live API)
- **Homework 10 (`/embedded/`)** — ESP32 ADC 4-Channel Live Sensor Scope
- **Homework 11 (`/dermavision/`)** — **DermaVision AI** (browser-based skin lesion classifier)

Live site: https://Umaizah10.pythonanywhere.com

---

## Homework 11: DermaVision (Computer Vision in the Real World)

### ⚠️ Responsible Use & Medical Disclaimer
> **This is a student project created for educational purposes only, not a medical device, and must not be used to diagnose, screen, or treat skin cancer or any medical condition.** Model predictions can be wrong and work best on close-up images similar to the training dataset. Always consult a qualified dermatologist or healthcare professional for any skin concern.

---

### 1. The Problem
Skin cancer is one of the most common forms of cancer worldwide, and early awareness saves lives. **DermaVision** demonstrates how a compact Computer Vision model can run **entirely client-side inside a web browser** to classify close-up skin-lesion images into two educational categories (binary sigmoid output: **0 = Benign Nevi**, **1 = Melanoma**) while keeping user privacy 100% intact (images never leave the device).

### 2. Data Source & Preprocessing
- **Input format**: `28 × 28 × 3` RGB images, pixel values normalized to `[0, 1]` (`pixel / 255.0`).
- **Task scope**: Binary classification (`Dense(1, activation='sigmoid')`).
- **Dataset note**: *DermaMNIST / HAM10000-style close-up skin lesion images* (`28 × 28` RGB). *(Be sure to verify and list the exact Kaggle/MedMNIST dataset link, license, and your validation accuracy/confusion matrix from your training notebook before final submission.)*

### 3. Model Architecture & Exported Size (Under 50 MB Rule)
The original trained Keras 3 model (`dermavision_inference.h5`, **0.43 MB**, `102,465` parameters) was converted directly into TensorFlow.js LayersModel format with exact `float32` weights (no retraining required):

```
Input (28×28×3)
  → Conv2D(32, 3×3, same, relu) → BatchNormalization → MaxPooling2D(2×2)
  → Conv2D(64, 3×3, same, relu) → BatchNormalization → MaxPooling2D(2×2)
  → Conv2D(128, 3×3, same, relu) → BatchNormalization → GlobalAveragePooling2D
  → Dense(64, relu) → Dropout(0.4)
  → Dense(1, sigmoid)
```

| File | Exact Size | Purpose |
| --- | ---: | --- |
| `dermavision/model/model.json` | `14.09 KB` (`14,430` bytes) | Keras 2.15-compatible TF.js topology & weight manifest |
| `dermavision/model/group1-shard1of1.bin` | `400.25 KB` (`409,860` bytes) | Exact `float32` trained weights (`102,465 × 4` bytes) |
| **Total Downloaded Model Size** | **`0.4046 MB` (`424,290` bytes)** | **0.81% of the 50 MB Homework 11 limit** |

### 4. How It Runs 100% Client-Side
- Served as static files from `/dermavision/` inside the existing Homework 9 Flask app (`app.py`).
- No TensorFlow installation is needed on PythonAnywhere (`requirements.txt` stays lightweight: `flask`, `requests`, `gunicorn`).
- Loads `@tensorflow/tfjs@4.22.0` in the browser, supports **drag-and-drop image upload** and **live webcam capture**, shows the exact **28×28 pixel preview** fed to the CNN, and provides an interactive **decision threshold slider** (`0.10`–`0.90`).
- Zero images or pixel tensors are sent to any server.

### 5. Honest Limitations & "Try to Break It" Findings
1. **Very low resolution (`28×28`)**: Fine texture, irregular pigment networks, and sharp borders are lost when resizing high-resolution photos down to 28×28 pixels.
2. **Domain shift**: The model is trained on close-up dermoscopic-style images and performs unreliably on regular phone photos, harsh lighting, shadows, or out-of-distribution objects.
3. **Class imbalance & dataset bias**: Public medical datasets often have imbalanced classes and limited skin-tone diversity, which can affect fairness and accuracy.
4. **Overconfident wrong predictions**: Like most small CNNs, non-skin images can still produce high sigmoid scores because there is no dedicated "unknown / other" class.

### 6. AI Agents & Open-Source Tools Used
- **TensorFlow / Keras** — Original model training (`dermavision_inference.h5`, Keras 3.15.1)
- **TensorFlow.js (`@tensorflow/tfjs@4.22.0`)** — Client-side browser inference
- **Python (`h5py`, `numpy`, `flask`)** — Model export script & web server routing
- **AI coding assistant (Antigravity / Gemini)** — Assisted with inspecting the `.h5` architecture, converting weights to TF.js LayersModel format, building the `/dermavision/` UI & JS integration, updating `README.md`, and running local verification tests. All changes were reviewed and tested before submission.

---

## Running Locally
```bash
pip install -r requirements.txt
python app.py
```
Then open `http://localhost:5000/dermavision/`.
