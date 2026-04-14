"""
UHI CNN Training Script
========================
Trains EfficientNetB0-based model for UHI zone classification.
Input: 5-channel patches [LST, NDVI, NDBI, NDWI, ISA]
Output: 3-class (High/Medium/Low UHI)

Usage:
    python train_cnn.py --city chennai --epochs 30 --output uhi_cnn_model.h5
"""

import argparse
import os
import sys
import numpy as np

# Suppress TF logs
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"


def generate_synthetic_patches(n_samples: int = 2000,
                                patch_size: int = 64,
                                n_channels: int = 5,
                                seed: int = 42) -> tuple:
    """
    Generate synthetic 5-channel training patches.
    Channels: [LST, NDVI, NDBI, NDWI, ISA]
    Labels: 0=Low, 1=Medium, 2=High UHI
    """
    rng = np.random.RandomState(seed)
    X = np.zeros((n_samples, patch_size, patch_size, n_channels), dtype=np.float32)
    y = np.zeros(n_samples, dtype=np.int32)

    x_g, y_g = np.meshgrid(np.linspace(-1, 1, patch_size),
                             np.linspace(-1, 1, patch_size))
    dist = np.sqrt(x_g ** 2 + y_g ** 2)

    for i in range(n_samples):
        label = i % 3  # 0=Low, 1=Medium, 2=High
        y[i] = label

        intensity = [0.2, 0.5, 0.9][label]
        noise_scale = 0.1

        # LST: higher for high UHI
        lst_base = 25 + 15 * intensity * np.exp(-dist ** 2 / 0.5)
        X[i, :, :, 0] = (lst_base + rng.randn(patch_size, patch_size) * noise_scale * 5) / 50.0

        # NDVI: lower for high UHI (less vegetation)
        ndvi = 0.6 - 0.5 * intensity * np.exp(-dist ** 2 / 0.4)
        X[i, :, :, 1] = ndvi + rng.randn(patch_size, patch_size) * noise_scale

        # NDBI: higher for high UHI (more built-up)
        ndbi = -0.2 + 0.6 * intensity * np.exp(-dist ** 2 / 0.3)
        X[i, :, :, 2] = ndbi + rng.randn(patch_size, patch_size) * noise_scale

        # NDWI: lower for high UHI (less water)
        ndwi = 0.3 - 0.4 * intensity
        X[i, :, :, 3] = ndwi + rng.randn(patch_size, patch_size) * noise_scale

        # ISA: higher for high UHI
        isa = 0.1 + 0.8 * intensity * np.exp(-dist ** 2 / 0.4)
        X[i, :, :, 4] = np.clip(isa + rng.randn(patch_size, patch_size) * noise_scale, 0, 1)

    return X, y


def build_model(patch_size: int = 64, n_channels: int = 5, n_classes: int = 3):
    """Build EfficientNetB0 with custom 5-channel input head."""
    try:
        import tensorflow as tf
        from tensorflow.keras import layers, Model
        from tensorflow.keras.applications import EfficientNetB0
    except ImportError:
        print("TensorFlow not installed. Run: pip install tensorflow")
        sys.exit(1)

    # Input layer for 5-channel data
    inputs = layers.Input(shape=(patch_size, patch_size, n_channels))

    # Project 5 channels → 3 channels (RGB-like) for EfficientNet
    x = layers.Conv2D(3, 1, padding="same", activation="relu")(inputs)

    # EfficientNetB0 backbone (pretrained on ImageNet)
    backbone = EfficientNetB0(include_top=False, weights="imagenet",
                               input_shape=(patch_size, patch_size, 3))
    backbone.trainable = False  # Freeze initially

    x = backbone(x)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.BatchNormalization()(x)
    x = layers.Dropout(0.3)(x)
    x = layers.Dense(128, activation="relu")(x)
    x = layers.Dropout(0.2)(x)
    outputs = layers.Dense(n_classes, activation="softmax")(x)

    model = Model(inputs, outputs)
    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )
    return model


