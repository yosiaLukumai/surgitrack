#include <Arduino.h>
#include <TFT_eSPI.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include "rfid.h"

// ── Config — edit for your environment ────────────────────────────
#define WIFI_SSID    "Winnie"
#define WIFI_PASS    "Frida@2020"
#define MQTT_HOST    "broker.emqx.io"
#define MQTT_PORT    1883
#define DEVICE_ID    "1"

// ── MQTT Topics ───────────────────────────────────────────────────
#define T_STATUS     "surgitrack/" DEVICE_ID "/status"
#define T_SCAN_TAG   "surgitrack/" DEVICE_ID "/scan/tag"
#define T_CMD_MODE   "surgitrack/" DEVICE_ID "/cmd/mode"
#define T_CMD_OP     "surgitrack/" DEVICE_ID "/cmd/operation"
#define T_CMD_SEARCH "surgitrack/" DEVICE_ID "/cmd/search"

// ── Pins ──────────────────────────────────────────────────────────
#define PIN_BUTTON  35   // input-only pin — external 10kΩ pull-up required
#define PIN_BUZZER  14
#define PIN_LED1    27
#define PIN_LED2    26

// ── Display ───────────────────────────────────────────────────────
TFT_eSPI tft = TFT_eSPI();

#define C_BG    0x0000
#define C_HDR   0x10A4       // Dark navy-gray
#define C_WHITE TFT_WHITE
#define C_CYAN  TFT_CYAN
#define C_GREEN 0x0654       // Aquamarine — ready/positive states
#define C_GRAY  0x8410
#define C_DGRAY 0x4208

#define SCR_W 160
#define SCR_H 128

// ── App State ─────────────────────────────────────────────────────
enum AppMode { MODE_CONNECTING, MODE_SCAN, MODE_SEARCH };

AppMode appMode       = MODE_CONNECTING;
String  operationName = "";
String  searchEPC     = "";
bool    needsRedraw   = true;

// Button — two-variable debounce (handles input-only GPIO 35)
bool          btnRaw       = HIGH;
bool          btnStable    = HIGH;
unsigned long lastDebounce = 0;
#define DEBOUNCE_MS 50

// Reconnect + heartbeat timers
unsigned long lastMqttRetry = 0;
unsigned long lastWifiRetry = 0;
unsigned long lastHeartbeat = 0;
#define MQTT_RETRY_MS  5000
#define WIFI_RETRY_MS  5000
#define HEARTBEAT_MS  30000

// Tag display state
String        lastTagEPC      = "";
int8_t        lastTagRSSI     = 0;
unsigned long lastTagTime     = 0;
bool          tagDisplayDirty = false;
#define TAG_DISPLAY_MS 2000   // ms to show last tag before reverting to idle

// ── Network ───────────────────────────────────────────────────────
WiFiClient   netClient;
PubSubClient mqtt(netClient);

// ── Drawing helpers ───────────────────────────────────────────────
void drawMedCross(int x, int y, int s, uint16_t col) {
    int t = s / 3;
    tft.fillRect(x + t, y,     t, s, col);
    tft.fillRect(x,     y + t, s, t, col);
}

// Shared header: "SurgiTrack" title + mode subtitle + cyan accent bar
void drawHeader(const char* subtitle) {
    tft.fillRect(0, 0, SCR_W, 38, C_HDR);
    drawMedCross(8, 6, 22, C_WHITE);

    tft.setTextColor(C_WHITE);
    tft.setTextSize(2);
    tft.setCursor(34, 6);
    tft.print("SurgiTrack");

    if (subtitle[0] != '\0') {
        tft.setTextColor(C_CYAN);
        tft.setTextSize(1);
        tft.setCursor(34, 26);
        tft.print(subtitle);
    }

    tft.fillRect(0, 38, SCR_W, 2, C_CYAN);
}

// Small status dot in footer — green=connected, dim=disconnected
void drawStatusDot(bool connected) {
    tft.fillCircle(SCR_W - 8, 103, 4, connected ? C_GREEN : C_DGRAY);
}

void drawScalpel(int cx, int cy, uint16_t blade, uint16_t guard, uint16_t handle) {
    tft.fillRoundRect(cx - 42, cy - 3, 38, 7, 2, handle);
    tft.fillRect(cx - 5, cy - 5, 5, 11, guard);
    tft.fillTriangle(cx, cy - 4, cx + 22, cy, cx, cy + 5, blade);
}

