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
> **"This is a student project, not a medical device, and must not be used to diagnose anything."**
>
> Predictions can be incorrect. This model only recognizes two selected categories (Benign Nevi and Melanoma) and may not work reliably on images different from its training data. A prediction must never replace professional medical assessment by a qualified dermatologist or healthcare professional.

---

### 1. The Problem
Skin cancer is a serious global health issue where early awareness matters. **DermaVision** explores how a compact Computer Vision model can run client-side in a web browser to classify close-up skin-lesion images between **Benign Nevi** and **Melanoma** for educational demonstration—without uploading user images to a backend server or cloud prediction API.

### 2. Dataset Source, Citation & Class Mapping
- **Dataset:** **DermaMNIST** (from **MedMNIST v2**), originally containing **7 skin-lesion categories** at `28 × 28 × 3` RGB resolution.
- **Selected binary categories:**
  - **DermaMNIST Label 5** (Melanocytic nevi) → **Model output `0`: Benign Nevi**
  - **DermaMNIST Label 4** (Melanoma) → **Model output `1`: Melanoma**
- **Dataset license:** **CC BY-NC 4.0** (Creative Commons Attribution-NonCommercial 4.0 International) for DermaMNIST (inherited from HAM10000 source terms). Used strictly for non-commercial educational coursework.
- **Official source & citations:**
  - Yang, J., Shi, R., Wei, D., Liu, Z., Zhao, L., Ke, B., Pfister, H., & Ni, B. (2023). *MedMNIST v2—A large-scale lightweight benchmark for 2D and 3D biomedical image classification.* *Scientific Data*, 10(1), 41. https://doi.org/10.1038/s41597-022-01721-8 · https://medmnist.com/
  - Original source dataset: Tschandl, P., Rosendahl, C., & Kittler, H. (2018). *The HAM10000 dataset, a large collection of multi-source dermatoscopic images of common pigmented skin lesions.* *Scientific Data*, 5, 180161. https://doi.org/10.1038/sdata.2018.161

### 3. Training Methodology
- **Environment:** Google Colab with TensorFlow and Keras.
- **Input format:** `28 × 28 × 3` RGB images normalized with `image / 255.0` (pixel values in `[0, 1]`).
- **Data augmentation:** Applied during training to expose the CNN to varied orientations/framing.
- **Training duration:** `25` epochs.
- **Data split:** Divided into **training** (used to learn weights), **validation** (used to monitor training), and **testing** (held-out split used for final evaluation) sets.

### 4. Model Architecture & Exported Size (Under 50 MB Rule)
The trained Keras 3 model (`dermavision_inference.h5`, `102,465` parameters) was converted directly into TensorFlow.js LayersModel format with exact `float32` weights (no retraining or weight changes):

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
| **Total DermaVision Model Size** | **`0.4046 MB` (`424,290` bytes)** | **0.81% of the 50 MB Homework 11 limit** |

*(The optional client-side MobileNetV2 `alpha: 0.5` filter loaded from CDN adds ~`2.8 MB`, so even combined total model weights remain ~`3.2 MB`, well under the 50 MB limit.)*

### 5. Model Evaluation Results (Dataset Test Split)
| Metric | Score | Plain-Language Meaning |
| --- | ---: | --- |
| **Test Accuracy** | **`72.57%`** | About 73 out of every 100 unseen test images were classified correctly. |
| **Test AUC** | **`0.9077`** | Strong overall ranking ability between the two classes across thresholds (`1.0` = perfect, `0.5` = random). |
| **Melanoma Recall** | **`94%`** | Caught 94% of actual Melanoma images in the test split (few missed cases). |
| **Melanoma Precision** | **`34%`** | Of images flagged as Melanoma, 34% were actually Melanoma in the test split (high false-positive rate). |

> **Note:** These metrics are results on the DermaMNIST dataset test split and **do not represent real-world clinical accuracy**.

### 6. Unsupported Image Detection
Because a binary classifier will always output a score between `0` and `1` even on unrelated objects (such as faces, guitars, flowers, or cars), DermaVision runs a **three-layer pre-check** before calling the main CNN:
1. **Face filter (`@tensorflow-models/blazeface@0.0.7` + native `FaceDetector`)** — rejects ordinary face/selfie photos from upload or webcam (~`0.45 MB`).
2. **MobileNetV2 object filter** (`@tensorflow-models/mobilenet@2.1.1`, `version: 2, alpha: 0.5`) — rejects clearly non-skin objects when strongly detected.
3. **Inclusive YCbCr colour check** — rejects mostly grayscale documents/screenshots and images with very few pixels in broad human skin/lesion colour ranges.

