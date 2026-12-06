
from pathlib import Path
import json
import tensorflow as tf

# Dataset and output folders
DATASET_DIR = Path("dataset")
MODEL_DIR = Path("models")
MODEL_DIR.mkdir(exist_ok=True)

IMAGE_SIZE = (160, 160)
BATCH_SIZE = 32
EPOCHS = 8
SEED = 42

# Check TensorFlow
print("TensorFlow version:", tf.__version__)

def train_crop_model(crop_name):
    crop_path = DATASET_DIR / crop_name

    if not crop_path.exists():
        print(f"Dataset not found: {crop_path}")
        return

    print(f"\nLoading {crop_name} dataset...")

    train_ds = tf.keras.utils.image_dataset_from_directory(
        crop_path,
        validation_split=0.2,
        subset="training",
        seed=SEED,
        image_size=IMAGE_SIZE,
        batch_size=BATCH_SIZE,
        label_mode="int"
    )

    val_ds = tf.keras.utils.image_dataset_from_directory(
        crop_path,
        validation_split=0.2,
        subset="validation",
        seed=SEED,
        image_size=IMAGE_SIZE,
        batch_size=BATCH_SIZE,
        label_mode="int"
    )

    class_names = train_ds.class_names
    number_of_classes = len(class_names)

    print("Crop:", crop_name)
    print("Classes:", class_names)

    # Improve input pipeline performance
    autotune = tf.data.AUTOTUNE
    train_ds = train_ds.prefetch(autotune)
    val_ds = val_ds.prefetch(autotune)

    # Load a pretrained MobileNetV2
    base_model = tf.keras.applications.MobileNetV2(
        input_shape=(*IMAGE_SIZE, 3),
        include_top=False,
        weights="imagenet"
    )

    # Train the new classification layers first
    base_model.trainable = False

    inputs = tf.keras.Input(shape=(*IMAGE_SIZE, 3))
    x = tf.keras.applications.mobilenet_v2.preprocess_input(inputs)
    x = base_model(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.2)(x)
    outputs = tf.keras.layers.Dense(
        number_of_classes,
        activation="softmax"
    )(x)

    model = tf.keras.Model(inputs, outputs)

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )

    model.summary()

    # Save the best model based on validation loss
    model_path = MODEL_DIR / f"{crop_name.lower()}_disease.keras"

    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            str(model_path),
            monitor="val_loss",
            save_best_only=True
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=3,
            restore_best_weights=True
        )
    ]

    model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=EPOCHS,
        callbacks=callbacks
    )

    # Save class names in prediction order
    labels_path = MODEL_DIR / f"{crop_name.lower()}_classes.json"

    with open(labels_path, "w", encoding="utf-8") as file:
        json.dump(class_names, file, indent=4)

    print(f"\nSaved model: {model_path}")
    print(f"Saved labels: {labels_path}")

    # Report validation performance
    loss, accuracy = model.evaluate(val_ds, verbose=0)
    print(f"{crop_name} validation accuracy: {accuracy:.2%}")
    print(f"{crop_name} validation loss: {loss:.4f}")


if __name__ == "__main__":
    train_crop_model("Paddy")
    train_crop_model("Wheat")

    print("\nTraining process finished.")
