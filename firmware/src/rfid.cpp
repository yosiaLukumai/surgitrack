#include "rfid.h"
#include <set>

// ── UART config ───────────────────────────────────────────────────
#define RFID_UART    Serial2
#define RFID_BAUD    115200
#define RFID_RX      16
#define RFID_TX      17

// ── Protocol constants ────────────────────────────────────────────
static const uint8_t TYPE_CMD      = 0x00;
static const uint8_t CMD_INVENTORY = 0x27;

// Inventory payload: session=0x22, target=0x27, max_tags=0x10
// (mirrors the Python scanner_real implementation)
static const uint8_t INV_PAYLOAD[] = {0x22, 0x27, 0x10};
static const uint8_t INV_PLEN      = sizeof(INV_PAYLOAD);

// Tag notification frame (exactly 24 bytes):
//   BB 02 22 00 11 | RSSI(1) | PC(2) | EPC(12) | CRC(2) | CKSUM(1) | 7E
static const uint8_t NTFY_HDR[]   = {0xBB, 0x02, 0x22, 0x00, 0x11};
static const uint8_t NTFY_HDR_LEN = sizeof(NTFY_HDR);
static const uint8_t FRAME_LEN    = 24;   // total bytes per tag frame
static const uint8_t FRAME_TAIL   = 0x7E;
static const uint8_t RSSI_OFF     = 5;    // byte offset of RSSI within frame
static const uint8_t EPC_OFF      = 8;    // byte offset of EPC within frame
static const uint8_t EPC_LEN      = 12;   // EPC is 12 bytes (96-bit)
static const int8_t  MIN_RSSI     = -60;  // discard weak reads below this

// Timing
#define SCAN_WAIT_MS   400    // wait after command for reader to scan
#define DRAIN_TIMEOUT  150    // max ms of idle before stopping read

// ── Internal helpers ──────────────────────────────────────────────

// Additive checksum over TYPE, CMD, LEN_H, LEN_L, and payload bytes
static uint8_t _checksum(uint8_t type, uint8_t cmd,
                          uint8_t len_h, uint8_t len_l,
                          const uint8_t* payload, uint8_t plen) {
    uint16_t s = (uint16_t)type + cmd + len_h + len_l;
    for (uint8_t i = 0; i < plen; i++) s += payload[i];
    return (uint8_t)(s & 0xFF);
}

// Send the inventory command frame to the reader
static void _send_inventory() {
    const uint8_t len_h = 0x00;
    const uint8_t len_l = INV_PLEN;
    const uint8_t cksum = _checksum(TYPE_CMD, CMD_INVENTORY,
                                    len_h, len_l,
                                    INV_PAYLOAD, INV_PLEN);

    RFID_UART.write((uint8_t)0xBB);
    RFID_UART.write(TYPE_CMD);
    RFID_UART.write(CMD_INVENTORY);
    RFID_UART.write(len_h);
    RFID_UART.write(len_l);
    RFID_UART.write(INV_PAYLOAD, INV_PLEN);
    RFID_UART.write(cksum);
    RFID_UART.write((uint8_t)0x7E);
    RFID_UART.write((uint8_t)0x0A);
    RFID_UART.write((uint8_t)0x0D);
    RFID_UART.flush();
}

// Convert raw EPC bytes to uppercase hex string
static String _bytes_to_hex(const uint8_t* b, uint8_t len) {
    String s;
    s.reserve(len * 2);
    for (uint8_t i = 0; i < len; i++) {
        if (b[i] < 0x10) s += '0';
        s += String(b[i], HEX);
    }
    s.toUpperCase();
    return s;
}

// ── Public API ────────────────────────────────────────────────────

void rfid_init() {
    RFID_UART.begin(RFID_BAUD, SERIAL_8N1, RFID_RX, RFID_TX);
    delay(200);
    while (RFID_UART.available()) RFID_UART.read();  // flush startup noise
    Serial.println("[rfid] UART2 ready — RX=16 TX=17 @ 115200");
}

void rfid_scan(TagCallback cb) {
    // Flush any leftover bytes before sending
    while (RFID_UART.available()) RFID_UART.read();

    _send_inventory();

    // Wait for reader to complete its scan burst
    delay(SCAN_WAIT_MS);

    // Drain response bytes until the line goes idle
    static uint8_t buf[1024];
    uint16_t buf_len = 0;
    unsigned long deadline = millis() + DRAIN_TIMEOUT;

    while (millis() < deadline && buf_len < sizeof(buf)) {
        if (RFID_UART.available()) {
            buf[buf_len++] = (uint8_t)RFID_UART.read();
            deadline = millis() + DRAIN_TIMEOUT;  // reset on each byte
        }
    }

    if (buf_len < FRAME_LEN) return;  // nothing useful

    // Walk the buffer finding valid tag frames
    std::set<String> seen;  // deduplicate EPCs within this scan cycle

    for (uint16_t i = 0; i + FRAME_LEN <= buf_len; i++) {
        // Match notification header
        bool match = true;
        for (uint8_t h = 0; h < NTFY_HDR_LEN && match; h++) {
            match = (buf[i + h] == NTFY_HDR[h]);
        }
        if (!match) continue;

        // Verify frame tail
        if (buf[i + FRAME_LEN - 1] != FRAME_TAIL) continue;

        // RSSI — stored as raw uint8, interpret as signed (two's complement)
        int8_t rssi = (int8_t)buf[i + RSSI_OFF];
        if (rssi < MIN_RSSI) {
            i += FRAME_LEN - 1;
            continue;
        }

        // Extract EPC and deduplicate
        String epc = _bytes_to_hex(&buf[i + EPC_OFF], EPC_LEN);
        if (seen.insert(epc).second) {  // .second=true means newly inserted
            cb(epc, rssi);
        }

        i += FRAME_LEN - 1;  // advance past this frame (loop will i++ to next)
    }
}
