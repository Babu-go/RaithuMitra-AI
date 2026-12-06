from pathlib import Path
from io import BytesIO
import argparse
import json
import sys

import numpy as np
import tensorflow as tf
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"

# Standard target resolutions and fallbacks
IMAGE_SIZE_DEFAULT = (160, 160)

_loaded_models = {}
_loaded_classes = {}


def load_model_and_labels(crop_type: str = "paddy"):
    crop_type = (crop_type or "paddy").strip().lower()
    
    if crop_type in _loaded_models:
        return _loaded_models[crop_type], _loaded_classes[crop_type], IMAGE_SIZE_DEFAULT

    # Candidates for trained models
    model_candidate = MODELS_DIR / f"{crop_type}_disease.keras"
    labels_candidate = MODELS_DIR / f"{crop_type}_classes.json"

    if model_candidate.exists() and labels_candidate.exists():
        model = tf.keras.models.load_model(model_candidate)
        with open(labels_candidate, "r", encoding="utf-8") as f:
            classes = json.load(f)
        _loaded_models[crop_type] = model
        _loaded_classes[crop_type] = classes
        return model, classes, (160, 160)

    # Fallback to generic model if specific crop model is not found
    fallback_model_path = MODELS_DIR / "crop_disease_model.keras"
    if fallback_model_path.exists():
        fallback_classes = ["Bacterial Leaf Spot", "Cercospora Leaf Spot"]
        model = tf.keras.models.load_model(fallback_model_path)
        _loaded_models[crop_type] = model
        _loaded_classes[crop_type] = fallback_classes
        return model, fallback_classes, (224, 224)

    raise FileNotFoundError(f"No valid model found for crop '{crop_type}' in {MODELS_DIR}.")


def predict_disease(image_bytes: bytes, crop_type: str = "paddy"):
    """Predict disease class and score using the crop-specific trained model."""
    model, class_names, target_size = load_model_and_labels(crop_type)

    image = Image.open(BytesIO(image_bytes)).convert("RGB")
    image = image.resize(target_size)

    image_array = np.asarray(image, dtype=np.float32)
    image_array = np.expand_dims(image_array, axis=0)

    predictions = model.predict(image_array, verbose=0)[0]
    index = int(np.argmax(predictions))

    return {
        "disease": class_names[index],
        "score": round(float(predictions[index]) * 100, 2),
        "crop_type": crop_type,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("image_path", help="Path to an image file")
    parser.add_argument(
        "--crop",
        default="paddy",
        help="Crop type (e.g. paddy, wheat)",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print the prediction as a single JSON object",
    )
    args = parser.parse_args()

    image_path = Path(args.image_path)
    image_bytes = image_path.read_bytes()
    result = predict_disease(image_bytes, crop_type=args.crop)

    if args.json:
        print(json.dumps(result))
    else:
        print("Crop:", result.get("crop_type", args.crop))
        print("Predicted disease:", result["disease"])
        print("Model score:", f'{result["score"]:.2f}%')


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Prediction error: {exc}", file=sys.stderr)
        sys.exit(1)
