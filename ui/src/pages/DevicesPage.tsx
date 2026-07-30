import { useState, useEffect } from "react"
import { api, type Device } from "@/lib/api"

function statusDot(status: Device["status"]) {
  if (status === "online")  return { color: "oklch(0.60 0.15 168)", pulse: true,  label: "Online"  }
  if (status === "offline") return { color: "oklch(0.55 0.015 230)", pulse: false, label: "Offline" }
  return                           { color: "oklch(0.60 0.18 25)",   pulse: false, label: "Error"   }
}

export default function DevicesPage() {
  const [devices, setDevices]     = useState<Device[]>([])
  const [loading, setLoading]     = useState(true)
  const [showAdd, setShowAdd]     = useState(false)
  const [saving, setSaving]       = useState(false)
  const [newAlias, setNewAlias]       = useState("")
  const [newPort, setNewPort]         = useState("")
  const [newLocation, setNewLocation] = useState("")

  const load = () => api.devices.list().then(setDevices).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const nextId = `YRM1004-${String(devices.length + 1).padStart(2, "0")}`

  const handleAdd = async () => {
    if (!newAlias || !newPort || !newLocation) return
    setSaving(true)
    await api.devices.create({ device_id: nextId, alias: newAlias, port: newPort, location: newLocation })
    await load()
    setNewAlias(""); setNewPort(""); setNewLocation(""); setShowAdd(false)
    setSaving(false)
  }

  const handleRemove = async (device_id: string) => {
    await api.devices.delete(device_id)
    setDevices((prev) => prev.filter((d) => d.device_id !== device_id))
  }

  const toggleStatus = async (device: Device) => {
    const next = device.status === "online" ? "offline" : "online"
    await api.devices.update(device.device_id, { status: next })
    setDevices((prev) => prev.map((d) => d.device_id === device.device_id ? { ...d, status: next } : d))
  }

  const onlineCount  = devices.filter((d) => d.status === "online").length
  const offlineCount = devices.filter((d) => d.status !== "online").length

  if (loading) {
    return <div className="flex h-full items-center justify-center text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>Loading…</div>
  }

  return (
    <div className="space-y-6">

      {/* Summary */}
      <div className="flex items-center gap-4">
        {[
          { label: "Total Devices",   value: devices.length, accent: "oklch(0.22 0.04 240)" },
          { label: "Online",          value: onlineCount,    accent: "oklch(0.38 0.12 168)" },
          { label: "Offline / Error", value: offlineCount,   accent: "oklch(0.50 0.08 30)"  },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-3 rounded-xl px-5 py-4" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
            <span className="text-2xl font-semibold tabular-nums" style={{ color: s.accent }}>{s.value}</span>
            <span className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{s.label}</span>
          </div>
        ))}
        <div className="flex-1" />
        <button
          onClick={() => setShowAdd((v) => !v)}
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
          style={{ background: "oklch(0.22 0.04 240)", color: "oklch(0.97 0.004 220)" }}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <rect x="1" y="7" width="14" height="2" rx="1" fill="currentColor" />
            <rect x="7" y="1" width="2" height="14" rx="1" fill="currentColor" />
          </svg>
          Add Device
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="rounded-xl p-5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <h3 className="text-sm font-semibold mb-1" style={{ color: "oklch(0.18 0.025 240)" }}>Register new YRM1004 device</h3>
          <p className="text-xs mb-4" style={{ color: "oklch(0.55 0.015 230)" }}>Will be assigned ID: <span className="font-mono">{nextId}</span></p>
          <div className="grid grid-cols-3 gap-4 mb-4">
            {[
              { label: "Alias / Name", value: newAlias,    set: setNewAlias,    placeholder: "e.g. OR-3 Scanner" },
              { label: "COM Port",     value: newPort,     set: setNewPort,     placeholder: "e.g. COM4" },
              { label: "Location",     value: newLocation, set: setNewLocation, placeholder: "e.g. Operating Room 3" },
            ].map((f) => (
              <div key={f.label} className="space-y-1.5">
                <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.40 0.02 240)" }}>{f.label}</label>
                <input
                  type="text"
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  placeholder={f.placeholder}
                  className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                  style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={saving}
              className="rounded-lg px-4 py-2 text-sm font-medium"
              style={{ background: "oklch(0.22 0.04 240)", color: "oklch(0.97 0.004 220)", opacity: saving ? 0.6 : 1 }}
            >
              {saving ? "Saving…" : "Register"}
            </button>
            <button
              onClick={() => setShowAdd(false)}
              className="rounded-lg px-4 py-2 text-sm font-medium"
              style={{ background: "oklch(0.95 0.004 220)", color: "oklch(0.45 0.015 230)" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Device table */}
      <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
          <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>Connected Devices</h2>
          <p className="text-xs mt-0.5" style={{ color: "oklch(0.55 0.015 230)" }}>YRM1004 RFID readers registered to this system</p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid oklch(0.95 0.004 220)" }}>
              {["Device ID", "Alias", "Port", "Location", "Firmware", "Baud", "Status", "Last Seen", ""].map((h) => (
                <th key={h} className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {devices.map((d, i) => {
              const dot = statusDot(d.status)
              return (
                <tr
                  key={d.device_id}
                  style={{ borderBottom: i < devices.length - 1 ? "1px solid oklch(0.96 0.003 220)" : undefined }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "oklch(0.985 0.003 220)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <td className="px-5 py-4"><span className="font-mono text-xs" style={{ color: "oklch(0.42 0.015 230)" }}>{d.device_id}</span></td>
                  <td className="px-5 py-4 font-medium" style={{ color: "oklch(0.20 0.025 240)" }}>{d.alias || "—"}</td>
                  <td className="px-5 py-4">
                    <span className="font-mono text-xs rounded px-2 py-0.5" style={{ background: "oklch(0.95 0.004 220)", color: "oklch(0.35 0.02 240)" }}>{d.port}</span>
                  </td>
                  <td className="px-5 py-4 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{d.location}</td>
                  <td className="px-5 py-4"><span className="font-mono text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{d.firmware || "—"}</span></td>
                  <td className="px-5 py-4 text-xs tabular-nums" style={{ color: "oklch(0.55 0.015 230)" }}>{d.baud}</td>
                  <td className="px-5 py-4">
                    <span className="flex items-center gap-2">
                      <span className="relative flex h-2 w-2 shrink-0">
                        {dot.pulse && <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-60" style={{ background: dot.color }} />}
                        <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: dot.color }} />
                      </span>
                      <span className="text-xs" style={{ color: dot.color }}>{dot.label}</span>
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs" style={{ color: "oklch(0.60 0.012 230)" }}>{d.last_seen ?? "never"}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleStatus(d)}
                        className="text-xs rounded px-2.5 py-1 font-medium transition-all"
                        style={{
                          background: d.status === "online" ? "oklch(0.95 0.02 30)" : "oklch(0.93 0.05 168)",
                          color:      d.status === "online" ? "oklch(0.45 0.10 30)" : "oklch(0.30 0.10 168)",
                        }}
                      >
                        {d.status === "online" ? "Disconnect" : "Connect"}
                      </button>
                      <button
                        onClick={() => handleRemove(d.device_id)}
                        className="text-xs rounded px-2.5 py-1 font-medium"
                        style={{ background: "oklch(0.95 0.004 220)", color: "oklch(0.52 0.015 230)" }}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {devices.length === 0 && (
          <div className="px-5 py-16 text-center">
            <p className="text-sm" style={{ color: "oklch(0.60 0.012 230)" }}>No devices registered.</p>
            <p className="text-xs mt-1" style={{ color: "oklch(0.68 0.010 230)" }}>Click "Add Device" to register a YRM1004 reader.</p>
          </div>
        )}
      </div>

      {/* Connection note */}
      <div className="rounded-xl p-5" style={{ background: "oklch(0.97 0.008 240)", border: "1px solid oklch(0.91 0.012 240)" }}>
        <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "oklch(0.38 0.10 240)" }}>Connection info</p>
        <p className="text-xs leading-relaxed" style={{ color: "oklch(0.42 0.018 240)" }}>
          Each YRM1004 communicates over serial (UART). The bridge service reads from the configured COM port at 9600 baud and forwards tag UUIDs to this UI via WebSocket at{" "}
          <span className="font-mono">ws://localhost:8000/ws/scanner</span>. Ensure the backend is running before connecting.
        </p>
      </div>
    </div>
  )
}
