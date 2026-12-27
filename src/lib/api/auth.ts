import { apiRequest } from './client'

export type ApiSession = {
  sessionToken: string
  userId: string
  expiresAt: string
  role: 'player' | 'admin' | 'superadmin'
}

type SessionDetails = {
  userId: string
  expiresAt: string
  role: 'player' | 'admin' | 'superadmin'
}

type Credentials = {
  email: string
  password: string
}

export function registerAccount(credentials: Credentials): Promise<ApiSession> {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function signIn(credentials: Credentials): Promise<ApiSession> {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function getCurrentSession(sessionToken: string): Promise<SessionDetails> {
  return apiRequest('/auth/session', { sessionToken })
}

export function signOut(sessionToken: string): Promise<{ ok: true }> {
  return apiRequest('/auth/logout', {
    method: 'POST',
    sessionToken,
  })
}
