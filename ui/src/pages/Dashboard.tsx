import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "@/lib/auth"
import { Separator } from "@/components/ui/separator"
import { api, type Equipment, type ScanEvent, type Stats } from "@/lib/api"
import DevicesPage from "./DevicesPage"
import ScannerPage from "./ScannerPage"
import TagReaderPage from "./TagReaderPage"
import OperationsPage from "./OperationsPage"
import InventoryPage from "./InventoryPage"

// ─── Helpers ───────────────────────────────────────────────────────────────────

function statusStyle(status: string) {
  switch (status) {
    case "available":   return { bg: "oklch(0.92 0.06 168)", text: "oklch(0.30 0.10 168)", label: "Available"   }
    case "in-use":      return { bg: "oklch(0.92 0.04 240)", text: "oklch(0.28 0.08 240)", label: "In Use"      }
    case "low-stock":   return { bg: "oklch(0.94 0.06 55)",  text: "oklch(0.40 0.12 55)",  label: "Low Stock"   }
    case "maintenance": return { bg: "oklch(0.93 0.02 30)",  text: "oklch(0.42 0.10 30)",  label: "Maintenance" }
    default:            return { bg: "oklch(0.92 0 0)",      text: "oklch(0.40 0 0)",       label: status        }
  }
}

function actionColor(action: string) {
  if (action === "returned")    return "oklch(0.30 0.10 168)"
  if (action === "checked-out") return "oklch(0.28 0.08 240)"
  return "oklch(0.42 0.10 30)"
}

function fmtAction(action: string) {
  return action.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function fmtTime(iso: string) {
  return iso.split(" ")[1]?.slice(0, 8) ?? iso
}

// ─── Nav ───────────────────────────────────────────────────────────────────────

type NavId = "dashboard" | "inventory" | "operations" | "scan-log" | "scanners" | "tag-reader" | "reports"

const navItems: { id: NavId; label: string; icon: React.ReactNode }[] = [
  {
    id: "dashboard", label: "Dashboard",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <rect x="1" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.9" />
        <rect x="9" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.4" />
        <rect x="1" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.4" />
        <rect x="9" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.4" />
      </svg>
    ),
  },
  {
    id: "inventory", label: "Inventory",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <rect x="2" y="2"   width="12" height="3" rx="1" fill="currentColor" opacity="0.9"/>
        <rect x="2" y="6.5" width="12" height="3" rx="1" fill="currentColor" opacity="0.6"/>
        <rect x="2" y="11"  width="12" height="3" rx="1" fill="currentColor" opacity="0.3"/>
      </svg>
    ),
  },
  {
    id: "operations", label: "Operations",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <rect x="1" y="1" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M4 5h8M4 8h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
        <circle cx="11" cy="11" r="2.5" stroke="currentColor" strokeWidth="1.2"/>
        <path d="M10.3 11l.5.5.9-.9" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
  },
  {
    id: "scan-log", label: "Scan Log",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <path d="M1 5V3a2 2 0 012-2h2M11 1h2a2 2 0 012 2v2M15 11v2a2 2 0 01-2 2h-2M5 15H3a2 2 0 01-2-2v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        <rect x="5" y="7" width="6" height="2" rx="1" fill="currentColor"/>
      </svg>
    ),
  },
  {
    id: "scanners", label: "Scanners",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <rect x="1" y="3" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M5 7h6M5 10h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
        <circle cx="12" cy="6" r="1.2" fill="currentColor"/>
      </svg>
    ),
  },
  {
    id: "tag-reader", label: "Tag Reader",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M2 8a6 6 0 016-6M8 14a6 6 0 006-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="8" cy="8" r="1" fill="currentColor"/>
      </svg>
    ),
  },
  {
    id: "reports", label: "Reports",
    icon: (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <rect x="2" y="1" width="12" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5 5h6M5 8h6M5 11h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
      </svg>
    ),
  },
]

const pageTitles: Record<NavId, { title: string; sub: string }> = {
  dashboard: { title: "Dashboard",  sub: "Inventory overview and recent activity"            },
  inventory: { title: "Inventory",  sub: "All registered surgical equipment and tag status"  },
  operations:   { title: "Operations", sub: "Manage surgical procedures and track instrument usage"          },
  "scan-log":   { title: "Scan Log",  sub: "Tag read history from all YRM1004 readers"                     },
  scanners:     { title: "Scanners",  sub: "Manage and monitor connected YRM1004 readers"                   },
  "tag-reader": { title: "Tag Reader", sub: "Live tag dump — scan a tag to see its UUID and register it"   },
  reports:   { title: "Reports",    sub: "Audit logs, usage history, and exports"            },
}

// ─── Placeholder ───────────────────────────────────────────────────────────────

function PlaceholderPage({ name }: { name: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="rounded-xl px-10 py-12 text-center" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
        <p className="text-sm font-semibold" style={{ color: "oklch(0.22 0.04 240)" }}>{name}</p>
        <p className="text-xs mt-1" style={{ color: "oklch(0.55 0.015 230)" }}>Coming soon</p>
      </div>
    </div>
  )
}

