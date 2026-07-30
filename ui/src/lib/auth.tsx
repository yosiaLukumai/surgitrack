import { createContext, useContext, useState, type ReactNode } from "react"

const STATIC_EMAIL = "admin@surgitrack.com"
const STATIC_PASSWORD = "Admin@1234"

type AuthContextType = {
  isAuthenticated: boolean
  login: (email: string, password: string) => boolean
  logout: () => void
  user: { email: string; name: string; role: string } | null
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [user, setUser] = useState<AuthContextType["user"]>(null)

  const login = (email: string, password: string) => {
    if (email === STATIC_EMAIL && password === STATIC_PASSWORD) {
      setIsAuthenticated(true)
      setUser({ email, name: "Admin User", role: "Inventory Manager" })
      return true
    }
    return false
  }

  const logout = () => {
    setIsAuthenticated(false)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated, login, logout, user }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider")
  return ctx
}
