import api from './api'

const roles = {
  CITIZEN: 'Citizen',
  OPERATOR: 'Operator',
  OFFICER: 'Department Officer',
  ADMIN: 'Administrator',
}

export async function login({ phone, password }) {
  const response = await api.post('/auth/login', { identifier: phone, phone, password })
  const user = response.data.data?.user
  if (user) {
    response.data.user = {
      ...user,
      user_id: user.userId,
      full_name: user.fullName,
      role_name: roles[user.role.roleName],
      cookieSession: true,
    }
  }
  return response
}

export const register = (details) => api.post('/auth/register', { ...details, fullName: details.full_name })

export function saveSession(data, session = 'user') {
  const tokenKey = session === 'staff' ? 'vd_staff_token' : 'vd_token'
  const otherTokenKey = session === 'staff' ? 'vd_token' : 'vd_staff_token'

  localStorage.removeItem(otherTokenKey)
  if (data.token) localStorage.setItem(tokenKey, data.token)
  else localStorage.removeItem(tokenKey)
  localStorage.setItem('vd_user', JSON.stringify(data.user))
}

export async function clearSession() {
  if (getSessionUser()?.cookieSession) await api.post('/auth/logout')
  localStorage.removeItem('vd_token')
  localStorage.removeItem('vd_staff_token')
  localStorage.removeItem('vd_user')
}

export function getSessionToken() {
  return localStorage.getItem('vd_staff_token') || localStorage.getItem('vd_token')
}

export function getSessionUser() {
  try {
    return JSON.parse(localStorage.getItem('vd_user') || 'null')
  } catch {
    return null
  }
}
