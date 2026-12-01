# Dr. Krishi - Integrated (Next.js + Genkit + Flask ML + ESP32)

```
ESP32 --POST sensors--> Flask ml-backend <--/api/ml proxy-- Next.js frontend --> Gemini (Genkit)
   ^---- relay commands in response ---'    leaf CNN + fertilizer RF + SQLite
```

## Run

1. **ML backend** (Python 3.10-3.13)

   ```
   cd ml-backend
   pip install -r requirements.txt
   python app.py            # http://localhost:5000
   ```

2. **Frontend** (Node 20+)

   ```
   cd frontend
   cp .env.local.example .env.local   # put your GEMINI_API_KEY
   npm install
   npm run dev                         # http://localhost:9002
   ```

3. **ESP32**: open `firmware/krishi_esp32/krishi_esp32.ino`, install ArduinoJson v7,
   set WiFi + `SERVER_URL` (your PC's LAN IP), calibrate `ADC_DRY/ADC_WET`, flash.
   Allow port 5000 through the PC firewall.

Without a Gemini key the app still shows the CNN result, sensor data and relay control.

## Relays

CH1..: water=G32, N=G25, P=G26, K=G27, pesticide=G33 (change in the .ino; names are fixed in backend).
Auto mode only starts the **water pump** (when moisture < threshold, with cooldown).
Fertilizer/pesticide relays run only on explicit button press. Every run has a hard time cap
enforced in both backend and firmware.

## Fixes made while merging

- Disease model has 38 outputs (PlantVillage), not 13, and needs raw 0-255 pixels (`/255` made every image "class 10").
- Fertilizer training matched "Phosphorus" as pH, used the `Link` column as a feature, and its fertilizer mapping never matched the CSV names. Retrained with `train_fertilizer.py`.
- Server actions body limit raised (4MB photos failed at the 1MB default); `ignoreBuildErrors` removed.
- Old `/predict` endpoint kept as an alias of `/api/sensor-data`.

## When Gemini/Genkit is used

- Leaf CNN confidence >= 65% -> answer comes only from the local CNN + soil model + built-in advice table (`frontend/src/lib/local-advice.ts`, English only). No Gemini call.
- Confidence < 65% (or ML backend down) -> Genkit/Gemini is called, with the CNN result as a hint.
- Change the limit with `CNN_CONFIDENCE_THRESHOLD=65` in `frontend/.env.local`.
