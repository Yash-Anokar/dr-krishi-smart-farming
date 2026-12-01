// Dr. Krishi - ESP32 node: reads moisture + RS485 NPK, pushes to the Flask backend,
// and runs relay commands it gets back. Needs library: ArduinoJson (v7) via Library Manager.
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <HardwareSerial.h>

// ---------- EDIT THESE ----------
const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASSWORD";
// PC running ml-backend (same WiFi). Find IP with ipconfig / ifconfig.
const char* SERVER_URL = "http://192.168.1.50:5000/api/sensor-data";
const char* API_KEY = "";            // only if DEVICE_API_KEY is set in ml-backend/.env
// Moisture calibration: note ADC in dry air and in water, then set these
const int ADC_DRY = 3500, ADC_WET = 1400;
// --------------------------------

// Pin map (same as your bench test). Water pump = 5th channel on G32
// (G12 is a boot-strapping pin and can stop the ESP32 from booting with a relay attached).
const int MOISTURE_PIN = 34;
enum { A_WATER, A_N, A_P, A_K, A_PEST, A_COUNT };
const char* NAMES[A_COUNT] = {"water", "nitrogen", "phosphorus", "potassium", "pesticide"};
const int RELAY_PINS[A_COUNT] = {32, 25, 26, 27, 33};
const unsigned long MAX_MS[A_COUNT] = {3600000UL, 60000UL, 60000UL, 60000UL, 60000UL}; // hard caps
#define RELAY_ACTIVE_LOW 1
const int RS485_RX = 16, RS485_TX = 17, RS485_DE_RE = 4;
const unsigned long PUSH_EVERY_MS = 5000;

HardwareSerial rs485(2);
unsigned long offAt[A_COUNT] = {0};
bool relayOn[A_COUNT] = {false};
unsigned long lastPush = 0;

void setRelay(int i, bool on) {
  relayOn[i] = on;
  digitalWrite(RELAY_PINS[i], on ? (RELAY_ACTIVE_LOW ? LOW : HIGH) : (RELAY_ACTIVE_LOW ? HIGH : LOW));
}

uint16_t modbusCRC(const uint8_t* buf, uint8_t len) {
  uint16_t crc = 0xFFFF;
  for (uint8_t p = 0; p < len; p++) {
    crc ^= buf[p];
    for (int i = 0; i < 8; i++) crc = (crc & 1) ? (crc >> 1) ^ 0xA001 : crc >> 1;
  }
  return crc;
}

bool readNPK(int& n, int& p, int& k) {
  uint8_t req[8] = {0x01, 0x03, 0x00, 0x1E, 0x00, 0x03, 0, 0};
  uint16_t crc = modbusCRC(req, 6);
  req[6] = crc & 0xFF; req[7] = crc >> 8;
  while (rs485.available()) rs485.read();
  digitalWrite(RS485_DE_RE, HIGH); delayMicroseconds(200);
  rs485.write(req, 8); rs485.flush();
  delayMicroseconds(200); digitalWrite(RS485_DE_RE, LOW);
  uint8_t r[16]; int len = 0; unsigned long t = millis();
  while (millis() - t < 500 && len < 16) if (rs485.available()) r[len++] = rs485.read();
  if (len < 11 || r[0] != 1 || r[1] != 3 || r[2] != 6) return false;
  if (modbusCRC(r, 9) != (uint16_t)(r[9] | (r[10] << 8))) return false; // reject corrupt frames
  n = (r[3] << 8) | r[4]; p = (r[5] << 8) | r[6]; k = (r[7] << 8) | r[8];
  return true;
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA); WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long t = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t < 15000) delay(250);
  Serial.println(WiFi.status() == WL_CONNECTED ? "WiFi OK " + WiFi.localIP().toString() : "WiFi failed");
}

void pushAndApply() {
  int raw = analogRead(MOISTURE_PIN);
  int moisture = constrain(map(raw, ADC_DRY, ADC_WET, 0, 100), 0, 100);
  int n, p, k; bool ok = readNPK(n, p, k);

  JsonDocument doc;
  doc["device_id"] = "esp32-1";
  doc["moisture"] = moisture; doc["moisture_raw"] = raw;
  if (ok) { doc["nitrogen"] = n; doc["phosphorus"] = p; doc["potassium"] = k; }
  JsonObject rel = doc["relays"].to<JsonObject>();
  for (int i = 0; i < A_COUNT; i++) rel[NAMES[i]] = relayOn[i] ? 1 : 0;
  String body; serializeJson(doc, body);
  Serial.printf("moisture %d%% (raw %d) NPK %s\n", moisture, raw, ok ? "ok" : "read failed");

  HTTPClient http; http.setTimeout(6000);
  http.begin(SERVER_URL); http.addHeader("Content-Type", "application/json");
  if (strlen(API_KEY)) http.addHeader("X-API-Key", API_KEY);
  int code = http.POST(body);
  if (code == 200) {
    JsonDocument res;
    if (!deserializeJson(res, http.getString())) {
      for (JsonObject c : res["commands"].as<JsonArray>()) {
        const char* a = c["actuator"];
        for (int i = 0; i < A_COUNT; i++) if (!strcmp(a, NAMES[i])) {
          if (c["on"]) {
            unsigned long ms = min((unsigned long)c["duration_sec"].as<int>() * 1000UL, MAX_MS[i]);
            offAt[i] = millis() + ms; setRelay(i, true);
            Serial.printf("%s ON for %lus\n", a, ms / 1000);
          } else { setRelay(i, false); Serial.printf("%s OFF\n", a); }
        }
      }
    }
  } else Serial.printf("POST failed: %d\n", code);
  http.end();
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12); analogSetPinAttenuation(MOISTURE_PIN, ADC_11db);
  for (int i = 0; i < A_COUNT; i++) { pinMode(RELAY_PINS[i], OUTPUT); setRelay(i, false); }
  pinMode(RS485_DE_RE, OUTPUT); digitalWrite(RS485_DE_RE, LOW);
  rs485.begin(9600, SERIAL_8N1, RS485_RX, RS485_TX);
  connectWifi();
}

void loop() {
  // Fail-safe: relays switch off on their own timer even if WiFi/server is gone
  for (int i = 0; i < A_COUNT; i++)
    if (relayOn[i] && (long)(millis() - offAt[i]) >= 0) { setRelay(i, false); Serial.printf("%s timer OFF\n", NAMES[i]); }
  if (millis() - lastPush >= PUSH_EVERY_MS) {
    lastPush = millis();
    connectWifi();
    if (WiFi.status() == WL_CONNECTED) pushAndApply();
  }
  delay(20);
}
