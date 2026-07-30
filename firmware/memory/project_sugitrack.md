---
name: SurgiTrack project overview
description: SurgiTrack firmware project — hardware, architecture, display fixes, MQTT plan
type: project
---

ESP32 firmware for SurgiTrack surgical instrument tracker at OR door.

**Why:** Device is a dumb RFID broadcaster. All business logic (counting, dedup, operations) lives in the backend/UI.

**How to apply:** When suggesting firmware features, keep the device simple — scan and publish, display what server says. Don't add counting or business logic to the firmware.

## Architecture
- Device publishes raw tag scans via MQTT → backend handles everything
- Backend: FastAPI + SQLite at /home/yosia/Music/Outside/winnie/backend/
- UI: React/TS at /home/yosia/Music/Outside/winnie/ui/
- Currently backend uses serial_listener.py (COM22) — to be replaced with MQTT subscriber

## Hardware
- NodeMCU-32S (ESP32)
- ST7735S 1.77" TFT 128x160, landscape (rotation 1), SPI
- YRM1004 UHF RFID on UART2 (RX=16, TX=17) — not yet implemented
- Button GPIO 35, Buzzer GPIO 14, LEDs GPIO 27/26

## Display
- Driver: ST7735_DRIVER, ST7735_REDTAB, 27MHz SPI
- BGR fix: TFT_RGB_ORDER=TFT_BGR in platformio.ini
- Colors: black bg, dark navy header (0x10A4), cyan accent (TFT_CYAN), aquamarine (0x0654) for ready states
- Welcome screen: dark navy header + white cross, EKG pulse line in cyan, no border

## MQTT Topics
- Publish: surgitrack/{id}/scan/tag, surgitrack/{id}/status
- Subscribe: surgitrack/{id}/cmd/mode, surgitrack/{id}/cmd/operation, surgitrack/{id}/cmd/search

## Next firmware steps
1. WiFi + MQTT (PubSubClient + ArduinoJson)
2. YRM1004 UART driver
3. State machine: IDLE / ACTIVE / SEARCH driven by cmd/mode
4. Display updates per state
