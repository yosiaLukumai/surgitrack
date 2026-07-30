# SurgiTrack Firmware — Session Notes

## What is SurgiTrack
Surgical instrument tracking system installed at theater (operating room) door.

The **device is a dumb broadcaster** — it reads RFID tags and publishes every scan to MQTT.
All business logic (counting, check-in/out, deduplication, operation association) lives in the backend and UI.
The device only displays what the server tells it: current mode and operation name.

---

## System Architecture

```
YRM1004 (RFID)
    ↓ UART2
ESP32 firmware
    ↓ MQTT publish  (surgitrack/{id}/scan/tag)
MQTT Broker
    ↓ subscribe
FastAPI backend  ←──→  SQLite (equipment, operations, scan_events)
    ↓ WebSocket
React UI  (handles operations, counting, check-in/out, reconciliation)
```

The backend already has:
- Equipment registry (tag_uuid → instrument name/category/qty)
- Operations (preparing → active → completed)
- Scan event log (tag + operation + device + action)
- WebSocket broadcast to UI on every scan
- Stats/summary/reconciliation endpoints

---

## Hardware

| Component | GPIO |
|-----------|------|
| ST7735S TFT 1.77" IPS 128x160 SPI | see display pins below |
| Mode toggle button | GPIO 35 (input-only — needs external 10kΩ pull-up) |
| Buzzer | GPIO 14 |
| LED 1 | GPIO 27 |
| LED 2 | GPIO 26 |
| YRM1004 UHF RFID scanner (4m, multi-tag) | UART2: RX=GPIO16, TX=GPIO17 (planned) |

### Display wiring (NodeMCU-32S)
| Display pin | GPIO |
|-------------|------|
| SCL (clock) | 18 |
| SDA (MOSI)  | 23 |
| DC / RS     | 4  |
| RES         | 5  |
| CS          | 22 |
| BL          | 15 |
| VCC         | 3.3V only |

---

## Display driver config (platformio.ini)
- Driver: `ST7735_DRIVER`
- Tab: `ST7735_REDTAB` (confirmed correct geometry, no pixel offset)
- SPI: 27 MHz
- Fonts: `LOAD_GLCD`, `LOAD_FONT2`, `LOAD_FONT4`, `LOAD_GFXFF` must be defined
- Color order: `TFT_RGB_ORDER=TFT_BGR` — fixed, colors now render correctly
- Color palette: black bg, dark navy header, cyan accent, aquamarine (0x0654) for ready/positive states

---

## MQTT Topics

Device publishes (firmware → broker → backend):
- `surgitrack/{device_id}/scan/tag` — every raw tag read `{ "epc": "...", "rssi": ... }`
- `surgitrack/{device_id}/status` — heartbeat / online status

Backend publishes (backend → broker → firmware):
- `surgitrack/{device_id}/cmd/mode` — current mode: `idle | active | search`
- `surgitrack/{device_id}/cmd/operation` — active operation name (display on screen)
- `surgitrack/{device_id}/cmd/search` — EPC to look for (search mode only)

No counting or deduplication on the device. Backend handles all of that.

---

## Firmware TODO (in order)

1. **WiFi + MQTT** (`PubSubClient` + `ArduinoJson`)
   - Connect to WiFi on boot
   - Connect to MQTT broker, subscribe to `cmd/*` topics
   - Publish heartbeat to `status` on connect
2. **YRM1004 UART driver** on UART2 (RX=16, TX=17)
   - Parse EPC from scanner response frames
   - Publish each tag read to `scan/tag`
3. **State machine** driven by incoming `cmd/mode`
   - `IDLE` — show idle screen
   - `ACTIVE` — show operation name, scan indicator
   - `SEARCH` — highlight when target EPC is scanned
4. **Display updates per state**
   - Show mode name and operation name (received from server)
   - Visual/audio feedback on tag read (beep + LED flash)
5. **Button (GPIO 35)** — optional local override or debug trigger

## Done
- [x] TFT display working, correct geometry (ST7735_REDTAB)
- [x] BGR color order fixed via `TFT_RGB_ORDER=TFT_BGR`
- [x] Welcome screen redesigned — dark navy header, EKG pulse line, aquamarine accents
- [x] Border removed, name corrected to SurgiTrack

---

## Backend / UI (separate project: /home/yosia/Music/Outside/winnie)

**Backend** — `/backend/` — FastAPI + SQLite
- `main.py` — REST API + WebSocket (`ws://localhost:8000/ws/scanner`)
- `database.py` — tables: equipment, devices, operations, scan_events
- `serial_listener.py` — currently reads COM22 (to be replaced by MQTT subscriber)

**UI** — `/ui/` — React + TypeScript + Vite (port 5173)
- Operations page: create ops, live scan during surgery, check-in/out, reconciliation
- Inventory page: equipment registry, scan history per instrument
- Tag Reader: live tag feed, register new tags inline
- Scan Log: full audit log, grouped by tag
- Dashboard: stats overview, recent scans

**Next backend change needed**: replace `serial_listener.py` with an MQTT subscriber that listens to `surgitrack/+/scan/tag` and feeds scan events into the existing `/api/scans` endpoint (or directly into the DB + WebSocket broadcast).
