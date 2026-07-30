from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
import asyncio
import json
from datetime import datetime

from database import get_conn, init_db
import mqtt_listener

app = FastAPI(title="SurgiTrack API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:4173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    init_db()
    await mqtt_listener.start(manager)


# ── WebSocket broadcast manager ─────────────────────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        self.active.remove(ws)

    async def broadcast(self, data: dict):
        dead = []
        for ws in self.active:
            try:
                await ws.send_text(json.dumps(data))
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.active.remove(ws)


manager = ConnectionManager()


# ── Pydantic models ─────────────────────────────────────────────────────────────

class EquipmentCreate(BaseModel):
    tag_uuid:  str
    name:      str
    category:  str = ""
    qty:       int = 0
    available: int = 0
    location:  str = ""
    status:    str = "available"

class EquipmentUpdate(BaseModel):
    name:      Optional[str] = None
    category:  Optional[str] = None
    qty:       Optional[int] = None
    available: Optional[int] = None
    location:  Optional[str] = None
    status:    Optional[str] = None

class DeviceCreate(BaseModel):
    device_id: str
    alias:     str = ""
    port:      str
    location:  str = ""
    firmware:  str = ""
    baud:      int = 9600

class DeviceUpdate(BaseModel):
    alias:    Optional[str] = None
    port:     Optional[str] = None
    location: Optional[str] = None
    status:   Optional[str] = None

class OperationCreate(BaseModel):
    name:    str
    surgeon: str = ""
    room:    str = ""
    notes:   str = ""

class OperationUpdate(BaseModel):
    name:    Optional[str] = None
    surgeon: Optional[str] = None
    room:    Optional[str] = None
    status:  Optional[str] = None
    notes:   Optional[str] = None

class ScanEventCreate(BaseModel):
    tag_uuid:     str
    device_id:    str = ""
    action:       str = "scanned"
    operator:     str = ""
    operation_id: Optional[int] = None


# ── Equipment ───────────────────────────────────────────────────────────────────

@app.get("/api/equipment")
def list_equipment():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT *, (strftime('%s','now') - strftime('%s', updated_at)) as seconds_ago FROM equipment ORDER BY id"
        ).fetchall()
        return [dict(r) for r in rows]


@app.get("/api/equipment/{item_id}")
def get_equipment(item_id: int):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM equipment WHERE id=?", (item_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Not found")
        return dict(row)


@app.post("/api/equipment", status_code=201)
def create_equipment(body: EquipmentCreate):
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO equipment (tag_uuid, name, category, qty, available, location, status) VALUES (?,?,?,?,?,?,?)",
            (body.tag_uuid, body.name, body.category, body.qty, body.available, body.location, body.status),
        )
        return {"id": cur.lastrowid}


@app.patch("/api/equipment/{item_id}")
def update_equipment(item_id: int, body: EquipmentUpdate):
    fields = {k: v for k, v in body.model_dump().items() if v is not None}
    if not fields:
        raise HTTPException(400, "No fields to update")
    fields["updated_at"] = datetime.now().isoformat(sep=" ", timespec="seconds")
    set_clause = ", ".join(f"{k}=?" for k in fields)
    with get_conn() as conn:
        conn.execute(
            f"UPDATE equipment SET {set_clause} WHERE id=?",
            (*fields.values(), item_id),
        )
    return {"ok": True}


