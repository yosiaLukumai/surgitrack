#pragma once
#include <Arduino.h>

// YRM1004 UHF RFID scanner — UART2 driver
// Pins: RX=16, TX=17 | Baud: 115200

// Called once per unique EPC found in a scan cycle
// epc  — uppercase hex string, e.g. "E2801191A502000000153199"
// rssi — signal strength in dBm (already filtered: >= -60)
typedef void (*TagCallback)(const String& epc, int8_t rssi);

// Call once in setup()
void rfid_init();

// Run one inventory scan cycle (~550 ms total).
// Calls cb for each unique EPC found with acceptable RSSI.
void rfid_scan(TagCallback cb);
