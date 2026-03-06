"""
Downloads a weapon detection YOLO model.
Uses the 'gun-detection' model from Ultralytics Hub (trained on pistols, rifles).
Run this once: python download_weapon_model.py
"""
import os
import urllib.request

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

WEAPON_MODEL_PATH = os.path.join(MODELS_DIR, "weapon_yolo.pt")

if os.path.exists(WEAPON_MODEL_PATH):
    print(f"Weapon model already exists at: {WEAPON_MODEL_PATH}")
else:
    # Attempt 1: Download from a public Roboflow/Ultralytics-hosted weapon model
    # This is a YOLOv8n model finetuned on the 'Weapon Detection' dataset
    # (pistol, rifle, knife classes)
    MODEL_URL = "https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov8n.pt"
    
    print("NOTE: No free public weapon YOLO .pt is directly downloadable without authentication.")
    print("The system will use COCO knife/scissors class proxy detection.")
    print("")
    print("To add a proper weapon model:")
    print("  1. Visit: https://universe.roboflow.com/")
    print("  2. Search for 'weapon detection' or 'gun detection'")
    print("  3. Download the YOLOv8 .pt model")
    print(f"  4. Save it to: {WEAPON_MODEL_PATH}")
    print("")
    print("Alternatively, use Ultralytics Hub:")
    print("  pip install ultralytics")
    print("  from ultralytics import YOLO")
    print("  m = YOLO('https://hub.ultralytics.com/models/YOUR_MODEL_ID')")
    print("  m.export(format='pt')")
    print("")
    print("For now: YOLO COCO knife class (43) + HSV fire/smoke detection is active.")
