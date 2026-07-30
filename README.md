# SurgiTrack

Surgical equipment inventory management system with real-time RFID tag tracking via the YRM1004 reader.

---

## Project Structure

```
winnie/
├── backend/          Python FastAPI backend + SQLite database
│   ├── main.py       API routes + WebSocket
│   ├── database.py   Schema + migrations
│   ├── serial_listener.py   COM port reader (YRM1004)
│   └── requirements.txt
├── ui/               React + Vite frontend
│   ├── src/
│   └── package.json
└── README.md
```

---

## Prerequisites (install these first on Windows)

### 1. Python 3.10+
Download from https://www.python.org/downloads/

> **Important:** During installation, check **"Add Python to PATH"**

Verify in Command Prompt:
```cmd
python --version
```

### 2. Node.js 18+
Download from https://nodejs.org/ (choose the LTS version)

Verify:
```cmd
node --version
```

### 3. pnpm
Open Command Prompt and run:
```cmd
npm install -g pnpm
```

Verify:
```cmd
pnpm --version
```

### 4. com0com (for Proteus simulation only)
If you are using Proteus to simulate the YRM1004, you need a virtual COM port pair.

Download **com0com** from: https://sourceforge.net/projects/com0com/

Install and create a port pair, for example:
- `COM21` → used by Proteus
- `COM22` → read by SurgiTrack backend

> Skip this step if you are using a real physical YRM1004 connected via USB/serial.

---

## Installation

### Step 1 — Clone or copy the project to your Windows machine

Place the project folder anywhere, for example:
```
C:\Projects\winnie\
```

### Step 2 — Set up the backend

Open **Command Prompt** or **PowerShell**, navigate to the backend folder:

```cmd
cd C:\Projects\winnie\backend
```

Create a Python virtual environment:
```cmd
python -m venv venv
```

Activate it:
```cmd
venv\Scripts\activate
```

> You should see `(venv)` appear in your prompt.

Install dependencies:
```cmd
pip install -r requirements.txt
```

### Step 3 — Set up the frontend

Open a **new** Command Prompt window, navigate to the ui folder:

```cmd
cd C:\Projects\winnie\ui
```

Install dependencies:
```cmd
pnpm install
```

---

## Running the Application

You need **two terminal windows** open at the same time.

### Terminal 1 — Start the backend

```cmd
cd C:\Projects\winnie\backend
venv\Scripts\activate
python -m uvicorn main:app --reload --port 8000
```

You should see:
```
[serial] Listening on COM22 @ 9600 baud
INFO:     Uvicorn running on http://127.0.0.1:8000
```

The SQLite database file `surgitrack.db` is created automatically on first run inside the `backend/` folder.

### Terminal 2 — Start the frontend

```cmd
cd C:\Projects\winnie\ui
pnpm dev
```

You should see:
```
  VITE v6.x.x  ready in xxx ms
  ➜  Local:   http://localhost:5173/
```

Open your browser and go to: **http://localhost:5173**

### Login credentials
```
Email:    admin@surgitrack.com
Password: Admin@1234
```

---

## COM Port Configuration

By default the backend listens on **COM22** at **9600 baud**.

To change the port, set environment variables before starting the backend:

**Command Prompt:**
```cmd
set SERIAL_PORT=COM4
set SERIAL_BAUD=9600
python -m uvicorn main:app --reload --port 8000
```

**PowerShell:**
```powershell
$env:SERIAL_PORT = "COM4"
$env:SERIAL_BAUD = "9600"
python -m uvicorn main:app --reload --port 8000
```

### Proteus simulation setup

1. Install **com0com** and create a virtual COM port pair (e.g. COM21 ↔ COM22)
2. In Proteus, configure the YRM1004 UART output to use **COM21**
3. Set `SERIAL_PORT=COM22` in SurgiTrack so it reads from the other end
4. The YRM1004 outputs the RFID EPC as a hex string per line — SurgiTrack parses any of these formats automatically:
   - `E2003411B802011820360000`
   - `TAG:E2003411B802011820360000`
   - `E2 00 34 11 B8 02 01 18 20 36 00 00 00` (spaced bytes)

---

## Building for Production (optional)

If you want to serve the frontend as static files instead of running `pnpm dev`:

```cmd
cd C:\Projects\winnie\ui
pnpm build
```

This creates a `ui/dist/` folder. You can then serve it with any static file server, or configure uvicorn to serve it directly.

To serve `dist/` from the FastAPI backend, add this to `main.py`:
```python
from fastapi.staticfiles import StaticFiles
app.mount("/", StaticFiles(directory="../ui/dist", html=True), name="static")
```

Then install the static files support:
```cmd
pip install aiofiles
```

And access the full app at: **http://localhost:8000**

---

## API Reference

The backend auto-generates interactive API docs at:

- **http://localhost:8000/docs** — Swagger UI
- **http://localhost:8000/redoc** — ReDoc

### Key endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/equipment` | List all equipment |
| POST | `/api/equipment` | Register new equipment |
| PATCH | `/api/equipment/{id}` | Update equipment |
| DELETE | `/api/equipment/{id}` | Delete equipment |
| GET | `/api/devices` | List scanners |
| POST | `/api/devices` | Register a scanner |
| GET | `/api/operations` | List operations |
| POST | `/api/operations` | Create operation |
| PATCH | `/api/operations/{id}` | Update status |
| GET | `/api/scans` | Recent scan events |
| POST | `/api/scans` | Log a scan event |
| GET | `/api/stats` | Dashboard stats |
| WS | `/ws/scanner` | Live tag event feed |

---

## Troubleshooting

**`python` not found**
> Re-run the Python installer and make sure "Add to PATH" is checked. Then restart your terminal.

**`pnpm` not found**
> Run `npm install -g pnpm` and restart your terminal.

**COM port unavailable / access denied**
> Make sure no other application (Proteus, another terminal) is already holding the port open. Only one application can read from a COM port at a time. The backend retries automatically every 5 seconds.

**Frontend shows no data / network errors**
> Make sure the backend is running on port 8000 before opening the UI. Check Terminal 1 for errors.

**Database is corrupted or needs a reset**
> Delete `backend/surgitrack.db` and restart the backend. A fresh empty database will be created.

**Port 8000 already in use**
> Change the port: `python -m uvicorn main:app --reload --port 8001`
> Then update `ui/src/lib/api.ts` line 1: change `8000` to `8001`.
