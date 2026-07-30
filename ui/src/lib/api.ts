const BASE = "http://localhost:8000"

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json()
}

// ── Equipment ──────────────────────────────────────────────────────────────────
export const api = {
  equipment: {
    list:   ()                          => req<Equipment[]>("/api/equipment"),
    get:    (id: number)                => req<Equipment>(`/api/equipment/${id}`),
    scans:  (id: number)                => req<ScanEvent[]>(`/api/equipment/${id}/scans`),
    create: (body: Partial<Equipment>)  => req<{id:number}>("/api/equipment", { method: "POST", body: JSON.stringify(body) }),
    update: (id: number, body: Partial<Equipment>) =>
      req("/api/equipment/" + id, { method: "PATCH", body: JSON.stringify(body) }),
    delete: (id: number)                => req("/api/equipment/" + id, { method: "DELETE" }),
  },

  devices: {
    list:   ()                          => req<Device[]>("/api/devices"),
    create: (body: Partial<Device>)     => req<{id:number}>("/api/devices", { method: "POST", body: JSON.stringify(body) }),
    update: (device_id: string, body: Partial<Device>) =>
      req("/api/devices/" + device_id, { method: "PATCH", body: JSON.stringify(body) }),
    delete: (device_id: string)         => req("/api/devices/" + device_id, { method: "DELETE" }),
  },

  operations: {
    list:    ()                          => req<Operation[]>("/api/operations"),
    active:  ()                          => req<Operation | null>("/api/operations/active"),
    scans:   (id: number)                => req<ScanEvent[]>(`/api/operations/${id}/scans`),
    summary: (id: number)                => req<OperationSummary>(`/api/operations/${id}/summary`),
    create:  (body: Partial<Operation>)  => req<{id:number}>("/api/operations", { method: "POST", body: JSON.stringify(body) }),
    update:  (id: number, body: Partial<Operation>) =>
      req("/api/operations/" + id, { method: "PATCH", body: JSON.stringify(body) }),
    delete:  (id: number)                => req("/api/operations/" + id, { method: "DELETE" }),
  },

  scans: {
    list:   (limit = 50)                => req<ScanEvent[]>(`/api/scans?limit=${limit}`),
    create: (body: Partial<ScanEvent>)  => req<ScanEvent>("/api/scans", { method: "POST", body: JSON.stringify(body) }),
  },

  stats: {
    get: () => req<Stats>("/api/stats"),
  },
}

// ── Types ──────────────────────────────────────────────────────────────────────
export type Equipment = {
  id:          number
  tag_uuid:    string
  name:        string
  category:    string
  qty:         number
  available:   number
  location:    string
  status:      "available" | "in-use" | "low-stock" | "maintenance"
  created_at:  string
  updated_at:  string
  seconds_ago?: number
}

export type Device = {
  id:        number
  device_id: string
  alias:     string
  port:      string
  location:  string
  firmware:  string
  baud:      number
  status:    "online" | "offline" | "error"
  last_seen: string | null
  created_at: string
}

export type Operation = {
  id:          number
  name:        string
  surgeon:     string
  room:        string
  status:      "preparing" | "active" | "completed"
  notes:       string
  started_at:  string | null
  ended_at:    string | null
  created_at:  string
  scan_count?: number
}

export type ScanEvent = {
  id:               number
  tag_uuid:         string
  equipment_id:     number | null
  equipment_name:   string | null
  equipment_category: string | null
  operation_id:     number | null
  operation_name:   string | null
  device_id:        string
  action:           string
  operator:         string
  scanned_at:       string
}

export type InstrumentStatus = {
  equipment_id:       number
  equipment_name:     string
  equipment_category: string
  tag_uuid:           string
  action:             string
  scanned_at:         string
}

export type OperationSummary = {
  instruments:       InstrumentStatus[]
  missing:           InstrumentStatus[]
  returned:          InstrumentStatus[]
  total_instruments: number
  total_missing:     number
  total_returned:    number
}

export type Stats = {
  total_items:     number
  total_qty:       number
  total_available: number
  in_use:          number
  low_stock:       number
  maintenance:     number
  scans_today:     number
}