@app.delete("/api/equipment/{item_id}")
def delete_equipment(item_id: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM equipment WHERE id=?", (item_id,))
    return {"ok": True}


@app.get("/api/equipment/{item_id}/scans")
def get_equipment_scans(item_id: int, limit: int = 50):
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT s.*, o.name AS operation_name
            FROM scan_events s
            LEFT JOIN operations o ON o.id = s.operation_id
            WHERE s.equipment_id = ?
            ORDER BY s.scanned_at DESC
            LIMIT ?
        """, (item_id, limit)).fetchall()
        return [dict(r) for r in rows]


# ── Devices ─────────────────────────────────────────────────────────────────────

@app.get("/api/devices")
def list_devices():
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM devices ORDER BY id").fetchall()
        return [dict(r) for r in rows]


@app.post("/api/devices", status_code=201)
def create_device(body: DeviceCreate):
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO devices (device_id, alias, port, location, firmware, baud) VALUES (?,?,?,?,?,?)",
            (body.device_id, body.alias, body.port, body.location, body.firmware, body.baud),
        )
        return {"id": cur.lastrowid}


@app.patch("/api/devices/{device_id}")
def update_device(device_id: str, body: DeviceUpdate):
    fields = {k: v for k, v in body.model_dump().items() if v is not None}
    if not fields:
        raise HTTPException(400, "No fields to update")
    if "status" in fields and fields["status"] == "online":
        fields["last_seen"] = datetime.now().isoformat(sep=" ", timespec="seconds")
    set_clause = ", ".join(f"{k}=?" for k in fields)
    with get_conn() as conn:
        conn.execute(
            f"UPDATE devices SET {set_clause} WHERE device_id=?",
            (*fields.values(), device_id),
        )
    return {"ok": True}


@app.delete("/api/devices/{device_id}")
def delete_device(device_id: str):
    with get_conn() as conn:
        conn.execute("DELETE FROM devices WHERE device_id=?", (device_id,))
    return {"ok": True}


# ── Operations ──────────────────────────────────────────────────────────────────

@app.get("/api/operations/active")
def get_active_operation():
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM operations WHERE status='active' LIMIT 1").fetchone()
        return dict(row) if row else None


@app.get("/api/operations/{op_id}/scans")
def get_operation_scans(op_id: int):
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT s.*, e.name AS equipment_name, e.category AS equipment_category
            FROM scan_events s
            LEFT JOIN equipment e ON e.id = s.equipment_id
            WHERE s.operation_id = ?
            ORDER BY s.scanned_at DESC
        """, (op_id,)).fetchall()
        return [dict(r) for r in rows]


@app.get("/api/operations/{op_id}/summary")
def get_operation_summary(op_id: int):
    with get_conn() as conn:
        # Only registered instruments (INNER JOIN filters out unregistered tags)
        rows = conn.execute("""
            SELECT s.id, s.equipment_id, s.tag_uuid, s.action, s.scanned_at,
                   e.name AS equipment_name, e.category AS equipment_category
            FROM scan_events s
            JOIN equipment e ON e.id = s.equipment_id
            WHERE s.operation_id = ?
            ORDER BY s.id ASC
        """, (op_id,)).fetchall()

        # Latest action per instrument (last scan wins)
        latest: dict = {}
        for row in rows:
            latest[row["equipment_id"]] = dict(row)

        instruments = list(latest.values())
        missing  = [v for v in instruments if v["action"] == "checked-out"]
        returned = [v for v in instruments if v["action"] == "returned"]

        return {
            "instruments":       instruments,
            "missing":           missing,
            "returned":          returned,
            "total_instruments": len(instruments),
            "total_missing":     len(missing),
            "total_returned":    len(returned),
        }


