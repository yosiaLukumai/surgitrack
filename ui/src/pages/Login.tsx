import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "@/lib/auth"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)
    await new Promise((r) => setTimeout(r, 600))
    const ok = login(email, password)
    setLoading(false)
    if (ok) {
      navigate("/dashboard")
    } else {
      setError("Invalid credentials. Please try again.")
    }
  }

  return (
    <div className="flex h-screen w-full overflow-hidden" style={{ background: "oklch(0.97 0.004 220)" }}>
      {/* Left panel — branding */}
      <div
        className="hidden lg:flex lg:w-[42%] flex-col justify-between p-12 relative overflow-hidden"
        style={{ background: "oklch(0.17 0.03 240)" }}
      >
        {/* Grid texture overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(oklch(1 0 0 / 0.03) 1px, transparent 1px), linear-gradient(90deg, oklch(1 0 0 / 0.03) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Top — wordmark */}
        <div className="relative z-10 flex items-center gap-3">
          <div
            className="flex h-8 w-8 items-center justify-center rounded"
            style={{ background: "oklch(0.68 0.15 168)" }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="7" width="14" height="2" rx="1" fill="white" />
              <rect x="7" y="1" width="2" height="14" rx="1" fill="white" />
            </svg>
          </div>
          <span className="text-sm font-semibold tracking-widest uppercase" style={{ color: "oklch(0.85 0.02 220)" }}>
            SurgiTrack
          </span>
        </div>

        {/* Middle — headline */}
        <div className="relative z-10 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-medium tracking-widest uppercase" style={{ color: "oklch(0.68 0.15 168)" }}>
              Surgical Inventory System
            </p>
            <h1
              className="text-4xl font-semibold leading-tight"
              style={{ color: "oklch(0.96 0.004 220)" }}
            >
              Precision tracking
              <br />
              for every instrument.
            </h1>
          </div>
          <p className="text-sm leading-relaxed max-w-xs" style={{ color: "oklch(0.58 0.02 230)" }}>
            Real-time inventory management powered by YRM1004 RFID scanning. Know exactly where every
            surgical instrument is, at all times.
          </p>

          {/* Feature list */}
          <ul className="space-y-3">
            {[
              "Live tag scanning via YRM1004",
              "Quantity & location tracking",
              "Low-stock alerts & audit logs",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm" style={{ color: "oklch(0.65 0.018 230)" }}>
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ background: "oklch(0.68 0.15 168)" }}
                />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom — scanner status */}
        <div className="relative z-10 flex items-center gap-2.5">
          <span
            className="relative flex h-2 w-2"
          >
            <span
              className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-75"
              style={{ background: "oklch(0.68 0.15 168)" }}
            />
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{ background: "oklch(0.68 0.15 168)" }}
            />
          </span>
          <span className="text-xs" style={{ color: "oklch(0.50 0.018 230)" }}>
            YRM1004 scanner ready
          </span>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-12">
        {/* Mobile logo */}
        <div className="mb-10 flex items-center gap-2.5 lg:hidden">
          <div
            className="flex h-7 w-7 items-center justify-center rounded"
            style={{ background: "oklch(0.35 0.08 240)" }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="7" width="14" height="2" rx="1" fill="white" />
              <rect x="7" y="1" width="2" height="14" rx="1" fill="white" />
            </svg>
          </div>
          <span className="text-sm font-semibold tracking-widest uppercase" style={{ color: "oklch(0.25 0.03 240)" }}>
            SurgiTrack
          </span>
        </div>

        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold" style={{ color: "oklch(0.18 0.025 240)" }}>
              Sign in
            </h2>
            <p className="text-sm" style={{ color: "oklch(0.52 0.018 230)" }}>
              Access your inventory management console.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <Label
                htmlFor="email"
                className="text-xs font-medium tracking-wide uppercase"
                style={{ color: "oklch(0.40 0.02 240)" }}
              >
                Email address
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="admin@surgitrack.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-11 border-0 text-sm rounded-lg"
                style={{
                  background: "oklch(0.93 0.004 220)",
                  color: "oklch(0.18 0.025 240)",
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="password"
                className="text-xs font-medium tracking-wide uppercase"
                style={{ color: "oklch(0.40 0.02 240)" }}
              >
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-11 border-0 text-sm rounded-lg pr-10"
                  style={{
                    background: "oklch(0.93 0.004 220)",
                    color: "oklch(0.18 0.025 240)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-70"
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "oklch(0.50 0.015 230)" }}>
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "oklch(0.50 0.015 230)" }}>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                className="rounded-lg px-4 py-3 text-sm"
                style={{
                  background: "oklch(0.96 0.02 25)",
                  color: "oklch(0.45 0.18 25)",
                  border: "1px solid oklch(0.90 0.04 25)",
                }}
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 text-sm font-medium rounded-lg transition-all"
              style={{
                background: loading ? "oklch(0.30 0.05 240)" : "oklch(0.22 0.04 240)",
                color: "oklch(0.97 0.004 220)",
              }}
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Verifying…
                </span>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>

          <p className="text-center text-xs" style={{ color: "oklch(0.65 0.012 230)" }}>
            Protected system — authorized personnel only
          </p>
        </div>
      </div>
    </div>
  )
}
