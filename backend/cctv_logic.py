import os
import base64
import numpy as np
import cv2
from ultralytics import YOLO

# ─── YOLO Models ──────────────────────────────────────────────────────────────
# Standard COCO model for person/object detection
model_yolo = YOLO('yolo11n.pt')

# Weapon detection model (trained on guns, knives, etc.)
# We try to load a local weapon model; fall back to None if unavailable
WEAPON_MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", "weapon_yolo.pt")
model_weapon = None
try:
    if os.path.exists(WEAPON_MODEL_PATH):
        model_weapon = YOLO(WEAPON_MODEL_PATH)
        print(f"Loaded weapon model: {WEAPON_MODEL_PATH}")
    else:
        print("No weapon model found at models/weapon_yolo.pt — using COCO proxy detection.")
except Exception as e:
    print(f"Weapon model load error: {e}")

# ─── COCO Classes that are relevant to us ─────────────────────────────────────
# COCO classes: 0=person, 24=backpack, 26=handbag, 28=suitcase, 43=knife,
#               44=fork, 76=scissors, 39=bottle, 67=cell phone
COCO_KNIFE = 43       # knife
COCO_SCISSORS = 76    # scissors (proxy for bladed weapon)
COCO_PERSON = 0
COCO_BAGS = {24, 26, 28}  # backpack, handbag, suitcase