def compute_gradcam(model, img_array: np.ndarray, class_idx: int = None) -> np.ndarray:
    """
    Generate Grad-CAM heatmap for a single patch.

    Args:
        model: trained Keras model
        img_array: (1, H, W, C) float32 array
        class_idx: target class (None = predicted class)

    Returns:
        (H, W) float32 heatmap in [0, 1]
    """
    import tensorflow as tf

    # Find last conv layer
    last_conv = None
    for layer in reversed(model.layers):
        if isinstance(layer, tf.keras.layers.Conv2D):
            last_conv = layer.name
            break

    if last_conv is None:
        return np.zeros(img_array.shape[1:3], dtype=np.float32)

    grad_model = tf.keras.Model(
        inputs=model.inputs,
        outputs=[model.get_layer(last_conv).output, model.output]
    )

    with tf.GradientTape() as tape:
        conv_outputs, predictions = grad_model(img_array)
        if class_idx is None:
            class_idx = int(tf.argmax(predictions[0]))
        loss = predictions[:, class_idx]

    grads = tape.gradient(loss, conv_outputs)
    pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
    conv_outputs = conv_outputs[0]
    heatmap = conv_outputs @ pooled_grads[..., tf.newaxis]
    heatmap = tf.squeeze(heatmap).numpy()
    heatmap = np.maximum(heatmap, 0)
    if heatmap.max() > 0:
        heatmap /= heatmap.max()

    # Resize to input size
    from PIL import Image
    h, w = img_array.shape[1:3]
    heatmap_img = Image.fromarray((heatmap * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)
    return np.array(heatmap_img, dtype=np.float32) / 255.0


def train(args):
    import tensorflow as tf

    print(f"Generating training data ({args.samples} samples)...")
    X, y = generate_synthetic_patches(n_samples=args.samples, patch_size=args.patch_size)

    # Split
    n = len(X)
    idx = np.random.permutation(n)
    train_end = int(0.7 * n)
    val_end = int(0.85 * n)

    X_train, y_train = X[idx[:train_end]], y[idx[:train_end]]
    X_val, y_val = X[idx[train_end:val_end]], y[idx[train_end:val_end]]
    X_test, y_test = X[idx[val_end:]], y[idx[val_end:]]

    print(f"Train: {len(X_train)}, Val: {len(X_val)}, Test: {len(X_test)}")

    model = build_model(patch_size=args.patch_size)
    model.summary()

    callbacks = [
        tf.keras.callbacks.EarlyStopping(patience=5, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(patience=3, factor=0.5),
    ]

    print(f"\nTraining for up to {args.epochs} epochs...")
    history = model.fit(
        X_train, y_train,
        validation_data=(X_val, y_val),
        epochs=args.epochs,
        batch_size=32,
        callbacks=callbacks,
        verbose=1
    )

    # Fine-tune: unfreeze backbone
    print("\nFine-tuning backbone...")
    for layer in model.layers:
        layer.trainable = True
    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-5),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )
    model.fit(
        X_train, y_train,
        validation_data=(X_val, y_val),
        epochs=10,
        batch_size=32,
        callbacks=callbacks,
        verbose=1
    )

    # Evaluate
    test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
    print(f"\nTest accuracy: {test_acc:.4f}, Test loss: {test_loss:.4f}")

    # Save
    model.save(args.output)
    print(f"Model saved to {args.output}")

    # Demo Grad-CAM
    sample = X_test[:1]
    heatmap = compute_gradcam(model, sample)
    print(f"Grad-CAM heatmap shape: {heatmap.shape}, max: {heatmap.max():.3f}")

    return model


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train UHI CNN")
    parser.add_argument("--city", default="chennai")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--samples", type=int, default=2000)
    parser.add_argument("--patch_size", type=int, default=64)
    parser.add_argument("--output", default="uhi_cnn_model.h5")
    args = parser.parse_args()

    train(args)
