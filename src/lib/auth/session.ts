import { TENANT_ID } from '../api-key'

const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

function storageKey(): string | null {
  return `pulse:api-session:${TENANT_ID}`
}
export function readApiSessionToken(): string | null {
  const key = storageKey()
  if (!key) return null

  const token = window.localStorage.getItem(key)
  if (token === null) return null
  if (!SESSION_TOKEN_PATTERN.test(token)) {
    window.localStorage.removeItem(key)
    return null
  }
  return token
}

export function saveApiSessionToken(token: string): void {
  const key = storageKey()
  if (!key) throw new Error('TENANT_ID must be configured to store a session.')
  if (!SESSION_TOKEN_PATTERN.test(token)) {
    throw new TypeError('The BE returned a session token in an invalid format.')
  }
  window.localStorage.setItem(key, token)
}

export function clearApiSessionToken(): void {
  const key = storageKey()
  if (key) window.localStorage.removeItem(key)
}
