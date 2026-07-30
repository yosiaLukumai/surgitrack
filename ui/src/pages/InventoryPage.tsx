import { useState, useEffect, useMemo } from "react"
import { api, type Equipment, type ScanEvent } from "@/lib/api"

// ─── Constants ─────────────────────────────────────────────────────────────────

const CATEGORIES = ["Cutting", "Clamping", "Retraction", "Laparoscopic", "Suturing", "Other"]

const STATUSES: Equipment["status"][] = ["available", "in-use", "low-stock", "maintenance"]

// ─── Helpers ───────────────────────────────────────────────────────────────────

function statusStyle(status: string) {
  switch (status) {
    case "available":   return { bg: "oklch(0.92 0.06 168)", text: "oklch(0.28 0.10 168)", label: "Available"   }
    case "in-use":      return { bg: "oklch(0.92 0.04 240)", text: "oklch(0.26 0.08 240)", label: "In Use"      }
    case "low-stock":   return { bg: "oklch(0.94 0.06 55)",  text: "oklch(0.38 0.12 55)",  label: "Low Stock"   }
    case "maintenance": return { bg: "oklch(0.93 0.04 30)",  text: "oklch(0.40 0.10 30)",  label: "Maintenance" }
    default:            return { bg: "oklch(0.92 0 0)",      text: "oklch(0.40 0 0)",       label: status        }
  }
}

function fmtAction(a: string) {
  return a.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function actionColor(action: string) {
  if (action === "returned")              return { bg: "oklch(0.92 0.06 168)", text: "oklch(0.28 0.10 168)" }
  if (action === "checked-out")           return { bg: "oklch(0.92 0.04 240)", text: "oklch(0.26 0.08 240)" }
  if (action === "sent-to-sterilization") return { bg: "oklch(0.94 0.06 55)",  text: "oklch(0.38 0.12 55)"  }
  return                                         { bg: "oklch(0.93 0 0)",       text: "oklch(0.40 0 0)"      }
}

// ─── Field input ───────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.42 0.018 230)" }}>
        {label}
      </label>
      {children}
    </div>
  )
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg px-3 py-2 text-sm outline-none"
      style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
    />
  )
}

