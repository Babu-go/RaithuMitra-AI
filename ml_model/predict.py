
import tensorflow as tf
import numpy as np
from pathlib import Path

BASE_DIR = Path(__file__).parent
MODEL_PATH = BASE_DIR / "models" / "crop_disease_model.keras"
DATASET_PATH = BASE_DIR / "dataset"

# Load trained model
model = tf.keras.models.load_model(MODEL_PATH)

# Get class names in the same order used during training
class_names = sorted(
    folder.name for folder in DATASET_PATH.iterdir()
    if folder.is_dir()
)

# Ask for a leaf image
image_path = input("Enter the full path of a leaf image: ").strip().strip('"')

# Load and prepare image
image = tf.keras.utils.load_img(
    image_path, target_size=(224, 224)
)
image_array = tf.keras.utils.img_to_array(image)
image_array = np.expand_dims(image_array, axis=0)

# Predict
predictions = model.predict(image_array, verbose=0)[0]
index = int(np.argmax(predictions))

print("\nPredicted disease:", class_names[index])
print("Model score:", f"{predictions[index] * 100:.2f}%")