void drawPulseLine(int y0, uint16_t col) {
    tft.drawFastHLine(0,  y0,      50, col);
    tft.drawLine(50, y0,  53, y0 - 5,  col);
    tft.drawLine(53, y0 - 5,  56, y0,  col);
    tft.drawFastHLine(56, y0,       6,  col);
    tft.drawLine(62, y0,  66, y0 - 18, col);
    tft.drawLine(66, y0 - 18, 70, y0 + 10, col);
    tft.drawLine(70, y0 + 10, 74, y0,  col);
    tft.drawFastHLine(74, y0, SCR_W - 74, col);
}

// Partial redraw — only the status zone (y=65–91), called after each scan
// cycle and on revert. Avoids full screen flicker on rapid tag reads.
void updateTagDisplay() {
    bool hasTag = (lastTagEPC.length() > 0 &&
                   millis() - lastTagTime < TAG_DISPLAY_MS);

    tft.fillRect(0, 65, SCR_W, 27, C_BG);
    tft.setTextSize(1);

    if (appMode == MODE_SEARCH) {
        bool found = hasTag && lastTagEPC.equalsIgnoreCase(searchEPC);
        if (found) {
            tft.fillCircle(14, 70, 4, C_GREEN);
            tft.setTextColor(C_GREEN);
            tft.setCursor(22, 66);
            tft.print("FOUND!");
            tft.setTextColor(C_WHITE);
            tft.setCursor(10, 79);
            tft.print(lastTagEPC.substring(0, 24));
        } else if (hasTag) {
            tft.fillCircle(14, 70, 4, C_DGRAY);
            tft.setTextColor(C_DGRAY);
            tft.setCursor(22, 66);
            tft.print("Not target");
            tft.setCursor(10, 79);
            tft.print(lastTagEPC.substring(0, 24));
        } else {
            tft.fillCircle(14, 76, 4, C_CYAN);
            tft.setTextColor(C_CYAN);
            tft.setCursor(22, 72);
            tft.print("Scanning...");
        }
    } else {
        if (hasTag) {
            tft.fillCircle(14, 70, 4, C_GREEN);
            tft.setTextColor(C_GREEN);
            tft.setCursor(22, 66);
            tft.print("Detected");
            tft.setTextColor(C_WHITE);
            tft.setCursor(10, 79);
            tft.print(lastTagEPC.substring(0, 24));
        } else {
            tft.fillCircle(14, 76, 4, C_GREEN);
            tft.setTextColor(C_GREEN);
            tft.setCursor(22, 72);
            tft.print("Ready to scan");
        }
    }
}

// ── Screens ───────────────────────────────────────────────────────
void welcomeScreen() {
    tft.fillScreen(C_BG);

    // Header (self-contained — no subtitle on boot)
    tft.fillRect(0, 0, SCR_W, 36, C_HDR);
    drawMedCross(8, 8, 20, C_WHITE);
    tft.setTextColor(C_WHITE);
    tft.setTextSize(2);
    tft.setCursor(34, 10);
    tft.print("SurgiTrack");
    tft.fillRect(0, 36, SCR_W, 2, C_CYAN);

    // Body
    tft.setTextSize(1);
    tft.setTextColor(C_GRAY);
    tft.setCursor(10, 45);
    tft.print("Surgical Instrument");
    tft.setCursor(10, 55);
    tft.print("Tracking System");
    drawScalpel(120, 70, C_WHITE, C_CYAN, C_GRAY);
    drawPulseLine(82, C_CYAN);

    // Boot progress bar
    tft.drawFastHLine(0, 95, SCR_W, C_DGRAY);
    int barX = 6, barY = 103, barW = SCR_W - 12, barH = 10;
    tft.drawRoundRect(barX, barY, barW, barH, 5, C_DGRAY);
    tft.setTextColor(C_DGRAY);
    tft.setCursor(6, 118);
    tft.print("Initializing...");
    for (int i = 0; i <= barW - 4; i++) {
        tft.fillRoundRect(barX + 2, barY + 2, i, barH - 4, 3, C_CYAN);
        if (i % 6 == 0) delay(18);
    }

    tone(PIN_BUZZER, 880, 80);  delay(100);
    tone(PIN_BUZZER, 1320, 120); delay(150);
    digitalWrite(PIN_LED1, HIGH); digitalWrite(PIN_LED2, HIGH);
    delay(250);
    digitalWrite(PIN_LED1, LOW);  digitalWrite(PIN_LED2, LOW);

    tft.fillRect(6, 118, 100, 8, C_BG);
    tft.setTextColor(C_GREEN);
    tft.setCursor(6, 118);
    tft.print("Ready");
    delay(800);
}

