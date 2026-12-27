import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import StaffLogin from './pages/StaffLogin'
import { getSessionToken, getSessionUser } from './services/auth'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const LiveMap = lazy(() => import('./pages/LiveMap'))

function Protected({ children }) {
  const user = getSessionUser()
  return user && (user.cookieSession || getSessionToken()) ? children : <Navigate to="/login" />
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <p role="status" className="p-6">
            Loading…
          </p>
        }
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/map" element={<LiveMap />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/staff" element={<StaffLogin />} />
          <Route
            path="/dashboard"
            element={
              <Protected>
                <Dashboard />
              </Protected>
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