function NumInput({ value, onChange, min = 0 }: { value: number; onChange: (v: number) => void; min?: number }) {
  return (
    <input
      type="number"
      min={min}
      value={value}
      onChange={(e) => onChange(parseInt(e.target.value) || 0)}
      className="w-full rounded-lg px-3 py-2 text-sm outline-none tabular-nums"
      style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
    />
  )
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg px-3 py-2 text-sm outline-none"
      style={{ background: "oklch(0.96 0.004 220)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
    >
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  )
}

// ─── Create form ───────────────────────────────────────────────────────────────

type EquipmentForm = {
  tag_uuid: string; name: string; category: string
  qty: number; available: number; location: string; status: Equipment["status"]
}

const EMPTY_FORM: EquipmentForm = {
  tag_uuid: "", name: "", category: "Other",
  qty: 1, available: 1, location: "", status: "available" as Equipment["status"],
}

function CreateForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const [form, setForm] = useState<EquipmentForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const set = (k: keyof EquipmentForm) => (v: string | number) => setForm((f) => ({ ...f, [k]: v as never }))
  const valid = form.tag_uuid.trim() && form.name.trim() && form.location.trim()

  const handleSubmit = async () => {
    if (!valid) return
    setSaving(true)
    await api.equipment.create({ ...form, qty: form.qty, available: form.available })
    setSaving(false)
    onCreated()
  }

  return (
    <div className="rounded-xl p-5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
      <h3 className="text-sm font-semibold mb-4" style={{ color: "oklch(0.18 0.025 240)" }}>Add Equipment</h3>
      <div className="grid grid-cols-4 gap-4 mb-4">
        <div className="col-span-2">
          <Field label="Tag UUID">
            <TextInput value={form.tag_uuid} onChange={set("tag_uuid")} placeholder="e.g. E2003411B802011820360000" />
          </Field>
        </div>
        <div className="col-span-2">
          <Field label="Instrument Name">
            <TextInput value={form.name} onChange={set("name")} placeholder="e.g. Kelly Forceps" />
          </Field>
        </div>
        <Field label="Category">
          <Select value={form.category} onChange={set("category")} options={CATEGORIES} />
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={set("status")} options={STATUSES} />
        </Field>
        <Field label="Total Qty">
          <NumInput value={form.qty} onChange={(v) => setForm((f) => ({ ...f, qty: v, available: Math.min(f.available, v) }))} min={1} />
        </Field>
        <Field label="Available">
          <NumInput value={form.available} onChange={set("available")} min={0} />
        </Field>
        <div className="col-span-4">
          <Field label="Location">
            <TextInput value={form.location} onChange={set("location")} placeholder="e.g. OR-1 Cabinet A" />
          </Field>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={handleSubmit}
          disabled={!valid || saving}
          className="rounded-lg px-5 py-2 text-sm font-medium"
          style={{
            background: !valid || saving ? "oklch(0.78 0.02 240)" : "oklch(0.22 0.04 240)",
            color: "oklch(0.97 0.004 220)",
            cursor: !valid || saving ? "not-allowed" : "pointer",
          }}
        >
          {saving ? "Saving…" : "Add to Inventory"}
        </button>
        <button
          onClick={onCancel}
          className="rounded-lg px-5 py-2 text-sm font-medium"
          style={{ background: "oklch(0.95 0.004 220)", color: "oklch(0.45 0.015 230)" }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

// ─── Edit row ──────────────────────────────────────────────────────────────────

function EditRow({ item, onSaved, onCancel }: { item: Equipment; onSaved: () => void; onCancel: () => void }) {
  const [form, setForm] = useState<EquipmentForm>({
    tag_uuid: item.tag_uuid,
    name: item.name,
    category: item.category,
    qty: item.qty,
    available: item.available,
    location: item.location,
    status: item.status,
  })
  const [saving, setSaving] = useState(false)
  const set = (k: keyof EquipmentForm) => (v: string | number) => setForm((f) => ({ ...f, [k]: v as never }))

  const handleSave = async () => {
    setSaving(true)
    await api.equipment.update(item.id, { ...form })
    setSaving(false)
    onSaved()
  }

  return (
    <tr style={{ background: "oklch(0.975 0.006 240)" }}>
      <td className="px-5 py-3" colSpan={9}>
        <div className="grid grid-cols-6 gap-3 mb-3">
          <div className="col-span-2">
            <Field label="Tag UUID">
              <TextInput value={form.tag_uuid} onChange={set("tag_uuid")} />
            </Field>
          </div>
          <div className="col-span-2">
            <Field label="Name">
              <TextInput value={form.name} onChange={set("name")} />
            </Field>
          </div>
          <Field label="Category">
            <Select value={form.category} onChange={set("category")} options={CATEGORIES} />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={set("status")} options={STATUSES} />
          </Field>
          <Field label="Total Qty">
            <NumInput value={form.qty} onChange={(v) => setForm((f) => ({ ...f, qty: v, available: Math.min(f.available, v) }))} min={1} />
          </Field>
          <Field label="Available">
            <NumInput value={form.available} onChange={set("available")} min={0} />
          </Field>
          <div className="col-span-4">
            <Field label="Location">
              <TextInput value={form.location} onChange={set("location")} />
            </Field>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg px-4 py-1.5 text-xs font-medium"
            style={{ background: "oklch(0.22 0.04 240)", color: "oklch(0.97 0.004 220)" }}
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            onClick={onCancel}
            className="rounded-lg px-4 py-1.5 text-xs font-medium"
            style={{ background: "oklch(0.93 0.004 220)", color: "oklch(0.45 0.015 230)" }}
          >
            Cancel
          </button>
        </div>
      </td>
    </tr>
  )
}

// ─── Scan history panel ────────────────────────────────────────────────────────

function ScanHistory({ item, onClose }: { item: Equipment; onClose: () => void }) {
  const [scans, setScans] = useState<ScanEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.equipment.scans(item.id).then(setScans).finally(() => setLoading(false))
  }, [item.id])

  return (
    <tr style={{ background: "oklch(0.985 0.003 220)" }}>
      <td className="px-5 py-4" colSpan={9}>
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "oklch(0.40 0.02 240)" }}>
            Scan history — {item.name}
          </p>
          <button onClick={onClose} className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>Close</button>
        </div>
        {loading ? (
          <p className="text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>Loading…</p>
        ) : scans.length === 0 ? (
          <p className="text-xs" style={{ color: "oklch(0.58 0.012 230)" }}>No scans recorded for this instrument yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr>
                {["Action", "Device", "Operator", "Operation", "Time"].map((h) => (
                  <th key={h} className="pb-2 text-left font-medium uppercase tracking-wide" style={{ color: "oklch(0.58 0.012 230)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "oklch(0.95 0.004 220)" }}>
              {scans.map((s) => {
                const ac = actionColor(s.action)
                return (
                  <tr key={s.id}>
                    <td className="py-2">
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: ac.bg, color: ac.text }}>
                        {fmtAction(s.action)}
                      </span>
                    </td>
                    <td className="py-2 font-mono" style={{ color: "oklch(0.52 0.015 230)" }}>{s.device_id || "—"}</td>
                    <td className="py-2" style={{ color: "oklch(0.52 0.015 230)" }}>{s.operator || "—"}</td>
                    <td className="py-2" style={{ color: "oklch(0.52 0.015 230)" }}>{(s as any).operation_name ?? "—"}</td>
                    <td className="py-2 font-mono" style={{ color: "oklch(0.48 0.025 240)" }}>{s.scanned_at}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </td>
    </tr>
  )
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function InventoryPage() {
  const [equipment, setEquipment]   = useState<Equipment[]>([])
  const [loading, setLoading]       = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [editingId, setEditingId]   = useState<number | null>(null)
  const [historyId, setHistoryId]   = useState<number | null>(null)
  const [search, setSearch]         = useState("")
  const [filterCat, setFilterCat]   = useState("all")
  const [filterStatus, setFilterStatus] = useState("all")
  const [deleting, setDeleting]     = useState<number | null>(null)

  const load = () => api.equipment.list().then(setEquipment).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const categories = useMemo(
    () => ["all", ...Array.from(new Set(equipment.map((e) => e.category).filter(Boolean)))],
    [equipment]
  )

  const filtered = useMemo(() => {
    let list = equipment
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter((e) =>
        e.name.toLowerCase().includes(q) ||
        e.tag_uuid.toLowerCase().includes(q) ||
        e.location.toLowerCase().includes(q)
      )
    }
    if (filterCat !== "all")    list = list.filter((e) => e.category === filterCat)
    if (filterStatus !== "all") list = list.filter((e) => e.status === filterStatus)
    return list
  }, [equipment, search, filterCat, filterStatus])

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this equipment item?")) return
    setDeleting(id)
    await api.equipment.delete(id)
    setDeleting(null)
    load()
  }

  const totalQty   = equipment.reduce((s, e) => s + e.qty, 0)
  const totalAvail = equipment.reduce((s, e) => s + e.available, 0)
  const lowStock   = equipment.filter((e) => e.status === "low-stock").length
  const inUse      = equipment.filter((e) => e.status === "in-use").length

  if (loading) {
    return <div className="flex h-full items-center justify-center text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>Loading…</div>
  }

  return (
    <div className="space-y-5">

      {/* Stats + Add button */}
      <div className="flex items-center gap-4">
        {[
          { label: "Total Items",  value: equipment.length, accent: "oklch(0.22 0.04 240)" },
          { label: "Total Units",  value: totalQty,         accent: "oklch(0.22 0.04 240)" },
          { label: "Available",    value: totalAvail,       accent: "oklch(0.35 0.12 168)" },
          { label: "In Use",       value: inUse,            accent: "oklch(0.28 0.08 240)" },
          { label: "Low Stock",    value: lowStock,         accent: "oklch(0.48 0.14 55)"  },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2.5 rounded-xl px-4 py-3.5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
            <span className="text-xl font-semibold tabular-nums" style={{ color: s.accent }}>{s.value}</span>
            <span className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{s.label}</span>
          </div>
        ))}
        <div className="flex-1" />
        <button
          onClick={() => { setShowCreate((v) => !v); setEditingId(null); setHistoryId(null) }}
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
          style={{
            background: showCreate ? "oklch(0.95 0.004 220)" : "oklch(0.22 0.04 240)",
            color:      showCreate ? "oklch(0.45 0.015 230)" : "oklch(0.97 0.004 220)",
          }}
        >
          {showCreate ? "Cancel" : (
            <>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <rect x="1" y="7" width="14" height="2" rx="1" fill="currentColor" />
                <rect x="7" y="1" width="2" height="14" rx="1" fill="currentColor" />
              </svg>
              Add Equipment
            </>
          )}
        </button>
      </div>

      {/* Create form */}
      {showCreate && (
        <CreateForm
          onCreated={() => { setShowCreate(false); load() }}
          onCancel={() => setShowCreate(false)}
        />
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-3">
        {/* Search */}
        <div className="relative">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "oklch(0.60 0.012 230)" }}>
            <circle cx="6.5" cy="6.5" r="5" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M10.5 10.5l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, UUID, location…"
            className="rounded-lg pl-8 pr-3 py-2 text-sm outline-none w-64"
            style={{ background: "oklch(1 0 0)", color: "oklch(0.18 0.025 240)", border: "1px solid oklch(0.91 0.006 220)" }}
          />
        </div>

        {/* Category */}
        <div className="flex items-center gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setFilterCat(c)}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-all"
              style={{
                background: filterCat === c ? "oklch(0.22 0.04 240)" : "oklch(1 0 0)",
                color:      filterCat === c ? "oklch(0.97 0.004 220)" : "oklch(0.48 0.015 230)",
                border: "1px solid",
                borderColor: filterCat === c ? "transparent" : "oklch(0.91 0.006 220)",
              }}
            >
              {c === "all" ? "All Categories" : c}
            </button>
          ))}
        </div>

        <div className="w-px h-5" style={{ background: "oklch(0.88 0.005 220)" }} />

        {/* Status */}
        <div className="flex items-center gap-1.5">
          {["all", ...STATUSES].map((s) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-all"
              style={{
                background: filterStatus === s ? "oklch(0.22 0.04 240)" : "oklch(1 0 0)",
                color:      filterStatus === s ? "oklch(0.97 0.004 220)" : "oklch(0.48 0.015 230)",
                border: "1px solid",
                borderColor: filterStatus === s ? "transparent" : "oklch(0.91 0.006 220)",
              }}
            >
              {s === "all" ? "All Status" : s.replace("-", " ")}
            </button>
          ))}
        </div>

        <span className="ml-auto text-xs" style={{ color: "oklch(0.60 0.012 230)" }}>
          {filtered.length} of {equipment.length} items
        </span>
      </div>

      {/* Table */}
      <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
        {filtered.length === 0 ? (
          <div className="px-5 py-16 text-center space-y-1">
            <p className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>
              {equipment.length === 0 ? "No equipment registered yet." : "No items match your filters."}
            </p>
            {equipment.length === 0 && (
              <p className="text-xs" style={{ color: "oklch(0.65 0.010 230)" }}>
                Add equipment manually or scan tags via Tag Reader.
              </p>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid oklch(0.93 0.005 220)" }}>
                {["Tag UUID", "Instrument", "Category", "Qty", "Available", "Location", "Status", "Updated", ""].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, i) => {
                const s = statusStyle(item.status)
                const isEditing = editingId === item.id
                const showHistory = historyId === item.id
                const isLast = i === filtered.length - 1

                return (
                  <>
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: !isEditing && !showHistory && !isLast ? "1px solid oklch(0.96 0.003 220)" : undefined,
                        background: isEditing ? "oklch(0.975 0.006 240)" : showHistory ? "oklch(0.985 0.003 220)" : undefined,
                      }}
                      onMouseEnter={(e) => { if (!isEditing && !showHistory) e.currentTarget.style.background = "oklch(0.985 0.003 220)" }}
                      onMouseLeave={(e) => { if (!isEditing && !showHistory) e.currentTarget.style.background = "transparent" }}
                    >
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs" style={{ color: "oklch(0.48 0.015 230)" }}>{item.tag_uuid}</span>
                      </td>
                      <td className="px-5 py-3.5 font-medium" style={{ color: "oklch(0.20 0.025 240)" }}>{item.name}</td>
                      <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{item.category}</td>
                      <td className="px-5 py-3.5 tabular-nums font-medium text-center" style={{ color: "oklch(0.22 0.04 240)" }}>{item.qty}</td>
                      <td className="px-5 py-3.5 tabular-nums font-medium text-center" style={{ color: "oklch(0.35 0.12 168)" }}>{item.available}</td>
                      <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{item.location}</td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: s.bg, color: s.text }}>
                          {s.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs" style={{ color: "oklch(0.62 0.010 230)" }}>
                          {item.updated_at?.split(" ")[0] ?? "—"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setHistoryId(showHistory ? null : item.id)
                              setEditingId(null)
                            }}
                            className="rounded px-2.5 py-1 text-xs font-medium transition-all"
                            style={{
                              background: showHistory ? "oklch(0.22 0.04 240)" : "oklch(0.95 0.004 220)",
                              color:      showHistory ? "oklch(0.97 0.004 220)" : "oklch(0.48 0.015 230)",
                            }}
                          >
                            History
                          </button>
                          <button
                            onClick={() => {
                              setEditingId(isEditing ? null : item.id)
                              setHistoryId(null)
                            }}
                            className="rounded px-2.5 py-1 text-xs font-medium transition-all"
                            style={{
                              background: isEditing ? "oklch(0.22 0.04 240)" : "oklch(0.95 0.004 220)",
                              color:      isEditing ? "oklch(0.97 0.004 220)" : "oklch(0.48 0.015 230)",
                            }}
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            disabled={deleting === item.id}
                            className="rounded px-2.5 py-1 text-xs font-medium"
                            style={{ background: "oklch(0.95 0.02 25)", color: "oklch(0.45 0.14 25)" }}
                          >
                            {deleting === item.id ? "…" : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isEditing && (
                      <EditRow
                        key={`edit-${item.id}`}
                        item={item}
                        onSaved={() => { setEditingId(null); load() }}
                        onCancel={() => setEditingId(null)}
                      />
                    )}

                    {showHistory && (
                      <ScanHistory
                        key={`hist-${item.id}`}
                        item={item}
                        onClose={() => setHistoryId(null)}
                      />
                    )}
                  </>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