@app.get("/api/operations")
def list_operations():
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT o.*,
                COUNT(s.id) AS scan_count
            FROM operations o
            LEFT JOIN scan_events s ON s.operation_id = o.id
            GROUP BY o.id
            ORDER BY o.created_at DESC
        """).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/operations", status_code=201)
def create_operation(body: OperationCreate):
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO operations (name, surgeon, room, notes) VALUES (?,?,?,?)",
            (body.name, body.surgeon, body.room, body.notes),
        )
        return {"id": cur.lastrowid}


@app.patch("/api/operations/{op_id}")
async def update_operation(op_id: int, body: OperationUpdate):
    fields = {k: v for k, v in body.model_dump().items() if v is not None}
    if "status" in fields:
        if fields["status"] == "active":
            fields["started_at"] = datetime.now().isoformat(sep=" ", timespec="seconds")
        elif fields["status"] == "completed":
            fields["ended_at"] = datetime.now().isoformat(sep=" ", timespec="seconds")
    if not fields:
        raise HTTPException(400, "No fields to update")
    set_clause = ", ".join(f"{k}=?" for k in fields)
    op_name = None
    with get_conn() as conn:
        # Enforce only one active operation at a time
        if fields.get("status") == "active":
            conn.execute("UPDATE operations SET status='preparing' WHERE status='active' AND id!=?", (op_id,))
        conn.execute(
            f"UPDATE operations SET {set_clause} WHERE id=?",
            (*fields.values(), op_id),
        )
        if fields.get("status") in ("active", "completed"):
            row = conn.execute("SELECT name FROM operations WHERE id=?", (op_id,)).fetchone()
            op_name = row["name"] if row else None

    # Push to all IoT devices via MQTT
    if fields.get("status") == "active" and op_name:
        await mqtt_listener.push_operation_to_all(op_name)
    elif fields.get("status") == "completed":
        await mqtt_listener.push_operation_to_all("")   # clear display

    return {"ok": True}


@app.delete("/api/operations/{op_id}")
def delete_operation(op_id: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM operations WHERE id=?", (op_id,))
    return {"ok": True}


# ── Scan events ─────────────────────────────────────────────────────────────────

@app.get("/api/scans")
def list_scans(limit: int = 50):
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT
                s.*,
                e.name      AS equipment_name,
                e.category  AS equipment_category,
                o.name      AS operation_name
            FROM scan_events s
            LEFT JOIN equipment  e ON e.id = s.equipment_id
            LEFT JOIN operations o ON o.id = s.operation_id
            ORDER BY s.scanned_at DESC
            LIMIT ?
        """, (limit,)).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/scans", status_code=201)
async def create_scan(body: ScanEventCreate):
    with get_conn() as conn:
        # Resolve tag to equipment
        eq = conn.execute(
            "SELECT * FROM equipment WHERE tag_uuid=?", (body.tag_uuid,)
        ).fetchone()
        equipment_id = eq["id"] if eq else None

        cur = conn.execute(
            "INSERT INTO scan_events (tag_uuid, equipment_id, operation_id, device_id, action, operator) VALUES (?,?,?,?,?,?)",
            (body.tag_uuid, equipment_id, body.operation_id, body.device_id, body.action, body.operator),
        )
        event = {
            "id":              cur.lastrowid,
            "tag_uuid":        body.tag_uuid,
            "equipment_id":    equipment_id,
            "equipment_name":  eq["name"] if eq else None,
            "operation_id":    body.operation_id,
            "device_id":       body.device_id,
            "action":          body.action,
            "operator":        body.operator,
            "scanned_at":      datetime.now().isoformat(sep=" ", timespec="seconds"),
        }

    # Broadcast to all connected WebSocket clients
    await manager.broadcast({"type": "scan", "data": event})
    return event


# ── Stats ───────────────────────────────────────────────────────────────────────

@app.get("/api/stats")
def get_stats():
    with get_conn() as conn:
        eq = conn.execute("""
            SELECT
                COUNT(*)                                      AS total_items,
                SUM(qty)                                      AS total_qty,
                SUM(available)                                AS total_available,
                SUM(CASE WHEN status='in-use'      THEN 1 ELSE 0 END) AS in_use,
                SUM(CASE WHEN status='low-stock'   THEN 1 ELSE 0 END) AS low_stock,
                SUM(CASE WHEN status='maintenance' THEN 1 ELSE 0 END) AS maintenance
            FROM equipment
        """).fetchone()
        scans_today = conn.execute("""
            SELECT COUNT(*) FROM scan_events
            WHERE date(scanned_at) = date('now')
        """).fetchone()[0]
        return {**dict(eq), "scans_today": scans_today}


# ── WebSocket — live scanner feed ───────────────────────────────────────────────

@app.websocket("/ws/scanner")
async def ws_scanner(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive; actual events are pushed via POST /api/scans
            await asyncio.sleep(30)
            await websocket.send_text(json.dumps({"type": "ping"}))
    except WebSocketDisconnect:
        manager.disconnect(websocket)
