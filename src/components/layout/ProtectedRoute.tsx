import React from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import {
  PermissionDeniedState,
  SessionBootstrapSplash,
  SessionRecoveryPanel,
} from '../ui/StateBlocks'

interface ProtectedRouteProps {
  allowedRole?: RoleCode
}

/**
 * Route guard cho các trang nội bộ (/pm/*, /sup/*):
 * 1. Chặn chưa login -> /login
 * 2. user.must_change_password -> /force-change-password
 * 3. role PM vào /sup/* (và ngược lại) -> hiển thị 403 PermissionDeniedState an toàn & nút về dashboard đúng vai
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRole }) => {
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const status = useAuthStore((s) => s.status)
  const authError = useAuthStore((s) => s.authError)
  const checkSession = useAuthStore((s) => s.checkSession)
  const location = useLocation()
  const navigate = useNavigate()

  if (status === 'checking' || status === 'authenticating' || status === 'logging-out') {
    return <SessionBootstrapSplash />
  }
  if (status === 'error') {
    return (
      <SessionRecoveryPanel
        message={authError || undefined}
        onRetry={() => {
          void checkSession()
        }}
        onRelogin={() => {
          useAuthStore.getState().expireSession(null)
          navigate('/login', { replace: true })
        }}
      />
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }

  if (user.must_change_password) {
    return <Navigate to="/force-change-password" replace />
  }

  if (allowedRole && user.role !== allowedRole) {
    const targetDashboard =
      user.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard'
    return (
      <PermissionDeniedState
        currentRole={user.role}
        targetPath={location.pathname}
        onReturn={() => navigate(targetDashboard, { replace: true })}
      />
    )
  }

  return <Outlet />
}

/**
 * Guard cho trang Login & Invitation:
 * Nếu đã login:
 * - must_change_password -> /force-change-password
 * - nếu không -> đưa về dashboard đúng vai
 */
export const PublicAuthRoute: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const status = useAuthStore((s) => s.status)
  const authError = useAuthStore((s) => s.authError)
  const checkSession = useAuthStore((s) => s.checkSession)
  const navigate = useNavigate()

  // Render public Login form immediately during initial session check instead of blocking behind splash.
  // If checkSession confirms an active session, PublicAuthRoute redirects immediately below.
  if (status === 'logging-out') {
    return <SessionBootstrapSplash />
  }
  if (status === 'error') {
    return (
      <SessionRecoveryPanel
        message={authError || undefined}
        onRetry={() => {
          void checkSession()
        }}
        onRelogin={() => {
          useAuthStore.getState().expireSession(null)
          navigate('/login', { replace: true })
        }}
      />
    )
  }

  if (isAuthenticated && user) {
    if (user.must_change_password) {
      return <Navigate to="/force-change-password" replace />
    }
    const targetDashboard =
      user.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard'
    return <Navigate to={targetDashboard} replace />
  }

  return <Outlet />
}

/**
 * Guard cho trang Đổi mật khẩu lần đầu (/force-change-password):
 * 1. Chưa login -> /login
 * 2. Đã login nhưng không cần đổi mật khẩu -> đưa về dashboard đúng vai
 */
export const ForcePasswordRoute: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const status = useAuthStore((s) => s.status)
  const authError = useAuthStore((s) => s.authError)
  const checkSession = useAuthStore((s) => s.checkSession)
  const navigate = useNavigate()

  if (status === 'checking' || status === 'authenticating' || status === 'logging-out') {
    return <SessionBootstrapSplash />
  }
  if (status === 'error') {
    return (
      <SessionRecoveryPanel
        message={authError || undefined}
        onRetry={() => {
          void checkSession()
        }}
        onRelogin={() => {
          useAuthStore.getState().expireSession(null)
          navigate('/login', { replace: true })
        }}
      />
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }

  if (!user.must_change_password) {
    const targetDashboard =
      user.role === RoleCode.SUPERVISOR ? '/sup/dashboard' : '/pm/dashboard'
    return <Navigate to={targetDashboard} replace />
  }

  return <Outlet />
}
