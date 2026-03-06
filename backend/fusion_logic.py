import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier

# Define the synthetic dataset to train the fusion classifier
data = [
    # Normal cases
    {"people_count": 2, "unauth": 0, "obj": 0, "run": 0, "fall": 0, "fight": 0, "scream": 0, "alarm": 0, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 0, "label": "NORMAL"},
    {"people_count": 5, "unauth": 0, "obj": 0, "run": 0, "fall": 0, "fight": 0, "scream": 0, "alarm": 0, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 0, "label": "NORMAL"},
    
    # Crowd Panic
    {"people_count": 15, "unauth": 0, "obj": 0, "run": 1, "fall": 0, "fight": 0, "scream": 1, "alarm": 0, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 0, "label": "CROWD_PANIC"},
    {"people_count": 12, "unauth": 0, "obj": 0, "run": 1, "fall": 1, "fight": 0, "scream": 1, "alarm": 1, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 0, "label": "CROWD_PANIC"},
    
    # Weapon / Security threat
    {"people_count": 1, "unauth": 1, "obj": 0, "run": 0, "fall": 0, "fight": 0, "scream": 0, "alarm": 0, "expl": 0, "weapon": 1, "fire": 0, "smoke": 0, "gunshot": 0, "label": "WEAPON_THREAT"},
    {"people_count": 2, "unauth": 0, "obj": 0, "run": 1, "fall": 0, "fight": 0, "scream": 1, "alarm": 0, "expl": 0, "weapon": 1, "fire": 0, "smoke": 0, "gunshot": 1, "label": "WEAPON_THREAT"},
    {"people_count": 5, "unauth": 0, "obj": 0, "run": 1, "fall": 0, "fight": 1, "scream": 1, "alarm": 0, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 1, "label": "WEAPON_THREAT"},
    
    # Fire / Smoke
    {"people_count": 5, "unauth": 0, "obj": 0, "run": 1, "fall": 0, "fight": 0, "scream": 1, "alarm": 1, "expl": 0, "weapon": 0, "fire": 1, "smoke": 0, "gunshot": 0, "label": "FIRE_SMOKE"},
    {"people_count": 0, "unauth": 0, "obj": 0, "run": 0, "fall": 0, "fight": 0, "scream": 0, "alarm": 1, "expl": 0, "weapon": 0, "fire": 0, "smoke": 1, "gunshot": 0, "label": "FIRE_SMOKE"},
    {"people_count": 2, "unauth": 0, "obj": 0, "run": 1, "fall": 0, "fight": 0, "scream": 1, "alarm": 0, "expl": 0, "weapon": 0, "fire": 1, "smoke": 1, "gunshot": 0, "label": "FIRE_SMOKE"},
    
    # Medical Emergency
    {"people_count": 1, "unauth": 0, "obj": 0, "run": 0, "fall": 1, "fight": 0, "scream": 0, "alarm": 0, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 0, "label": "MEDICAL_EMERGENCY"},
    
    # Security Breach
    {"people_count": 1, "unauth": 1, "obj": 0, "run": 0, "fall": 0, "fight": 0, "scream": 0, "alarm": 0, "expl": 0, "weapon": 0, "fire": 0, "smoke": 0, "gunshot": 0, "label": "SECURITY_BREACH"},
]

df = pd.DataFrame(data)
X = df.drop(columns=["label"])
y = df["label"]

clf = RandomForestClassifier(n_estimators=100, random_state=42)
clf.fit(X, y)

def detect_incident(features_dict: dict) -> dict:
    # columns expected: ['people_count', 'unauth', 'obj', 'run', 'fall', 'fight', 'scream', 'alarm', 'expl', 'weapon', 'fire', 'smoke', 'gunshot']
    vector = [[
        features_dict.get("people_count", 0),
        features_dict.get("unauthorized_person", 0),
        features_dict.get("suspicious_object", 0),
        features_dict.get("motion_running", 0),
        features_dict.get("motion_falling", 0),
        features_dict.get("motion_fighting", 0),
        features_dict.get("audio_scream", 0),
        features_dict.get("audio_alarm", 0),
        features_dict.get("audio_explosion", 0),
        features_dict.get("vision_weapon", 0),
        features_dict.get("vision_fire", 0),
        features_dict.get("vision_smoke", 0),
        features_dict.get("audio_gunshot", 0)
    ]]
    
    vector_df = pd.DataFrame(vector, columns=X.columns)
    probas = clf.predict_proba(vector_df)[0]
    preds = clf.classes_
    top_idx = np.argmax(probas)
    
    label = preds[top_idx]
    confidence = float(probas[top_idx])
    
    if label == "NORMAL":
        return {"incident_detected": False, "incident_type": label, "confidence": round(confidence, 4)}
        
    return {"incident_detected": True, "incident_type": label, "confidence": round(confidence, 4)}