void drawConnectingScreen() {
    tft.fillScreen(C_BG);
    drawHeader("Connecting...");

    tft.setTextSize(1);
    tft.setTextColor(C_GRAY);
    tft.setCursor(10, 50);
    tft.print("WiFi: " WIFI_SSID);
    tft.setCursor(10, 64);
    tft.print("MQTT: " MQTT_HOST);

    tft.drawFastHLine(0, 92, SCR_W, C_DGRAY);
    tft.setTextColor(C_DGRAY);
    tft.setCursor(6, 100);
    tft.print(DEVICE_ID);
}

void drawScanScreen() {
    tft.fillScreen(C_BG);
    drawHeader("SCAN MODE");

    tft.setTextSize(1);

    tft.setTextColor(C_DGRAY);
    tft.setCursor(10, 48);
    tft.print("OPERATION");

    tft.setCursor(10, 58);
    if (operationName.length() > 0) {
        tft.setTextColor(C_WHITE);
        tft.print(operationName.substring(0, 24));
    } else {
        tft.setTextColor(C_DGRAY);
        tft.print("No active operation");
    }

    updateTagDisplay();

    // Footer
    tft.drawFastHLine(0, 92, SCR_W, C_DGRAY);
    tft.setTextColor(C_DGRAY);
    tft.setCursor(6, 100);
    tft.print(DEVICE_ID);
    drawStatusDot(mqtt.connected());
    tft.setCursor(6, 112);
    tft.print("[ btn: Search mode ]");
}

void drawSearchScreen() {
    tft.fillScreen(C_BG);
    drawHeader("SEARCH");

    tft.setTextSize(1);

    tft.setTextColor(C_DGRAY);
    tft.setCursor(10, 48);
    tft.print("TARGET EPC");

    tft.setCursor(10, 58);
    if (searchEPC.length() > 0) {
        tft.setTextColor(C_CYAN);
        tft.print(searchEPC.substring(0, 24));
    } else {
        tft.setTextColor(C_DGRAY);
        tft.print("Waiting for server...");
    }

    updateTagDisplay();

    // Footer
    tft.drawFastHLine(0, 92, SCR_W, C_DGRAY);
    tft.setTextColor(C_DGRAY);
    tft.setCursor(6, 100);
    tft.print(DEVICE_ID);
    drawStatusDot(mqtt.connected());
    tft.setCursor(6, 112);
    tft.print("[ btn: Scan mode  ]");
}

void drawCurrentScreen() {
    switch (appMode) {
        case MODE_SCAN:       drawScanScreen();       break;
        case MODE_SEARCH:     drawSearchScreen();     break;
        case MODE_CONNECTING: drawConnectingScreen(); break;
    }
}

// ── RFID tag callback ─────────────────────────────────────────────
void onTagFound(const String& epc, int8_t rssi) {
    if (!mqtt.connected()) return;

    // Record for display
    lastTagEPC      = epc;
    lastTagRSSI     = rssi;
    lastTagTime     = millis();
    tagDisplayDirty = true;

    // Publish to backend
    char payload[80];
    snprintf(payload, sizeof(payload),
             "{\"epc\":\"%s\",\"rssi\":%d}", epc.c_str(), rssi);
    mqtt.publish(T_SCAN_TAG, payload);

    // Search mode: loud alert if target EPC matched
    if (appMode == MODE_SEARCH &&
        searchEPC.length() > 0 &&
        epc.equalsIgnoreCase(searchEPC)) {
        tone(PIN_BUZZER, 1760, 100); delay(120);
        tone(PIN_BUZZER, 2600, 250);
        digitalWrite(PIN_LED1, HIGH); digitalWrite(PIN_LED2, HIGH);
        delay(300);
        digitalWrite(PIN_LED1, LOW);  digitalWrite(PIN_LED2, LOW);
    } else {
        // Normal scan: short beep + LED flash
        tone(PIN_BUZZER, 1100, 50);
        digitalWrite(PIN_LED1, HIGH);
        delay(60);
        digitalWrite(PIN_LED1, LOW);
    }
}

// ── MQTT ──────────────────────────────────────────────────────────
void publishStatus(const char* state) {
    char buf[80];
    snprintf(buf, sizeof(buf), "{\"device\":\"%s\",\"status\":\"%s\"}", DEVICE_ID, state);
    mqtt.publish(T_STATUS, buf, true);  // retained — broker remembers last state
}

