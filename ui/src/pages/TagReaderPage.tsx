import { useState, useEffect, useRef } from "react"
import { api, type Equipment } from "@/lib/api"

type RawTag = {
  uuid:  string
  port:  string
  ts:    string
  known: boolean
  equipment?: Equipment
}

type AddForm = {
  name:     string
  category: string
  qty:      string
  location: string
}

const CATEGORIES = ["Cutting", "Clamping", "Retraction", "Laparoscopic", "Suturing", "Other"]

export default function TagReaderPage() {
  const [tags, setTags]           = useState<RawTag[]>([])
  const [, setEquipment]          = useState<Equipment[]>([])
  const [wsStatus, setWsStatus]   = useState<"connecting" | "connected" | "disconnected">("connecting")
  const [adding, setAdding]       = useState<string | null>(null)   // uuid being registered
  const [saving, setSaving]       = useState(false)
  const [form, setForm]           = useState<AddForm>({ name: "", category: "Other", qty: "1", location: "" })
  const [flash, setFlash]         = useState<string | null>(null)   // uuid of latest new tag
  const wsRef = useRef<WebSocket | null>(null)

  // Load existing equipment to check if tags are known
  useEffect(() => {
    api.equipment.list().then(setEquipment)
  }, [])

  // WebSocket
  useEffect(() => {
    const connect = () => {
      const ws = new WebSocket("ws://localhost:8000/ws/scanner")
      wsRef.current = ws
      ws.onopen  = () => setWsStatus("connected")
      ws.onclose = () => { setWsStatus("disconnected"); setTimeout(connect, 3000) }
      ws.onerror = () => ws.close()
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data)
        if (msg.type !== "raw_tag") return
        const uuid: string = msg.uuid
        setEquipment((prev) => {
          const eq = prev.find((x) => x.tag_uuid === uuid)
          const newTag: RawTag = { uuid, port: msg.port, ts: msg.ts, known: !!eq, equipment: eq }
          setTags((prev) => {
            // Deduplicate — move to top if already seen
            const filtered = prev.filter((t) => t.uuid !== uuid)
            return [newTag, ...filtered].slice(0, 100)
          })
          setFlash(uuid)
          setTimeout(() => setFlash(null), 1200)
          return prev
        })
      }
    }
    connect()
    return () => { wsRef.current?.close(); wsRef.current = null }
  }, [])

  const handleRegister = async (uuid: string) => {
    if (!form.name || !form.location) return
    setSaving(true)
    await api.equipment.create({
      tag_uuid:  uuid,
      name:      form.name,
      category:  form.category,
      qty:       parseInt(form.qty) || 1,
      available: parseInt(form.qty) || 1,
      location:  form.location,
      status:    "available",
    })
    const updated = await api.equipment.list()
    setEquipment(updated)
    setTags((prev) => prev.map((t) => {
      if (t.uuid !== uuid) return t
      const eq = updated.find((x) => x.tag_uuid === uuid)
      return { ...t, known: true, equipment: eq }
    }))
    setAdding(null)
    setForm({ name: "", category: "Other", qty: "1", location: "" })
    setSaving(false)
  }

  const knownCount   = tags.filter((t) => t.known).length
  const unknownCount = tags.filter((t) => !t.known).length

  return (
    <div className="space-y-5">

      {/* Header strip */}
      <div className="flex items-center gap-4">
        {[
          { label: "Tags Seen",   value: tags.length,   accent: "oklch(0.22 0.04 240)" },
          { label: "Registered",  value: knownCount,    accent: "oklch(0.38 0.12 168)" },
          { label: "Unregistered",value: unknownCount,  accent: "oklch(0.50 0.14 55)"  },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-3 rounded-xl px-5 py-4" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
            <span className="text-2xl font-semibold tabular-nums" style={{ color: s.accent }}>{s.value}</span>
            <span className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{s.label}</span>
          </div>
        ))}

        <div className="flex-1" />

        {/* WS status */}
        <div className="flex items-center gap-2 rounded-lg px-4 py-2.5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <span className="relative flex h-2 w-2">
            {wsStatus === "connected" && (
              <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-60" style={{ background: "oklch(0.60 0.15 168)" }} />
            )}
            <span className="relative inline-flex h-2 w-2 rounded-full" style={{
              background: wsStatus === "connected"  ? "oklch(0.60 0.15 168)"
                        : wsStatus === "connecting" ? "oklch(0.60 0.14 55)"
                        :                             "oklch(0.58 0.015 230)",
            }} />
          </span>
          <span className="text-xs font-medium" style={{ color: "oklch(0.45 0.015 230)" }}>
            {wsStatus === "connected" ? "Live — COM22" : wsStatus === "connecting" ? "Connecting…" : "Disconnected"}
          </span>
        </div>
      </div>

      {/* Instruction banner */}
      <div className="rounded-xl px-5 py-4 flex items-start gap-3" style={{ background: "oklch(0.97 0.008 240)", border: "1px solid oklch(0.91 0.012 240)" }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0 mt-0.5" style={{ color: "oklch(0.45 0.10 240)" }}>
          <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M8 5v3.5M8 11h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <p className="text-xs leading-relaxed" style={{ color: "oklch(0.38 0.018 240)" }}>
          Hold a tag near the YRM1004 reader on <span className="font-mono font-semibold">COM22</span>. The UUID will appear below instantly.
          Tags shown in <span className="font-semibold" style={{ color: "oklch(0.50 0.14 55)" }}>amber</span> are not yet linked to any instrument — click <span className="font-semibold">Register</span> to add them.
        </p>
      </div>

      {/* Tag feed */}
      <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
          <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>Live Tag Feed</h2>
          <p className="text-xs mt-0.5" style={{ color: "oklch(0.55 0.015 230)" }}>Tags appear as the scanner reads them — newest at top</p>
        </div>

        {tags.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            {/* Animated radar */}
            <div className="relative flex h-12 w-12 items-center justify-center">
              <span className="absolute inline-flex h-full w-full rounded-full opacity-20 animate-ping" style={{ background: "oklch(0.55 0.10 240)" }} />
              <span className="absolute inline-flex h-8 w-8 rounded-full opacity-30 animate-ping" style={{ background: "oklch(0.55 0.10 240)", animationDelay: "0.3s" }} />
              <svg width="22" height="22" viewBox="0 0 16 16" fill="none" style={{ color: "oklch(0.50 0.10 240)" }}>
                <path d="M1 5V3a2 2 0 012-2h2M11 1h2a2 2 0 012 2v2M15 11v2a2 2 0 01-2 2h-2M5 15H3a2 2 0 01-2-2v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                <rect x="5" y="7" width="6" height="2" rx="1" fill="currentColor"/>
              </svg>
            </div>
            <p className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>Waiting for tags…</p>
            <p className="text-xs" style={{ color: "oklch(0.65 0.010 230)" }}>Scan a tag with the YRM1004 to see its UUID here</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "oklch(0.95 0.004 220)" }}>
            {tags.map((tag) => {
              const isFlashing = flash === tag.uuid
              const isAdding   = adding === tag.uuid

              return (
                <div key={tag.uuid}>
                  <div
                    className="px-5 py-4 transition-colors"
                    style={{
                      background: isFlashing
                        ? "oklch(0.96 0.015 168)"
                        : tag.known
                          ? "transparent"
                          : "oklch(0.995 0.006 55)",
                    }}
                  >
                    <div className="flex items-center gap-4">
                      {/* UUID */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1">
                          <span
                            className="font-mono text-base font-semibold tracking-wider"
                            style={{ color: tag.known ? "oklch(0.22 0.04 240)" : "oklch(0.38 0.12 55)" }}
                          >
                            {tag.uuid}
                          </span>
                          {tag.known ? (
                            <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: "oklch(0.92 0.06 168)", color: "oklch(0.28 0.10 168)" }}>
                              Registered
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: "oklch(0.94 0.06 55)", color: "oklch(0.38 0.12 55)" }}>
                              Unregistered
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>
                          {tag.known && tag.equipment && (
                            <span className="font-medium" style={{ color: "oklch(0.38 0.025 240)" }}>
                              {tag.equipment.name}
                              <span className="ml-1.5 font-normal" style={{ color: "oklch(0.58 0.012 230)" }}>· {tag.equipment.category}</span>
                            </span>
                          )}
                          <span className="font-mono">{tag.ts}</span>
                          <span>via <span className="font-mono">{tag.port}</span></span>
                        </div>
                      </div>

                      {/* Action */}
                      {!tag.known && (
                        <button
                          onClick={() => setAdding(isAdding ? null : tag.uuid)}
                          className="shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-all"
                          style={{
                            background: isAdding ? "oklch(0.95 0.004 220)" : "oklch(0.22 0.04 240)",
                            color:      isAdding ? "oklch(0.45 0.015 230)" : "oklch(0.97 0.004 220)",
                          }}
                        >
                          {isAdding ? "Cancel" : "Register"}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline register form */}
                  {isAdding && (
                    <div className="px-5 pb-5 pt-2" style={{ background: "oklch(0.985 0.004 220)", borderTop: "1px solid oklch(0.93 0.005 220)" }}>
                      <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "oklch(0.40 0.02 240)" }}>
                        Register tag <span className="font-mono normal-case">{tag.uuid}</span>
                      </p>
                      <div className="grid grid-cols-4 gap-3 mb-3">
                        {/* Name */}
                        <div className="col-span-2 space-y-1">
                          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.48 0.018 230)" }}>Instrument Name</label>
                          <input
                            type="text"
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                            placeholder="e.g. Kelly Forceps"
                            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                            style={{ background: "oklch(1 0 0)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
                          />
                        </div>
                        {/* Category */}
                        <div className="space-y-1">
                          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.48 0.018 230)" }}>Category</label>
                          <select
                            value={form.category}
                            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                            style={{ background: "oklch(1 0 0)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
                          >
                            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                          </select>
                        </div>
                        {/* Qty */}
                        <div className="space-y-1">
                          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.48 0.018 230)" }}>Quantity</label>
                          <input
                            type="number"
                            min="1"
                            value={form.qty}
                            onChange={(e) => setForm((f) => ({ ...f, qty: e.target.value }))}
                            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                            style={{ background: "oklch(1 0 0)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
                          />
                        </div>
                        {/* Location */}
                        <div className="col-span-2 space-y-1">
                          <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.48 0.018 230)" }}>Location</label>
                          <input
                            type="text"
                            value={form.location}
                            onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                            placeholder="e.g. OR-1 Cabinet A"
                            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                            style={{ background: "oklch(1 0 0)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
                          />
                        </div>
                      </div>
                      <button
                        onClick={() => handleRegister(tag.uuid)}
                        disabled={saving || !form.name || !form.location}
                        className="rounded-lg px-5 py-2 text-sm font-medium transition-all"
                        style={{
                          background: saving || !form.name || !form.location ? "oklch(0.80 0.02 240)" : "oklch(0.22 0.04 240)",
                          color: "oklch(0.97 0.004 220)",
                          cursor: saving || !form.name || !form.location ? "not-allowed" : "pointer",
                        }}
                      >
                        {saving ? "Saving…" : "Add to Inventory"}
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