// ─── Dashboard content ─────────────────────────────────────────────────────────

function DashboardContent() {
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [scans, setScans]         = useState<ScanEvent[]>([])
  const [stats, setStats]         = useState<Stats | null>(null)
  const [filter, setFilter]       = useState("all")
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    Promise.all([api.equipment.list(), api.scans.list(10), api.stats.get()])
      .then(([eq, sc, st]) => { setEquipment(eq); setScans(sc); setStats(st) })
      .finally(() => setLoading(false))
  }, [])

  // WebSocket for live scan updates
  useEffect(() => {
    const ws = new WebSocket("ws://localhost:8000/ws/scanner")
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      if (msg.type === "scan") {
        setScans((prev) => [msg.data, ...prev].slice(0, 10))
        // Refresh stats
        api.stats.get().then(setStats)
      }
    }
    return () => ws.close()
  }, [])

  const filtered = filter === "all" ? equipment : equipment.filter((e) => e.status === filter)

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm" style={{ color: "oklch(0.55 0.015 230)" }}>Loading…</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stat cards */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Total Equipment", value: stats?.total_qty     ?? 0, sub: "across all ORs",   accent: "oklch(0.22 0.04 240)" },
          { label: "Available",       value: stats?.total_available ?? 0, sub: "ready to deploy", accent: "oklch(0.38 0.12 168)" },
          { label: "In Use",          value: stats?.in_use         ?? 0, sub: "active right now", accent: "oklch(0.38 0.10 240)" },
          { label: "Low Stock",       value: stats?.low_stock      ?? 0, sub: "need restocking",  accent: "oklch(0.50 0.14 55)"  },
        ].map((card) => (
          <div key={card.label} className="rounded-xl p-5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
            <p className="text-xs font-medium uppercase tracking-wide mb-3" style={{ color: "oklch(0.52 0.015 230)" }}>{card.label}</p>
            <p className="text-3xl font-semibold tabular-nums" style={{ color: card.accent }}>{card.value}</p>
            <p className="text-xs mt-1" style={{ color: "oklch(0.65 0.012 230)" }}>{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Table + scan feed */}
      <div className="grid grid-cols-[1fr_340px] gap-5">
        {/* Equipment table */}
        <div className="rounded-xl overflow-hidden" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
            <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>Equipment Inventory</h2>
            <div className="flex items-center gap-1.5">
              {["all", "available", "in-use", "low-stock", "maintenance"].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className="rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-all"
                  style={{
                    background: filter === f ? "oklch(0.22 0.04 240)" : "oklch(0.95 0.004 220)",
                    color:      filter === f ? "oklch(0.97 0.004 220)" : "oklch(0.45 0.015 230)",
                  }}
                >
                  {f === "all" ? "All" : f.replace("-", " ")}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid oklch(0.95 0.004 220)" }}>
                {["Tag UUID", "Equipment", "Category", "Qty / Avail", "Location", "Status"].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide" style={{ color: "oklch(0.55 0.015 230)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, i) => {
                const s = statusStyle(item.status)
                return (
                  <tr
                    key={item.id}
                    style={{ borderBottom: i < filtered.length - 1 ? "1px solid oklch(0.96 0.003 220)" : undefined }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "oklch(0.985 0.003 220)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <td className="px-5 py-3.5"><span className="font-mono text-xs" style={{ color: "oklch(0.50 0.015 230)" }}>{item.tag_uuid}</span></td>
                    <td className="px-5 py-3.5 font-medium" style={{ color: "oklch(0.20 0.025 240)" }}>{item.name}</td>
                    <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{item.category}</td>
                    <td className="px-5 py-3.5">
                      <span className="font-semibold tabular-nums" style={{ color: "oklch(0.22 0.04 240)" }}>{item.available}</span>
                      <span style={{ color: "oklch(0.65 0.012 230)" }}>/{item.qty}</span>
                    </td>
                    <td className="px-5 py-3.5 text-xs" style={{ color: "oklch(0.52 0.015 230)" }}>{item.location}</td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: s.bg, color: s.text }}>{s.label}</span>
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-xs" style={{ color: "oklch(0.60 0.012 230)" }}>No items match this filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Recent scans */}
        <div className="rounded-xl flex flex-col" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "oklch(0.93 0.005 220)" }}>
            <h2 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>Recent Scans</h2>
            <span className="font-mono text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>Live</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: "oklch(0.95 0.004 220)" }}>
            {scans.length === 0 && (
              <div className="px-5 py-8 text-center text-xs" style={{ color: "oklch(0.60 0.012 230)" }}>No scans yet.</div>
            )}
            {scans.map((scan) => (
              <div key={scan.id} className="px-5 py-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{fmtTime(scan.scanned_at)}</span>
                  <span className="text-xs font-medium" style={{ color: actionColor(scan.action) }}>{fmtAction(scan.action)}</span>
                </div>
                <p className="text-sm font-medium" style={{ color: "oklch(0.22 0.025 240)" }}>
                  {scan.equipment_name ?? <span className="font-mono text-xs">{scan.tag_uuid}</span>}
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: "oklch(0.60 0.012 230)" }}>{scan.operator || "—"}</span>
                  <span className="font-mono text-xs" style={{ color: "oklch(0.68 0.01 230)" }}>{scan.device_id}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category overview */}
      {equipment.length > 0 && (
        <div className="rounded-xl p-5" style={{ background: "oklch(1 0 0)", border: "1px solid oklch(0.91 0.006 220)" }}>
          <h2 className="text-sm font-semibold mb-4" style={{ color: "oklch(0.18 0.025 240)" }}>Category Overview</h2>
          <div className="flex flex-wrap gap-3">
            {Object.entries(
              equipment.reduce((acc, e) => { acc[e.category] = (acc[e.category] || 0) + e.qty; return acc }, {} as Record<string, number>)
            ).map(([cat, count]) => (
              <div key={cat} className="rounded-lg p-4 min-w-[120px]" style={{ background: "oklch(0.975 0.004 220)" }}>
                <p className="text-xs font-medium mb-1" style={{ color: "oklch(0.52 0.015 230)" }}>{cat}</p>
                <p className="text-xl font-semibold tabular-nums" style={{ color: "oklch(0.22 0.04 240)" }}>{count}</p>
                <p className="text-xs mt-0.5" style={{ color: "oklch(0.65 0.012 230)" }}>total units</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Shell ─────────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [activeNav, setActiveNav] = useState<NavId>("dashboard")

  const handleLogout = () => { logout(); navigate("/") }
  const { title, sub } = pageTitles[activeNav]

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "oklch(0.97 0.004 220)" }}>

      {/* Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-r" style={{ background: "oklch(0.17 0.03 240)", borderColor: "oklch(0.25 0.03 240)" }}>
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-7 w-7 items-center justify-center rounded" style={{ background: "oklch(0.68 0.15 168)" }}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="7" width="14" height="2" rx="1" fill="white" />
              <rect x="7" y="1" width="2" height="14" rx="1" fill="white" />
            </svg>
          </div>
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: "oklch(0.85 0.02 220)" }}>SurgiTrack</span>
        </div>

        <Separator style={{ background: "oklch(0.25 0.03 240)" }} />

        <nav className="flex-1 space-y-0.5 px-3 py-4">
          {navItems.map((item) => {
            const active = activeNav === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-all"
                style={{
                  background: active ? "oklch(0.26 0.04 240)" : "transparent",
                  color:      active ? "oklch(0.96 0.004 220)" : "oklch(0.55 0.018 230)",
                }}
              >
                <span style={{ color: active ? "oklch(0.68 0.15 168)" : "oklch(0.45 0.018 230)" }}>{item.icon}</span>
                {item.label}
              </button>
            )
          })}
        </nav>

        <Separator style={{ background: "oklch(0.25 0.03 240)" }} />

        <div className="flex items-center gap-3 px-5 py-4">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold" style={{ background: "oklch(0.32 0.06 240)", color: "oklch(0.80 0.02 230)" }}>
            {user?.name.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium" style={{ color: "oklch(0.82 0.02 230)" }}>{user?.name}</p>
            <p className="truncate text-xs" style={{ color: "oklch(0.48 0.018 230)" }}>{user?.role}</p>
          </div>
          <button onClick={handleLogout} className="shrink-0 transition-opacity hover:opacity-70" title="Sign out">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ color: "oklch(0.48 0.018 230)" }}>
              <path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h3M10 11l3-3-3-3M13 8H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b px-8" style={{ background: "oklch(1 0 0)", borderColor: "oklch(0.91 0.006 220)" }}>
          <div>
            <h1 className="text-sm font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>{title}</h1>
            <p className="text-xs" style={{ color: "oklch(0.55 0.015 230)" }}>{sub}</p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium" style={{ background: "oklch(0.94 0.06 168)", color: "oklch(0.30 0.10 168)" }}>
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-75" style={{ background: "oklch(0.60 0.14 168)" }} />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: "oklch(0.55 0.14 168)" }} />
            </span>
            Live
          </span>
        </header>

        <div className="flex-1 overflow-y-auto px-8 py-7">
          {activeNav === "dashboard" && <DashboardContent />}
          {activeNav === "inventory"  && <InventoryPage />}
          {activeNav === "operations"  && <OperationsPage />}
          {activeNav === "scan-log"    && <ScannerPage />}
          {activeNav === "scanners"    && <DevicesPage />}
          {activeNav === "tag-reader"  && <TagReaderPage />}
          {activeNav === "reports"   && <PlaceholderPage name="Reports" />}
        </div>
      </main>
    </div>
  )
}
