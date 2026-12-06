
from pathlib import Path

print("Starting dataset check...")

dataset_path = Path("dataset")
extensions = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

if not dataset_path.exists():
    print("ERROR: Dataset folder not found!")
else:
    total_images = 0

    for crop in sorted(dataset_path.iterdir()):
        if not crop.is_dir():
            continue

        print(f"\n{crop.name} Dataset")
        print("-" * 30)

        for disease in sorted(crop.iterdir()):
            if not disease.is_dir():
                continue

            images = [
                f for f in disease.rglob("*")
                if f.is_file()
                and f.suffix.lower() in extensions
            ]

            print(f"{disease.name}: {len(images)} images")
            total_images += len(images)

    print(f"\nTotal images: {total_images}")
    print("Dataset check completed.")
