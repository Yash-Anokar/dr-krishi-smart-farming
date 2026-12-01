"""Quick command-line test of the disease model.

    python predict.py test_images/test_orange2.jpg
"""
import sys

import disease_service

path = sys.argv[1] if len(sys.argv) > 1 else "test_images/test_orange2.jpg"
with open(path, "rb") as fh:
    result = disease_service.predict(fh.read())

print(f"Image      : {path}")
print(f"Prediction : {result['label']}  ({result['confidence']:.1f}%)")
for t in result["top3"]:
    print(f"   {t['confidence']:6.2f}%  {t['label']}")
