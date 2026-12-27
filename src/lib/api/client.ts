import { TENANT_ID } from '../api-key'
import { API_BASE_URL } from '../api-url'

type ApiSuccess<T> = {
  data: T
  meta?: Record<string, unknown>
}
type ApiFailure = {
  error: {
    code: string
    message: string
    requestId?: string
  }
}

function isApiFailure(payload: unknown): payload is ApiFailure {
  if (typeof payload !== 'object' || payload === null || !('error' in payload)) {
    return false
  }
  const error = payload.error
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string' &&
    (!('requestId' in error) || typeof error.requestId === 'string')
  )
}

export type ApiRequestOptions = Omit<RequestInit, 'credentials' | 'headers'> & {
  sessionToken?: string
  headers?: HeadersInit
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new TypeError('API path must be a root-relative path.')
  }

  const origin = new URL(API_BASE_URL)
  if (origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password) {
    throw new Error('API_BASE_URL must be an origin without credentials, path, or query.')
  }

  const tenantPath = `/${encodeURIComponent(TENANT_ID)}/v1`
  const url = new URL(`${tenantPath}${path}`, import.meta.env.DEV ? window.location.origin : origin)
  if (!url.pathname.startsWith(`${tenantPath}/`)) {
    throw new TypeError('API path must stay within the configured tenant namespace.')
  }
  const { sessionToken, headers: suppliedHeaders, ...requestOptions } = options
  const headers = new Headers(suppliedHeaders)
  headers.set('Accept', 'application/json')
  if (requestOptions.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`)
  }

  const response = await fetch(url, {
    ...requestOptions,
    headers,
    credentials: 'omit',
  })

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error(`API returned a non-JSON response (HTTP ${response.status}).`)
  }

  if (!response.ok) {
    const failure = isApiFailure(payload) ? payload.error : undefined
    throw new ApiError(
      response.status,
      failure?.code ?? 'HTTP_ERROR',
      failure?.message ?? `API request failed (HTTP ${response.status}).`,
      failure?.requestId,
    )
  }

  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('data' in payload)
  ) {
    throw new Error('API returned a response that does not match the success contract.')
  }

  return (payload as ApiSuccess<T>).data
}
