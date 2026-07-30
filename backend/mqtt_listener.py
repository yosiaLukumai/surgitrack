"""
Background MQTT task — subscribes to device events and publishes commands.

Subscribed:
  surgitrack/+/scan/tag   ← EPC published by device on every read
  surgitrack/+/status     ← device online/offline heartbeat

Published (retained so device gets it on reconnect):
  surgitrack/{device_id}/cmd/operation  ← active operation name (or "" to clear)
  surgitrack/{device_id}/cmd/mode       ← current mode

Config via environment variables:
  MQTT_HOST, MQTT_PORT, MQTT_USERNAME, MQTT_PASSWORD, MQTT_CLIENT_ID
"""

import asyncio
import json
import os
from datetime import datetime

import aiomqtt

from database import get_conn

# ── Config ───────────────────────────────────────────────────────────────────
MQTT_HOST      = os.getenv("MQTT_HOST",      "broker.emqx.io")
MQTT_PORT      = int(os.getenv("MQTT_PORT",  "1883"))
MQTT_USERNAME  = os.getenv("MQTT_USERNAME",  "")
MQTT_PASSWORD  = os.getenv("MQTT_PASSWORD",  "")
MQTT_CLIENT_ID = os.getenv("MQTT_CLIENT_ID", "surgitrack-backend")

_SCAN_TOPIC   = "surgitrack/+/scan/tag"
_STATUS_TOPIC = "surgitrack/+/status"

# Held while the MQTT connection is open — used by publish helpers
_client: aiomqtt.Client | None = None


# ── Publish helpers (called from main.py or internally) ─────────────────────
async def push_to_device(device_id: str, operation_name: str) -> None:
    """Push active operation name to a single device (retained)."""
    if not _client:
        return
    topic = f"surgitrack/{device_id}/cmd/operation"
    await _client.publish(topic, operation_name, retain=True)
    print(f"[mqtt] pushed operation='{operation_name}' → {device_id}")


async def push_operation_to_all(operation_name: str) -> None:
    """Push active operation name to every registered device (retained)."""
    if not _client:
        return
    with get_conn() as conn:
        devices = conn.execute("SELECT device_id FROM devices").fetchall()
    for row in devices:
        await push_to_device(row["device_id"], operation_name)


# ── Internal helpers ─────────────────────────────────────────────────────────
def _device_id_from_topic(topic: str) -> str:
    parts = topic.split("/")
    return parts[1] if len(parts) >= 2 else "unknown"


async def _handle_scan(topic: str, payload: str, manager) -> None:
    device_id = _device_id_from_topic(topic)

    # Parse payload — JSON {"epc": "...", "rssi": -31} or plain hex string
    rssi = None
    try:
        data = json.loads(payload)
        raw_epc = data.get("epc") or data.get("uuid") or data.get("tag") or ""
        rssi    = data.get("rssi")
    except (json.JSONDecodeError, AttributeError):
        raw_epc = payload.strip()

    epc = raw_epc.upper().replace(" ", "")
    if len(epc) < 8:
        return

    # Broadcast as raw_tag — same contract as the old serial_listener.
    # The UI operator sees this as a pending tag and manually confirms
    # the action (checked-out / returned) via POST /api/scans.
    await manager.broadcast({
        "type":      "raw_tag",
        "uuid":      epc,
        "device_id": device_id,
        "rssi":      rssi,
        "ts":        datetime.now().isoformat(sep=" ", timespec="seconds"),
    })
    print(f"[mqtt] raw_tag  epc={epc}  device={device_id}  rssi={rssi}")


async def _handle_status(topic: str, payload: str) -> None:
    device_id = _device_id_from_topic(topic)
    now = datetime.now().isoformat(sep=" ", timespec="seconds")

    with get_conn() as conn:
        conn.execute(
            "UPDATE devices SET last_seen=?, status=? WHERE device_id=?",
            (now, "online", device_id),
        )
        # Check if there's an active operation to push to this device
        op = conn.execute(
            "SELECT name FROM operations WHERE status='active' LIMIT 1"
        ).fetchone()

    if op:
        await push_to_device(device_id, op["name"])

    print(f"[mqtt] status  device={device_id}  online")


async def _push_active_on_connect() -> None:
    """On MQTT connect: push active operation to all registered devices."""
    with get_conn() as conn:
        op = conn.execute(
            "SELECT name FROM operations WHERE status='active' LIMIT 1"
        ).fetchone()
    if op:
        print(f"[mqtt] boot push: active operation '{op['name']}' → all devices")
        await push_operation_to_all(op["name"])


# ── Main loop ────────────────────────────────────────────────────────────────
async def _listen_loop(manager) -> None:
    global _client

    kwargs = dict(
        hostname=MQTT_HOST,
        port=MQTT_PORT,
        identifier=MQTT_CLIENT_ID,
    )
    if MQTT_USERNAME:
        kwargs["username"] = MQTT_USERNAME
        kwargs["password"] = MQTT_PASSWORD

    while True:
        try:
            async with aiomqtt.Client(**kwargs) as client:
                _client = client
                await client.subscribe(_SCAN_TOPIC)
                await client.subscribe(_STATUS_TOPIC)
                print(f"[mqtt] Connected to {MQTT_HOST}:{MQTT_PORT}")

                # Push active operation to all known devices on (re)connect
                await _push_active_on_connect()

                async for message in client.messages:
                    topic   = str(message.topic)
                    payload = message.payload.decode(errors="ignore")

                    if "/scan/tag" in topic:
                        await _handle_scan(topic, payload, manager)
                    elif "/status" in topic:
                        await _handle_status(topic, payload)

        except aiomqtt.MqttError as e:
            print(f"[mqtt] Disconnected — {e}. Retrying in 5s…")
        except Exception as e:
            print(f"[mqtt] Unexpected error — {e}. Retrying in 5s…")
        finally:
            _client = None
            await asyncio.sleep(5)


async def start(manager) -> None:
    asyncio.create_task(_listen_loop(manager))
