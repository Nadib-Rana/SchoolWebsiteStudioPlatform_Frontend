/* eslint-disable @typescript-eslint/no-explicit-any */
export function getApiBaseUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL
  if (envUrl && !envUrl.includes('localhost:4000') && !envUrl.includes('localhost:3000')) {
    return envUrl.replace(/\/+$/, '')
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    if (host.includes('ashyshop.com')) {
      return 'https://profilebackendapi.ashyshop.com/api/v1'
    }
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return '/api/v1'
    }
  }
  return (envUrl || 'https://profilebackendapi.ashyshop.com/api/v1').replace(/\/+$/, '')
}

export const API_BASE_URL = getApiBaseUrl()

export interface ApiResponse<T = any> {
  success: boolean
  statusCode: number
  message?: string
  data: T
  meta?: {
    total: number
    page: number
    limit: number
    totalPages: number
  }
}

const AUTH_TOKEN_KEY = 'studio_token'
const REFRESH_TOKEN_KEY = 'studio_refresh_token'
const REMEMBER_ME_KEY = 'studio_remember_me'

export function readStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  return (
    window.sessionStorage.getItem(AUTH_TOKEN_KEY) ||
    window.localStorage.getItem(AUTH_TOKEN_KEY)
  )
}

export class ApiSession {
  /** Whether tokens should persist after the browser is closed (default: true). */
  public getRememberMe(): boolean {
    if (typeof window === 'undefined') return true
    return localStorage.getItem(REMEMBER_ME_KEY) !== '0'
  }

  public setRememberMe(remember: boolean) {
    if (typeof window === 'undefined') return
    localStorage.setItem(REMEMBER_ME_KEY, remember ? '1' : '0')
  }

  private tokenStore(): Storage {
    return this.getRememberMe() ? localStorage : sessionStorage
  }

  private otherTokenStore(): Storage {
    return this.getRememberMe() ? sessionStorage : localStorage
  }

  private writeToken(key: string, token: string) {
    if (typeof window === 'undefined') return
    this.tokenStore().setItem(key, token)
    this.otherTokenStore().removeItem(key)
  }

  public getAuthToken(): string | null {
    return readStoredAuthToken()
  }

  public setAuthToken(token: string) {
    this.writeToken(AUTH_TOKEN_KEY, token)
  }

  public getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null
    return (
      sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
      localStorage.getItem(REFRESH_TOKEN_KEY)
    )
  }

  public setRefreshToken(token: string) {
    this.writeToken(REFRESH_TOKEN_KEY, token)
  }

  public clearAuthToken() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(AUTH_TOKEN_KEY)
      localStorage.removeItem(REFRESH_TOKEN_KEY)
      sessionStorage.removeItem(AUTH_TOKEN_KEY)
      sessionStorage.removeItem(REFRESH_TOKEN_KEY)
      localStorage.removeItem('studio_school_id')
      localStorage.removeItem('studio_school_slug')
    }
  }

  public getActiveSchoolId(): string {
    if (typeof window === 'undefined') return 'northfield-high'
    return localStorage.getItem('studio_school_id') || 'northfield-high'
  }

  public setActiveSchoolId(schoolId: string) {
    if (typeof window !== 'undefined') {
      localStorage.setItem('studio_school_id', schoolId)
    }
  }

  public getActiveSchoolSlug(): string {
    if (typeof window === 'undefined') return 'northfield-high'
    return localStorage.getItem('studio_school_slug') || 'northfield-high'
  }

  public setActiveSchoolSlug(slug: string) {
    if (typeof window !== 'undefined') {
      localStorage.setItem('studio_school_slug', slug)
    }
  }

  private async tryRefreshToken(): Promise<string | null> {
    const refreshToken = this.getRefreshToken()
    if (!refreshToken) return null
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (!res.ok) return null
      const json = await res.json()
      const newAccess = json?.data?.accessToken || json?.accessToken
      const newRefresh = json?.data?.refreshToken || json?.refreshToken
      if (newAccess) {
        this.setAuthToken(newAccess)
        if (newRefresh) this.setRefreshToken(newRefresh)
        return newAccess
      }
      return null
    } catch {
      return null
    }
  }

  public async request<T>(
    endpoint: string,
    options: RequestInit = {},
    isRetry = false,
  ): Promise<ApiResponse<T>> {
    const token = this.getAuthToken()
    const schoolId = this.getActiveSchoolId()

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    }

    if (token) headers['Authorization'] = `Bearer ${token}`
    if (schoolId) headers['x-school-id'] = schoolId

    const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`

    try {
      const response = await fetch(url, { ...options, headers })
      const rawText = await response.text()
      let data: any
      try {
        data = JSON.parse(rawText)
      } catch {
        data = {
          success: response.ok,
          statusCode: response.status,
          message: rawText || `HTTP ${response.status}`,
        }
      }

      if (response.status === 401 && !isRetry && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
        const refreshedToken = await this.tryRefreshToken()
        if (refreshedToken) {
          return this.request<T>(endpoint, options, true)
        }
        this.clearAuthToken()
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('studio:session_expired'))
        }
      }

      if (!response.ok) {
        let detailedErrors = ''
        if (Array.isArray(data?.errors) && data.errors.length > 0) {
          const parts = data.errors
            .map((e: any) => {
              const fieldLabel = e?.field ? `${e.field}: ` : ''
              if (Array.isArray(e?.errors) && e.errors.length > 0) {
                return `${fieldLabel}${e.errors.join(', ')}`
              }
              if (typeof e?.message === 'string') {
                return `${fieldLabel}${e.message}`
              }
              return ''
            })
            .filter(Boolean)
          if (parts.length > 0) {
            detailedErrors = parts.join(' | ')
          }
        } else if (Array.isArray(data?.message)) {
          detailedErrors = data.message.join(' | ')
        }

        const baseMsg = Array.isArray(data)
          ? data[0]?.message || `API error: ${response.status}`
          : typeof data?.message === 'string'
            ? data.message
            : `API error: ${response.status}`

        const finalMsg =
          detailedErrors && baseMsg === 'Request validation failed'
            ? `${baseMsg} (${detailedErrors})`
            : detailedErrors || baseMsg

        const apiErr: any = new Error(finalMsg)
        apiErr.status = response.status
        apiErr.validationErrors = Array.isArray(data?.errors) ? data.errors : undefined
        throw apiErr
      }

      return data
    } catch (err: any) {
      console.warn(`[ApiClient] Request to ${endpoint} failed:`, err.message)
      throw err
    }
  }
}
