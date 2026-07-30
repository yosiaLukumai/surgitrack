import { useState, useEffect, useRef } from "react"
import { api, type ScanEvent } from "@/lib/api"

function fmtDatetime(iso: string) {
  const [date, time] = iso.split(" ")
  return { date, time: time?.slice(0, 8) ?? "" }
}

function actionColor(action: string) {
  if (action === "returned")             return { bg: "oklch(0.92 0.06 168)", text: "oklch(0.28 0.10 168)" }
  if (action === "checked-out")          return { bg: "oklch(0.92 0.04 240)", text: "oklch(0.26 0.08 240)" }
  if (action === "sent-to-sterilization") return { bg: "oklch(0.93 0.04 55)",  text: "oklch(0.38 0.12 55)"  }
  return                                        { bg: "oklch(0.93 0 0)",       text: "oklch(0.40 0 0)"       }
}

function fmtAction(action: string) {
  return action.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

// Group scans by tag_uuid — most recent scan per tag
function buildTagSummary(scans: ScanEvent[]) {
  const map = new Map<string, ScanEvent>()
  for (const s of scans) {
    if (!map.has(s.tag_uuid)) map.set(s.tag_uuid, s) // scans are newest-first
  }
  return Array.from(map.values())
}

export default function ScannerPage() {
  const [scans, setScans]       = useState<ScanEvent[]>([])
  const [loading, setLoading]   = useState(true)
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("connecting")
  const [view, setView]         = useState<"log" | "tags">("log")
  const [filterDevice, setFilterDevice] = useState("all")
  const wsRef = useRef<WebSocket | null>(null)

  const load = () =>
    api.scans.list(200).then((s) => { setScans(s) }).finally(() => setLoading(false))

  useEffect(() => { load() }, [])

  // WebSocket live feed
  useEffect(() => {
    const connect = () => {
      const ws = new WebSocket("ws://localhost:8000/ws/scanner")
      wsRef.current = ws

      ws.onopen  = () => setWsStatus("connected")
      ws.onclose = () => { setWsStatus("disconnected"); setTimeout(connect, 3000) }
      ws.onerror = () => ws.close()
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data)
        if (msg.type === "scan") {
          setScans((prev) => [msg.data, ...prev])
        }
      }
    }
    connect()
    return () => { wsRef.current?.close(); wsRef.current = null }
  }, [])

  const devices = ["all", ...Array.from(new Set(scans.map((s) => s.device_id).filter(Boolean)))]
  const filtered = scans.filter((s) => filterDevice === "all" || s.device_id === filterDevice)

  const tagSummary = buildTagSummary(filtered)
  const scansToday = scans.filter((s) => s.scanned_at.startsWith(new Date().toISOString().slice(0, 10))).length

  if (loading) {
    return <div className="flex h-full items-center justify-center text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>Loading…</div>
  }

  return (
    <div className="space-y-5">

      {/* Top bar — stats + WS status */}
      <div className="flex items-center gap-4">
        {[
          { label: "Total Scans",   value: scans.length   },
          { label: "Today",         value: scansToday     },
          { label: "Unique Tags",   value: buildTagSummary(scans).length },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-3 rounded-xl px-5 py-4" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
            <span className="text-2xl font-semibold tabular-nums" style={{ color: "oklch(0.22 0.04 240)" }}>{s.value}</span>
            <span className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{s.label}</span>
          </div>
        ))}

        <div className="flex-1" />

        {/* WebSocket status */}
        <div className="flex items-center gap-2 rounded-lg px-4 py-2.5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <span className="relative flex h-2 w-2">
            {wsStatus === "connected" && (
              <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-60" style={{ background: "oklch(0.60 0.15 168)" }} />
            )}
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{
                background: wsStatus === "connected"    ? "oklch(0.60 0.15 168)"
                          : wsStatus === "connecting"   ? "oklch(0.60 0.14 55)"
                          :                               "oklch(0.58 0.015 230)",
              }}
            />
          </span>
          <span className="text-xs font-medium capitalize" style={{ color: "oklch(0.45 0.015 230)" }}>
            {wsStatus === "connected" ? "Live" : wsStatus === "connecting" ? "Connecting…" : "Disconnected — retrying"}
          </span>
        </div>

        {/* View toggle */}
        <div className="flex rounded-lg overflow-hidden" style={{ border: "1px solid oklch(0.91 0.006 220)" }}>
          {(["log", "tags"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className="px-4 py-2 text-xs font-medium capitalize"
              style={{
                background: view === v ? "oklch(0.22 0.04 240)" : "oklch(1 0 0)",
                color:      view === v ? "oklch(0.97 0.004 220)" : "oklch(0.50 0.015 230)",
              }}
            >
              {v === "log" ? "Scan Log" : "By Tag"}
            </button>
          ))}
        </div>
      </div>

      {/* Device filter */}
      {devices.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>Device:</span>
          {devices.map((d) => (
            <button
              key={d}
              onClick={() => setFilterDevice(d)}
              className="rounded-md px-2.5 py-1 text-xs font-medium font-mono transition-all"
              style={{
                background: filterDevice === d ? "oklch(0.22 0.04 240)" : "oklch(0.95 0.004 220)",
                color:      filterDevice === d ? "oklch(0.97 0.004 220)" : "oklch(0.45 0.015 230)",
              }}
            >
              {d === "all" ? "All" : d}
            </button>
          ))}
        </div>
      )}

      {/* ── Scan Log view ─────────────────────────────────────────────────────── */}
      {view === "log" && (
        <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
            <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>Scan Log</h2>
            <p className="text-xs mt-0.5" style={{ color: "oklch(0.55 0.015 230)" }}>All tag read events, newest first</p>
          </div>

          {filtered.length === 0 ? (
            <div className="px-5 py-16 text-center space-y-1">
              <p className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>No scan events yet.</p>
              <p className="text-xs" style={{ color: "oklch(0.65 0.012 230)" }}>Events will appear here as the YRM1004 reads tags.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid oklch(0.95 0.004 220)" }}>
                  {["#", "Tag UUID / Serial", "Equipment", "Action", "Device", "Operator", "Operation", "Date", "Time"].map((h) => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((scan, i) => {
                  const ac = actionColor(scan.action)
                  const { date, time } = fmtDatetime(scan.scanned_at)
                  return (
                    <tr
                      key={scan.id}
                      style={{ borderBottom: i < filtered.length - 1 ? "1px solid oklch(0.96 0.003 220)" : undefined }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "oklch(0.985 0.003 220)")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                    >
                      <td className="px-5 py-3.5">
                        <span className="tabular-nums text-xs" style={{ color: "oklch(0.65 0.010 230)" }}>{scan.id}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs font-medium" style={{ color: "oklch(0.25 0.04 240)" }}>{scan.tag_uuid}</span>
                      </td>
                      <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.40 0.020 240)" }}>
                        {scan.equipment_name ?? <span style={{ color: "oklch(0.65 0.010 230)" }}>Unregistered</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: ac.bg, color: ac.text }}>
                          {fmtAction(scan.action)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs" style={{ color: "oklch(0.50 0.015 230)" }}>{scan.device_id || "—"}</span>
                      </td>
                      <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{scan.operator || "—"}</td>
                      <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{scan.operation_name ?? "—"}</td>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>{date}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs font-medium" style={{ color: "oklch(0.38 0.025 240)" }}>{time}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── By Tag view ───────────────────────────────────────────────────────── */}
      {view === "tags" && (
        <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
            <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>Tag Summary</h2>
            <p className="text-xs mt-0.5" style={{ color: "oklch(0.55 0.015 230)" }}>One row per unique tag — showing most recent scan</p>
          </div>

          {tagSummary.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>No tags scanned yet.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid oklch(0.95 0.004 220)" }}>
                  {["Tag UUID / Serial", "Equipment", "Last Action", "Last Device", "Last Operator", "Last Scanned"].map((h) => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tagSummary.map((scan, i) => {
                  const ac = actionColor(scan.action)
                  const { date, time } = fmtDatetime(scan.scanned_at)
                  const totalForTag = scans.filter((s) => s.tag_uuid === scan.tag_uuid).length
                  return (
                    <tr
                      key={scan.tag_uuid}
                      style={{ borderBottom: i < tagSummary.length - 1 ? "1px solid oklch(0.96 0.003 220)" : undefined }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "oklch(0.985 0.003 220)")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                    >
                      <td className="px-5 py-4">
                        <div className="space-y-0.5">
                          <span className="font-mono text-xs font-semibold block" style={{ color: "oklch(0.22 0.04 240)" }}>{scan.tag_uuid}</span>
                          <span className="text-xs" style={{ color: "oklch(0.65 0.010 230)" }}>{totalForTag} scan{totalForTag !== 1 ? "s" : ""} total</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-xs font-medium" style={{ color: "oklch(0.30 0.025 240)" }}>
                        {scan.equipment_name ?? <span style={{ color: "oklch(0.65 0.010 230)" }}>Unregistered</span>}
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: ac.bg, color: ac.text }}>
                          {fmtAction(scan.action)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs" style={{ color: "oklch(0.50 0.015 230)" }}>{scan.device_id || "—"}</span>
                      </td>
                      <td className="px-5 py-4 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{scan.operator || "—"}</td>
                      <td className="px-5 py-4">
                        <div className="space-y-0.5">
                          <span className="font-mono text-xs font-medium block" style={{ color: "oklch(0.35 0.025 240)" }}>{time}</span>
                          <span className="font-mono text-xs block" style={{ color: "oklch(0.62 0.010 230)" }}>{date}</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
