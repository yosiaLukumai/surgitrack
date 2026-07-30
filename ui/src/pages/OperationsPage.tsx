import { useState, useEffect, useRef } from "react"
import { api, type Operation, type ScanEvent, type Equipment, type OperationSummary } from "@/lib/api"
import { useAuth } from "@/lib/auth"

// ─── Types ─────────────────────────────────────────────────────────────────────

type PendingTag = {
  uuid:      string
  port:      string
  ts:        string
  equipment: Equipment | null
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function statusStyle(status: Operation["status"]) {
  switch (status) {
    case "active":    return { bg: "oklch(0.92 0.06 168)", text: "oklch(0.28 0.10 168)", label: "Active"    }
    case "preparing": return { bg: "oklch(0.92 0.04 240)", text: "oklch(0.28 0.08 240)", label: "Preparing" }
    case "completed": return { bg: "oklch(0.93 0 0)",      text: "oklch(0.42 0 0)",      label: "Completed" }
  }
}

function fmtDatetime(iso: string | null) {
  if (!iso) return "—"
  const [date, time] = iso.split(" ")
  return `${date}  ${time?.slice(0, 5)}`
}

function fmtAction(action: string) {
  return action.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function actionColor(action: string) {
  if (action === "returned")              return { bg: "oklch(0.92 0.06 168)", text: "oklch(0.28 0.10 168)" }
  if (action === "checked-out")           return { bg: "oklch(0.92 0.04 240)", text: "oklch(0.26 0.08 240)" }
  if (action === "sent-to-sterilization") return { bg: "oklch(0.94 0.06 55)",  text: "oklch(0.38 0.12 55)"  }
  return                                         { bg: "oklch(0.93 0 0)",       text: "oklch(0.42 0 0)"      }
}

const ROOMS = ["OR-1", "OR-2", "OR-3", "OR-4", "ICU", "Recovery", "Other"]

// ─── Create form ───────────────────────────────────────────────────────────────

type CreateForm = { name: string; surgeon: string; room: string; notes: string }

function CreatePanel({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState<CreateForm>({ name: "", surgeon: "", room: "OR-1", notes: "" })
  const [saving, setSaving] = useState(false)

  const valid = form.name.trim() && form.surgeon.trim()

  const handleSubmit = async () => {
    if (!valid) return
    setSaving(true)
    await api.operations.create(form)
    setForm({ name: "", surgeon: "", room: "OR-1", notes: "" })
    setSaving(false)
    onCreated()
  }

  return (
    <div className="rounded-xl p-5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
      <h3 className="text-sm font-semibold mb-4" style={{ color: "oklch(0.18 0.025 240)" }}>New Operation</h3>
      <div className="grid grid-cols-3 gap-4 mb-4">
        <div className="col-span-3 space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.40 0.02 240)" }}>Operation Name</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Appendectomy — Dr. Santos"
            className="w-full rounded-lg px-3 py-2.5 text-sm outline-none"
            style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.40 0.02 240)" }}>Surgeon</label>
          <input
            type="text"
            value={form.surgeon}
            onChange={(e) => setForm((f) => ({ ...f, surgeon: e.target.value }))}
            placeholder="e.g. Dr. Santos"
            className="w-full rounded-lg px-3 py-2.5 text-sm outline-none"
            style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.40 0.02 240)" }}>Operating Room</label>
          <select
            value={form.room}
            onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))}
            className="w-full rounded-lg px-3 py-2.5 text-sm outline-none"
            style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
          >
            {ROOMS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.40 0.02 240)" }}>Notes</label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Optional notes"
            className="w-full rounded-lg px-3 py-2.5 text-sm outline-none"
            style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
          />
        </div>
      </div>
      <button
        onClick={handleSubmit}
        disabled={!valid || saving}
        className="rounded-lg px-5 py-2.5 text-sm font-medium transition-all"
        style={{
          background: !valid || saving ? "oklch(0.75 0.02 240)" : "oklch(0.22 0.04 240)",
          color: "oklch(0.97 0.004 220)",
          cursor: !valid || saving ? "not-allowed" : "pointer",
        }}
      >
        {saving ? "Creating…" : "Create Operation"}
      </button>
    </div>
  )
}

// ─── Operation detail panel ────────────────────────────────────────────────────