# ─── HSV Fire/Smoke Detection ─────────────────────────────────────────────────
def detect_fire_hsv(img: np.ndarray) -> tuple[bool, bool, float]:
    """
    Detect fire and smoke using HSV color space analysis.
    Fire: orange/red/yellow pixels with high saturation and value.
    Smoke: grey/white pixels with low saturation and medium-high value.
    Returns: (fire_detected, smoke_detected, coverage_ratio)
    """
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, w = img.shape[:2]
    total_pixels = h * w

    # Fire: hue 0-35 (red-orange-yellow), high saturation, high value
    fire_mask1 = cv2.inRange(hsv, (0, 120, 120), (35, 255, 255))
    # Also catch red wrapping at top of hue wheel (155-180)
    fire_mask2 = cv2.inRange(hsv, (155, 120, 120), (180, 255, 255))
    fire_mask = cv2.bitwise_or(fire_mask1, fire_mask2)

    # Smoke: low saturation, medium-high value (grey/white regions)
    smoke_mask = cv2.inRange(hsv, (0, 0, 80), (180, 40, 220))

    fire_pixels = cv2.countNonZero(fire_mask)
    smoke_pixels = cv2.countNonZero(smoke_mask)

    fire_ratio = fire_pixels / total_pixels
    smoke_ratio = smoke_pixels / total_pixels

    # Check for contiguous fire regions (not just scattered red pixels)
    fire_contours, _ = cv2.findContours(fire_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    large_fire_contours = [c for c in fire_contours if cv2.contourArea(c) > 800]

    fire_detected = fire_ratio > 0.03 and len(large_fire_contours) > 0
    smoke_detected = smoke_ratio > 0.25 and not fire_detected  # smoke = lot of grey without fire color

    return fire_detected, smoke_detected, max(fire_ratio, smoke_ratio)


# ─── Weapon Detection via YOLO + COCO Proxy ───────────────────────────────────
def detect_weapons_yolo(img: np.ndarray, yolo_results) -> tuple[bool, str]:
    """
    Detect weapons using:
    1. Dedicated weapon model (if loaded)
    2. COCO proxy: knife (43), scissors (76) classes from standard YOLO
    Returns: (weapon_detected, description)
    """
    # Priority: dedicated weapon model
    if model_weapon is not None:
        try:
            weapon_results = model_weapon(img, verbose=False, conf=0.35)[0]
            if len(weapon_results.boxes) > 0:
                labels = [weapon_results.names[int(b.cls[0])] for b in weapon_results.boxes]
                return True, f"Weapon detected: {', '.join(set(labels))}"
        except Exception as e:
            print(f"Weapon model inference error: {e}")

    # Fallback: COCO knife/scissors classes
    for box in yolo_results.boxes:
        cls = int(box.cls[0])
        conf = float(box.conf[0])
        if cls == COCO_KNIFE and conf > 0.4:
            return True, "Knife detected by YOLO"
        if cls == COCO_SCISSORS and conf > 0.5:
            return True, "Bladed object (scissors) detected by YOLO"

    return False, ""


# ─── Person Status Analysis ────────────────────────────────────────────────────
def analyze_persons(yolo_results, img_height: int) -> tuple[int, bool, list]:
    """
    Count persons, detect if any appear to have fallen (lying down).
    Returns: (person_count, has_fallen_person, box_list)
    """
    person_count = 0
    has_fallen = False
    person_boxes = []

    for box in yolo_results.boxes:
        cls = int(box.cls[0])
        if cls == COCO_PERSON:
            person_count += 1
            coords = box.xyxy[0].tolist()
            w = coords[2] - coords[0]
            h = coords[3] - coords[1]
            person_boxes.append(coords)
            # Fallen person heuristic: bounding box is wider than tall
            if w > h * 1.4 and h < img_height * 0.4:
                has_fallen = True

    return person_count, has_fallen, person_boxes


# ─── Main Analysis Function ────────────────────────────────────────────────────
async def analyze_cctv_frame(image_b64: str, location: str, registered_faces: list = None):
    """
    Analyze a CCTV frame using purely local YOLO + HSV detection.
    No Gemini API calls — runs 100% offline with no rate limits.
    """
    # 1. Decode image
    if "base64," in image_b64:
        image_b64 = image_b64.split("base64,")[1]

    encoded_data = np.frombuffer(base64.b64decode(image_b64), np.uint8)
    img = cv2.imdecode(encoded_data, cv2.IMREAD_COLOR)

    if img is None:
        return {"detected": False}

    img_height, img_width = img.shape[:2]

    # 2. Run standard YOLO (persons, objects)
    yolo_results = model_yolo(img, verbose=False)[0]
    suspicious_bags = []
    for box in yolo_results.boxes:
        cls = int(box.cls[0])
        if cls in COCO_BAGS:
            suspicious_bags.append(box.xyxy[0].tolist())

    # 3. Person analysis
    person_count, has_fallen, _ = analyze_persons(yolo_results, img_height)

    # 4. Weapon detection
    weapon_detected, weapon_desc = detect_weapons_yolo(img, yolo_results)

    # 5. Fire/smoke detection (HSV-based, instant, no API)
    fire_detected, smoke_detected, fire_ratio = detect_fire_hsv(img)

    # 6. Crowd density
    crowd_panic = person_count > 8  # High crowd count

    # 7. Build vision features dict
    vision_features = {
        "weapon_detected": 1 if weapon_detected else 0,
        "fire_detected": 1 if fire_detected else 0,
        "smoke_detected": 1 if smoke_detected else 0,
        "crowd_panic_visual": 1 if crowd_panic else 0,
        "authorized_person_present": False,  # Face auth removed (no Gemini)
        "authorized_username": None,
        "description": weapon_desc or ("Fire detected" if fire_detected else "Smoke detected" if smoke_detected else ""),
        "severity": "LOW"
    }

    # 8. Unauthorized person check (no face matching since we removed Gemini)
    is_restricted = "Restricted" in location
    unauthorized = 1 if (person_count > 0 and is_restricted) else 0

    result = {
        "detected": False,
        "person_count": person_count,
        "unauthorized_person": unauthorized,
        "suspicious_object_count": len(suspicious_bags),
        "vision_features": vision_features
    }

    # 9. Incident priority logic
    if weapon_detected:
        result.update({
            "detected": True,
            "incident_type": "WEAPON_THREAT",
            "severity": "CRITICAL",
            "description": f"WEAPON DETECTED by YOLO: {weapon_desc}",
            "location_specific": location
        })
        vision_features["severity"] = "CRITICAL"
    elif fire_detected:
        result.update({
            "detected": True,
            "incident_type": "FIRE",
            "severity": "CRITICAL",
            "description": f"FIRE DETECTED by HSV analysis ({fire_ratio*100:.1f}% frame coverage)",
            "location_specific": location
        })
        vision_features["severity"] = "CRITICAL"
    elif smoke_detected:
        result.update({
            "detected": True,
            "incident_type": "FIRE",
            "severity": "HIGH",
            "description": f"SMOKE DETECTED by HSV analysis ({fire_ratio*100:.1f}% grey coverage)",
            "location_specific": location
        })
        vision_features["severity"] = "HIGH"
    elif crowd_panic:
        result.update({
            "detected": True,
            "incident_type": "CROWD_PANIC",
            "severity": "HIGH",
            "description": f"HIGH CROWD DENSITY detected: {person_count} persons in frame",
            "location_specific": location
        })
        vision_features["severity"] = "HIGH"
    elif has_fallen:
        result.update({
            "detected": True,
            "incident_type": "MEDICAL",
            "severity": "CRITICAL",
            "description": "Person lying down detected — possible medical emergency",
            "location_specific": location
        })
        vision_features["severity"] = "CRITICAL"
    elif unauthorized:
        result.update({
            "detected": True,
            "incident_type": "SECURITY",
            "severity": "MEDIUM",
            "description": f"Unauthorized person in {location}",
            "location_specific": location
        })
        vision_features["severity"] = "MEDIUM"

    return result