These checks are **imperfect** (they can falsely accept warm-colored non-skin objects or reject unusual real photos) and are **not medical validation**.

### 7. Privacy Statement
Uploaded images are processed locally in your browser and are **not uploaded to a server or cloud prediction service**. External library scripts (`@tensorflow/tfjs` and `@tensorflow-models/mobilenet`) load via CDN.

### 8. Honest Limitations
1. **Very low input resolution (`28×28`)**: Fine border texture, pigment networks, and subtle colour patterns are lost when resizing high-resolution photos down to `28×28` pixels.
2. **High false-positive rate (`34%` precision)**: Prioritizing recall (`94%`) means many benign lesions are flagged as Melanoma.
3. **Only two categories**: The model only recognizes Benign Nevi and Melanoma—it does not cover the other 5 DermaMNIST classes or other skin conditions.
4. **Domain shift & lighting**: Works best on centered, close-up dermatoscopic-style images similar to its training data; everyday smartphone photos, shadows, and varied skin tones may produce unreliable predictions.
5. **Imperfect OOD filtering**: Non-skin images that share warm skin-like tones can still bypass the pre-checks.

### 9. AI Tools & Development Process
- **Google Colab** — Cloud environment used to train the CNN model.
- **Python** — Used for model training, inspection, weight conversion, and Flask routing.
- **TensorFlow & Keras** — Used to build, train, and save `dermavision_inference.h5` (`Keras 3.15.1`).
- **TensorFlow.js (`@tensorflow/tfjs@4.22.0`)** — Runs the converted model and MobileNetV2 filter directly in the browser.
- **Flask** — Serves the integrated Homework 9 website and `/dermavision/` static files.
- **GitHub** — Version control, submission repository, and deployment source for PythonAnywhere.

### 10. My Design Choices, Testing & Understanding
- **Why a focused 2-class scope:** Instead of trying to classify all 7 DermaMNIST categories on a tiny `28×28` network, I narrowed the task to **Benign Nevi (`0`) vs. Melanoma (`1`)**. A simpler scope is easier to interpret, evaluate, and keep well below the 50 MB Homework 11 limit.
- **Why a compact CNN:** Using three small `Conv2D + BatchNormalization` blocks with `GlobalAveragePooling2D` keeps the exported model at **`0.4046 MB`** (`102,465` parameters)—small enough to load quickly on phones and laptops with no server-side inference.
- **Understanding the metrics (Recall vs. Precision trade-off):** Although overall accuracy is `72.57%`, the model has **`94%` recall** and **`34%` precision** on Melanoma. I learned this means the model prioritizes *not missing* melanoma cases in the test split, at the cost of flagging many benign lesions as Melanoma (false positives). That is why I added the **decision threshold slider** (`0.10`–`0.90`) so users can see how moving the cutoff trades sensitivity against false alarms.
- **What broke during testing & what I learned:**
  1. **Keras 3 → TensorFlow.js compatibility bug:** When first loaded in a real browser, TensorFlow.js threw a `BatchNormalization` error (`Axis -14 of input tensor...`) because `model.json` stored `"axis": [-1]` as an array instead of an integer `-1`. Fixing that configuration resolved the error without changing or retraining any learned weights.
  2. **Out-of-distribution ("Try to Break It") testing:** Uploading unrelated images like guitars, flowers, and cars still produced confident Benign Nevi / Melanoma scores because a binary sigmoid layer must always output a number between `0` and `1`. Adding a MobileNetV2 object filter and an inclusive YCbCr colour check helps reject obvious non-skin inputs, while highlighting why pre-checks are still imperfect and not medical validation.
- **What I would improve next:** Use higher-resolution images (e.g., `224×224` with transfer learning such as MobileNetV2), include an explicit *"other / unknown"* training class, evaluate class balance and fairness across diverse skin tones, and test against a larger external validation set.

---

## Running Locally
```bash
pip install -r requirements.txt
python app.py
```
Then open `http://localhost:5000/dermavision/`.
