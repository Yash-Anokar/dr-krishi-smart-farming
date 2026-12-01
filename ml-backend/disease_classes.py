"""PlantVillage 38-class label list, in the alphabetical order used by the
`scopus_plant_disease_model.keras` model (MobileNetV2, 38 outputs).

Order verified against the bundled test images: orange leaf -> index 15
(Orange / Citrus Greening), maize leaf -> index 8 (Corn / Common Rust).
"""

# (crop, condition)  -- condition "Healthy" marks a healthy leaf
CLASSES = [
    ("Apple", "Apple Scab"),                          # 0
    ("Apple", "Black Rot"),                           # 1
    ("Apple", "Cedar Apple Rust"),                    # 2
    ("Apple", "Healthy"),                             # 3
    ("Blueberry", "Healthy"),                         # 4
    ("Cherry", "Powdery Mildew"),                     # 5
    ("Cherry", "Healthy"),                            # 6
    ("Corn", "Gray Leaf Spot"),                       # 7
    ("Corn", "Common Rust"),                          # 8
    ("Corn", "Northern Leaf Blight"),                 # 9
    ("Corn", "Healthy"),                              # 10
    ("Grape", "Black Rot"),                           # 11
    ("Grape", "Esca (Black Measles)"),                # 12
    ("Grape", "Leaf Blight (Isariopsis Leaf Spot)"),  # 13
    ("Grape", "Healthy"),                             # 14
    ("Orange", "Citrus Greening (Huanglongbing)"),    # 15
    ("Peach", "Bacterial Spot"),                      # 16
    ("Peach", "Healthy"),                             # 17
    ("Bell Pepper", "Bacterial Spot"),                # 18
    ("Bell Pepper", "Healthy"),                       # 19
    ("Potato", "Early Blight"),                       # 20
    ("Potato", "Late Blight"),                        # 21
    ("Potato", "Healthy"),                            # 22
    ("Raspberry", "Healthy"),                         # 23
    ("Soybean", "Healthy"),                           # 24
    ("Squash", "Powdery Mildew"),                     # 25
    ("Strawberry", "Leaf Scorch"),                    # 26
    ("Strawberry", "Healthy"),                        # 27
    ("Tomato", "Bacterial Spot"),                     # 28
    ("Tomato", "Early Blight"),                       # 29
    ("Tomato", "Late Blight"),                        # 30
    ("Tomato", "Leaf Mold"),                          # 31
    ("Tomato", "Septoria Leaf Spot"),                 # 32
    ("Tomato", "Spider Mites"),                       # 33
    ("Tomato", "Target Spot"),                        # 34
    ("Tomato", "Yellow Leaf Curl Virus"),             # 35
    ("Tomato", "Mosaic Virus"),                       # 36
    ("Tomato", "Healthy"),                            # 37
]

NUM_CLASSES = len(CLASSES)
assert NUM_CLASSES == 38


def describe(idx: int) -> dict:
    crop, condition = CLASSES[idx]
    return {
        "class_id": idx,
        "crop": crop,
        "condition": condition,
        "healthy": condition == "Healthy",
        "label": f"{crop} - {condition}",
    }