void onMqttMessage(char* topic, byte* payload, unsigned int len) {
    // payload is NOT null-terminated — copy safely
    char val[128] = {0};
    memcpy(val, payload, min(len, (unsigned int)127));

    String t      = String(topic);
    String valStr = String(val);

    if (t == T_CMD_MODE) {
        AppMode prev = appMode;
        appMode      = (valStr == "search") ? MODE_SEARCH : MODE_SCAN;
        needsRedraw  = (appMode != prev);
    }
    else if (t == T_CMD_OP) {
        operationName = valStr;
        if (appMode == MODE_SCAN) needsRedraw = true;
    }
    else if (t == T_CMD_SEARCH) {
        searchEPC = valStr;
        if (appMode == MODE_SEARCH) needsRedraw = true;
    }
}

bool connectMQTT() {
    String clientId = "surgitrack-" + String(DEVICE_ID);
    bool ok = mqtt.connect(
        clientId.c_str(),
        nullptr, nullptr,
        T_STATUS, 0, true,                     // LWT
        "{\"status\":\"offline\"}"
    );
    if (ok) {
        mqtt.subscribe(T_CMD_MODE);
        mqtt.subscribe(T_CMD_OP);
        mqtt.subscribe(T_CMD_SEARCH);
        publishStatus("online");
    }
    return ok;
}

// ── Button ────────────────────────────────────────────────────────
void handleButton() {
    bool reading = digitalRead(PIN_BUTTON);

    if (reading != btnRaw) {
        lastDebounce = millis();
        btnRaw = reading;
    }

    if ((millis() - lastDebounce) > DEBOUNCE_MS) {
        // Detect falling edge: stable HIGH → raw LOW = button pressed
        if (btnStable == HIGH && btnRaw == LOW) {
            if      (appMode == MODE_SCAN)   appMode = MODE_SEARCH;
            else if (appMode == MODE_SEARCH) appMode = MODE_SCAN;
            needsRedraw = true;
        }
        btnStable = btnRaw;
    }
}

// ── Setup ─────────────────────────────────────────────────────────
void setup() {
    Serial.begin(115200);

    pinMode(PIN_BUTTON, INPUT);
    pinMode(PIN_BUZZER, OUTPUT);
    pinMode(PIN_LED1,   OUTPUT);
    pinMode(PIN_LED2,   OUTPUT);

    rfid_init();

    tft.init();
    tft.setRotation(1);
    welcomeScreen();

    drawConnectingScreen();

    WiFi.begin(WIFI_SSID, WIFI_PASS);
    unsigned long t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < 10000) {
        delay(500);
    }

    if (WiFi.status() == WL_CONNECTED) {
        mqtt.setServer(MQTT_HOST, MQTT_PORT);
        mqtt.setCallback(onMqttMessage);
        connectMQTT();
    }

    appMode     = MODE_SCAN;
    needsRedraw = true;
}

// ── Loop ──────────────────────────────────────────────────────────
void loop() {
    unsigned long now = millis();

    if (WiFi.status() != WL_CONNECTED) {
        if (now - lastWifiRetry > WIFI_RETRY_MS) {
            WiFi.reconnect();
            lastWifiRetry = now;
        }
    } else {
        if (!mqtt.connected()) {
            if (now - lastMqttRetry > MQTT_RETRY_MS) {
                if (connectMQTT()) needsRedraw = true;  // update status dot
                lastMqttRetry = now;
            }
        } else {
            mqtt.loop();
            if (now - lastHeartbeat > HEARTBEAT_MS) {
                publishStatus("online");
                lastHeartbeat = now;
            }
        }
    }

    handleButton();

    // RFID scan — only when connected and in an operational mode
    if (mqtt.connected() && (appMode == MODE_SCAN || appMode == MODE_SEARCH)) {
        rfid_scan(onTagFound);
    }

    if (needsRedraw) {
        drawCurrentScreen();
        needsRedraw      = false;
        tagDisplayDirty  = false;  // drawCurrentScreen already called updateTagDisplay
    } else if (tagDisplayDirty) {
        updateTagDisplay();
        tagDisplayDirty = false;
    } else if (lastTagEPC.length() > 0 && millis() - lastTagTime > TAG_DISPLAY_MS) {
        lastTagEPC = "";
        updateTagDisplay();
    }
}