function OperationDetail({ op, onClose, onRefresh }: { op: Operation; onClose: () => void; onRefresh: () => void }) {
  const { user }                      = useAuth()
  const [scans, setScans]             = useState<ScanEvent[]>([])
  const [summary, setSummary]         = useState<OperationSummary | null>(null)
  const [loading, setLoading]         = useState(true)
  const [acting, setActing]           = useState(false)
  const [pendingTags, setPendingTags] = useState<PendingTag[]>([])
  const [loggingTag, setLoggingTag]   = useState<string | null>(null)
  const [wsStatus, setWsStatus]       = useState<"connecting" | "connected" | "disconnected">("connecting")
  const wsRef    = useRef<WebSocket | null>(null)
  const eqMapRef = useRef<Map<string, Equipment>>(new Map())

  // Keep equipment map up-to-date for tag resolution
  useEffect(() => {
    api.equipment.list().then((items) => {
      eqMapRef.current = new Map(items.map((e) => [e.tag_uuid, e]))
    })
  }, [])

  const loadAll = async () => {
    const [s, sum] = await Promise.all([
      api.operations.scans(op.id),
      api.operations.summary(op.id),
    ])
    setScans(s)
    setSummary(sum)
  }

  useEffect(() => {
    loadAll().finally(() => setLoading(false))
  }, [op.id])

  // WebSocket — live raw_tag feed + auto-refresh when a scan is logged for this op
  useEffect(() => {
    if (op.status === "completed") return

    const connect = () => {
      const ws = new WebSocket("ws://localhost:8000/ws/scanner")
      wsRef.current = ws
      ws.onopen  = () => setWsStatus("connected")
      ws.onclose = () => { setWsStatus("disconnected"); setTimeout(connect, 3000) }
      ws.onerror = () => ws.close()
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data)
        if (msg.type === "raw_tag") {
          const uuid: string = msg.uuid
          const equipment = eqMapRef.current.get(uuid) ?? null
          setPendingTags((prev) => {
            const filtered = prev.filter((t) => t.uuid !== uuid)
            return [{ uuid, port: msg.port, ts: msg.ts, equipment }, ...filtered]
          })
        } else if (msg.type === "scan" && msg.data?.operation_id === op.id) {
          loadAll()
        }
      }
    }
    connect()
    return () => { wsRef.current?.close(); wsRef.current = null }
  }, [op.id, op.status])

  const logScan = async (tag_uuid: string, action: "checked-out" | "returned") => {
    setLoggingTag(tag_uuid)
    try {
      await api.scans.create({
        tag_uuid,
        action,
        operation_id: op.id,
        operator:     user?.name ?? "",
        device_id:    "COM22",
      })
      setPendingTags((prev) => prev.filter((t) => t.uuid !== tag_uuid))
      await loadAll()
    } finally {
      setLoggingTag(null)
    }
  }

  const setStatus = async (status: Operation["status"]) => {
    setActing(true)
    await api.operations.update(op.id, { status })
    onRefresh()
    setActing(false)
  }

  const handleDelete = async () => {
    if (!confirm(`Delete "${op.name}"?`)) return
    await api.operations.delete(op.id)
    onClose()
    onRefresh()
  }

  const s = statusStyle(op.status)

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>

      {/* ── Header ── */}
      <div className="flex items-start justify-between px-6 py-5 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>{op.name}</h2>
            <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: s.bg, color: s.text }}>
              {op.status === "active" && (
                <span className="relative flex h-1.5 w-1.5 mr-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-75" style={{ background: s.text }} />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: s.text }} />
                </span>
              )}
              {s.label}
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>
            <span>{op.surgeon || "—"}</span>
            <span>·</span>
            <span>{op.room || "—"}</span>
            {op.started_at && <><span>·</span><span>Started {fmtDatetime(op.started_at)}</span></>}
            {op.ended_at   && <><span>·</span><span>Ended {fmtDatetime(op.ended_at)}</span></>}
            {op.notes      && <><span>·</span><span className="italic">{op.notes}</span></>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {op.status === "preparing" && (
            <button
              onClick={() => setStatus("active")}
              disabled={acting}
              className="rounded-lg px-3 py-1.5 text-xs font-medium"
              style={{ background: "oklch(0.92 0.06 168)", color: "oklch(0.28 0.10 168)" }}
            >
              Start Operation
            </button>
          )}
          {op.status === "active" && (
            <button
              onClick={() => setStatus("completed")}
              disabled={acting}
              className="rounded-lg px-3 py-1.5 text-xs font-medium"
              style={{ background: "oklch(0.22 0.04 240)", color: "oklch(0.97 0.004 220)" }}
            >
              Complete
            </button>
          )}
          {op.status !== "active" && (
            <button
              onClick={handleDelete}
              className="rounded-lg px-3 py-1.5 text-xs font-medium"
              style={{ background: "oklch(0.95 0.02 25)", color: "oklch(0.45 0.14 25)" }}
            >
              Delete
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs font-medium"
            style={{ background: "oklch(0.95 0.004 220)", color: "oklch(0.50 0.015 230)" }}
          >
            Close
          </button>
        </div>
      </div>

      {/* ── Live scan panel (preparing / active only) ── */}
      {op.status !== "completed" && (
        <div className="border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
          <div className="px-6 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>
                {op.status === "preparing" ? "Scan In — Load Instruments" : "Scan In / Scan Out"}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: "oklch(0.55 0.015 230)" }}>
                {op.status === "preparing"
                  ? "Scan instruments on COM22 to check them out before the operation starts"
                  : "Scan instruments to check out new ones or return them after use"}
              </p>
            </div>
            {/* WS status dot */}
            <div className="flex items-center gap-2 rounded-lg px-3 py-1.5 shrink-0" style={{ background: "oklch(0.97 0.004 220)", border: "1px solid oklch(0.91 0.006 220)" }}>
              <span className="relative flex h-1.5 w-1.5">
                {wsStatus === "connected" && (
                  <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-60" style={{ background: "oklch(0.50 0.14 168)" }} />
                )}
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{
                  background: wsStatus === "connected"  ? "oklch(0.50 0.14 168)"
                            : wsStatus === "connecting" ? "oklch(0.60 0.14 55)"
                            :                             "oklch(0.58 0.015 230)",
                }} />
              </span>
              <span className="text-xs font-mono" style={{ color: "oklch(0.50 0.015 230)" }}>
                {wsStatus === "connected" ? "COM22 Live" : wsStatus === "connecting" ? "Connecting…" : "Disconnected"}
              </span>
            </div>
          </div>

          {pendingTags.length === 0 ? (
            <div className="px-6 pb-5 flex items-center gap-2.5">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-40" style={{ background: "oklch(0.55 0.10 240)" }} />
                <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: "oklch(0.55 0.10 240)" }} />
              </span>
              <span className="text-xs" style={{ color: "oklch(0.62 0.010 230)" }}>Waiting for tags on COM22 — hold an instrument near the reader</span>
            </div>
          ) : (
            <div className="mx-6 mb-5 rounded-lg overflow-hidden" style={{ border: "1px solid oklch(0.91 0.006 220)" }}>
              {pendingTags.map((tag, i) => {
                const isLogging = loggingTag === tag.uuid
                return (
                  <div
                    key={tag.uuid}
                    className="px-4 py-3 flex items-center gap-4"
                    style={{
                      background:   "oklch(0.985 0.003 220)",
                      borderBottom: i < pendingTags.length - 1 ? "1px solid oklch(0.93 0.005 220)" : undefined,
                    }}
                  >
                    {/* Tag info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono text-xs font-medium" style={{ color: "oklch(0.32 0.04 240)" }}>{tag.uuid}</span>
                        {tag.equipment ? (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: "oklch(0.92 0.06 168)", color: "oklch(0.28 0.10 168)" }}>
                            Registered
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: "oklch(0.94 0.06 55)", color: "oklch(0.38 0.12 55)" }}>
                            Not Registered
                          </span>
                        )}
                      </div>
                      {tag.equipment ? (
                        <span className="text-xs font-medium" style={{ color: "oklch(0.38 0.025 240)" }}>
                          {tag.equipment.name}
                          <span className="ml-1.5 font-normal" style={{ color: "oklch(0.58 0.012 230)" }}>· {tag.equipment.category}</span>
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: "oklch(0.62 0.012 230)" }}>
                          Register this tag in Tag Reader before using it in an operation
                        </span>
                      )}
                    </div>

                    {/* Timestamp */}
                    <span className="font-mono text-xs shrink-0" style={{ color: "oklch(0.62 0.010 230)" }}>
                      {tag.ts.split(" ")[1] ?? tag.ts}
                    </span>

                    {/* Action buttons — only for registered instruments */}
                    {tag.equipment && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => logScan(tag.uuid, "checked-out")}
                          disabled={isLogging}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity"
                          style={{
                            background: "oklch(0.92 0.04 240)",
                            color:      "oklch(0.26 0.08 240)",
                            opacity:    isLogging ? 0.5 : 1,
                            cursor:     isLogging ? "not-allowed" : "pointer",
                          }}
                        >
                          Scan In
                        </button>
                        {op.status === "active" && (
                          <button
                            onClick={() => logScan(tag.uuid, "returned")}
                            disabled={isLogging}
                            className="rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity"
                            style={{
                              background: "oklch(0.92 0.06 168)",
                              color:      "oklch(0.28 0.10 168)",
                              opacity:    isLogging ? 0.5 : 1,
                              cursor:     isLogging ? "not-allowed" : "pointer",
                            }}
                          >
                            Scan Out
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Reconciliation summary ── */}
      {summary && (
        <div className="px-6 py-4 border-b" style={{ borderColor: "oklch(0.95 0.004 220)" }}>
          {/* Counters */}
          <div className="flex items-center gap-6 mb-3">
            {[
              { label: "Instruments",  value: summary.total_instruments, accent: "oklch(0.22 0.04 240)" },
              { label: "Returned",     value: summary.total_returned,    accent: "oklch(0.35 0.12 168)" },
              { label: "Missing",      value: summary.total_missing,
                accent: summary.total_missing > 0 ? "oklch(0.50 0.18 25)" : "oklch(0.55 0.015 230)" },
            ].map((stat) => (
              <div key={stat.label} className="flex items-center gap-2">
                <span className="text-lg font-semibold tabular-nums" style={{ color: stat.accent }}>{stat.value}</span>
                <span className="text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>{stat.label}</span>
              </div>
            ))}
          </div>

          {/* Missing instruments warning */}
          {summary.total_missing > 0 && (
            <div className="rounded-lg overflow-hidden" style={{ border: "1px solid oklch(0.88 0.08 25)" }}>
              <div className="px-4 py-2.5 flex items-center gap-2" style={{ background: "oklch(0.97 0.04 25)" }}>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" style={{ color: "oklch(0.50 0.18 25)", flexShrink: 0 }}>
                  <path d="M8 2L14.9 14H1.1L8 2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" fill="none"/>
                  <path d="M8 7v3M8 12h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                <span className="text-xs font-semibold" style={{ color: "oklch(0.45 0.16 25)" }}>
                  {summary.total_missing} instrument{summary.total_missing !== 1 ? "s" : ""} checked out — not yet returned
                </span>
              </div>
              <div>
                {summary.missing.map((item, i) => (
                  <div
                    key={item.equipment_id}
                    className="px-4 py-2.5 flex items-center gap-4"
                    style={{
                      background:   "oklch(0.99 0.015 25)",
                      borderTop:    i > 0 ? "1px solid oklch(0.93 0.04 25)" : undefined,
                    }}
                  >
                    <div className="flex-1">
                      <span className="text-xs font-medium" style={{ color: "oklch(0.28 0.08 25)" }}>{item.equipment_name}</span>
                      <span className="text-xs ml-2" style={{ color: "oklch(0.55 0.06 25)" }}>{item.equipment_category}</span>
                    </div>
                    <span className="font-mono text-xs" style={{ color: "oklch(0.52 0.04 25)" }}>{item.tag_uuid}</span>
                    <span className="font-mono text-xs" style={{ color: "oklch(0.62 0.04 25)" }}>
                      {item.scanned_at.split(" ")[1]?.slice(0, 8)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* All clear */}
          {summary.total_missing === 0 && summary.total_instruments > 0 && (
            <div className="rounded-lg px-4 py-2.5 flex items-center gap-2" style={{ background: "oklch(0.96 0.04 168)", border: "1px solid oklch(0.88 0.08 168)" }}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" style={{ color: "oklch(0.38 0.12 168)", flexShrink: 0 }}>
                <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5"/>
                <path d="M5 8l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span className="text-xs font-medium" style={{ color: "oklch(0.32 0.10 168)" }}>All instruments accounted for</span>
            </div>
          )}
        </div>
      )}

      {/* ── Scan history table ── */}
      {loading ? (
        <div className="px-6 py-10 text-center text-sm" style={{ color: "oklch(0.58 0.012 230)" }}>Loading…</div>
      ) : scans.length === 0 ? (
        <div className="px-6 py-10 text-center space-y-1">
          <p className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>No scan events yet.</p>
          {op.status !== "completed" && (
            <p className="text-xs" style={{ color: "oklch(0.65 0.010 230)" }}>
              Scan instruments using the panel above — events will appear here in real time.
            </p>
          )}
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid oklch(0.95 0.004 220)" }}>
              {["Tag UUID", "Instrument", "Category", "Action", "Device", "Operator", "Time"].map((h) => (
                <th key={h} className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scans.map((scan, i) => {
              const ac = actionColor(scan.action)
              return (
                <tr
                  key={scan.id}
                  style={{ borderBottom: i < scans.length - 1 ? "1px solid oklch(0.96 0.003 220)" : undefined }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "oklch(0.985 0.003 220)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <td className="px-6 py-3"><span className="font-mono text-xs" style={{ color: "oklch(0.50 0.015 230)" }}>{scan.tag_uuid}</span></td>
                  <td className="px-6 py-3 text-xs font-medium" style={{ color: "oklch(0.25 0.03 240)" }}>{scan.equipment_name ?? "—"}</td>
                  <td className="px-6 py-3 text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{scan.equipment_category ?? "—"}</td>
                  <td className="px-6 py-3">
                    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: ac.bg, color: ac.text }}>
                      {fmtAction(scan.action)}
                    </span>
                  </td>
                  <td className="px-6 py-3"><span className="font-mono text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{scan.device_id || "—"}</span></td>
                  <td className="px-6 py-3 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{scan.operator || "—"}</td>
                  <td className="px-6 py-3"><span className="font-mono text-xs" style={{ color: "oklch(0.42 0.025 240)" }}>{scan.scanned_at.split(" ")[1]?.slice(0, 8)}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function OperationsPage() {
  const [operations, setOperations] = useState<Operation[]>([])
  const [loading, setLoading]       = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [selected, setSelected]     = useState<Operation | null>(null)

  const load = async () => {
    const ops = await api.operations.list()
    setOperations(ops)
    if (selected) {
      const refreshed = ops.find((o) => o.id === selected.id)
      setSelected(refreshed ?? null)
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [])

  const handleStatusChange = async (op: Operation, status: Operation["status"]) => {
    await api.operations.update(op.id, { status })
    load()
  }

  const total     = operations.length
  const preparing = operations.filter((o) => o.status === "preparing").length
  const active    = operations.filter((o) => o.status === "active").length
  const completed = operations.filter((o) => o.status === "completed").length
  const activeOp  = operations.find((o) => o.status === "active")

  if (loading) {
    return <div className="flex h-full items-center justify-center text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>Loading…</div>
  }

  return (
    <div className="space-y-5">

      {/* Stats + actions */}
      <div className="flex items-center gap-4">
        {[
          { label: "Total",     value: total,     accent: "oklch(0.22 0.04 240)" },
          { label: "Preparing", value: preparing, accent: "oklch(0.28 0.08 240)" },
          { label: "Active",    value: active,    accent: "oklch(0.35 0.12 168)" },
          { label: "Completed", value: completed, accent: "oklch(0.50 0.015 230)" },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-3 rounded-xl px-5 py-4" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
            <span className="text-2xl font-semibold tabular-nums" style={{ color: s.accent }}>{s.value}</span>
            <span className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{s.label}</span>
          </div>
        ))}
        <div className="flex-1" />
        <button
          onClick={() => { setShowCreate((v) => !v); setSelected(null) }}
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
          style={{ background: showCreate ? "oklch(0.95 0.004 220)" : "oklch(0.22 0.04 240)", color: showCreate ? "oklch(0.45 0.015 230)" : "oklch(0.97 0.004 220)" }}
        >
          {showCreate ? "Cancel" : (
            <>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <rect x="1" y="7" width="14" height="2" rx="1" fill="currentColor" />
                <rect x="7" y="1" width="2" height="14" rx="1" fill="currentColor" />
              </svg>
              New Operation
            </>
          )}
        </button>
      </div>

      {/* Create form */}
      {showCreate && (
        <CreatePanel onCreated={() => { setShowCreate(false); load() }} />
      )}

      {/* Active operation banner */}
      {activeOp && !selected && (
        <div
          className="rounded-xl px-6 py-4 flex items-center gap-4 cursor-pointer"
          style={{ background: "oklch(0.95 0.06 168)", border: "1px solid oklch(0.88 0.08 168)" }}
          onClick={() => setSelected(activeOp)}
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-75" style={{ background: "oklch(0.50 0.14 168)" }} />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: "oklch(0.45 0.14 168)" }} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold" style={{ color: "oklch(0.22 0.08 168)" }}>{activeOp.name}</p>
            <p className="text-xs mt-0.5" style={{ color: "oklch(0.38 0.08 168)" }}>
              {activeOp.surgeon} · {activeOp.room} · Started {fmtDatetime(activeOp.started_at)} · {activeOp.scan_count ?? 0} scans
            </p>
          </div>
          <span className="text-xs font-medium" style={{ color: "oklch(0.35 0.10 168)" }}>View details →</span>
        </div>
      )}

      {/* Operation detail */}
      {selected && (
        <OperationDetail
          op={selected}
          onClose={() => setSelected(null)}
          onRefresh={load}
        />
      )}

      {/* Operations list */}
      <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
          <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>All Operations</h2>
        </div>

        {operations.length === 0 ? (
          <div className="px-5 py-16 text-center space-y-1">
            <p className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>No operations yet.</p>
            <p className="text-xs" style={{ color: "oklch(0.65 0.010 230)" }}>Create one to start tracking instrument usage per procedure.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid oklch(0.95 0.004 220)" }}>
                {["Operation", "Surgeon", "Room", "Status", "Scans", "Started", "Ended", ""].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {operations.map((op, i) => {
                const s = statusStyle(op.status)
                const isSelected = selected?.id === op.id
                return (
                  <tr
                    key={op.id}
                    style={{
                      borderBottom: i < operations.length - 1 ? "1px solid oklch(0.96 0.003 220)" : undefined,
                      background: isSelected ? "oklch(0.97 0.005 240)" : undefined,
                    }}
                    onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = "oklch(0.985 0.003 220)" }}
                    onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = "transparent" }}
                  >
                    <td className="px-5 py-3.5 font-medium" style={{ color: "oklch(0.20 0.025 240)" }}>{op.name}</td>
                    <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{op.surgeon || "—"}</td>
                    <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{op.room || "—"}</td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: s.bg, color: s.text }}>
                        {op.status === "active" && (
                          <span className="relative flex h-1.5 w-1.5">
                            <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-75" style={{ background: s.text }} />
                            <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: s.text }} />
                          </span>
                        )}
                        {s.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums text-xs font-medium" style={{ color: "oklch(0.38 0.025 240)" }}>{op.scan_count ?? 0}</td>
                    <td className="px-5 py-3.5"><span className="font-mono text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>{fmtDatetime(op.started_at)}</span></td>
                    <td className="px-5 py-3.5"><span className="font-mono text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>{fmtDatetime(op.ended_at)}</span></td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setSelected(isSelected ? null : op)}
                          className="text-xs rounded px-2.5 py-1 font-medium"
                          style={{ background: isSelected ? "oklch(0.22 0.04 240)" : "oklch(0.95 0.004 220)", color: isSelected ? "oklch(0.97 0.004 220)" : "oklch(0.45 0.015 230)" }}
                        >
                          {isSelected ? "Close" : "View"}
                        </button>
                        {op.status === "preparing" && (
                          <button
                            onClick={() => handleStatusChange(op, "active")}
                            className="text-xs rounded px-2.5 py-1 font-medium"
                            style={{ background: "oklch(0.92 0.06 168)", color: "oklch(0.28 0.10 168)" }}
                          >
                            Start
                          </button>
                        )}
                        {op.status === "active" && (
                          <button
                            onClick={() => handleStatusChange(op, "completed")}
                            className="text-xs rounded px-2.5 py-1 font-medium"
                            style={{ background: "oklch(0.22 0.04 240)", color: "oklch(0.97 0.004 220)" }}
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
