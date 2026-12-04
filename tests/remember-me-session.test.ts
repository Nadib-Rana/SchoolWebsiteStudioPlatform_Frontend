import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { ApiSession, readStoredAuthToken } from '../src/lib/api/api-session.ts'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
  }
}

describe('ApiSession Remember Me token storage', () => {
  const originalWindow = (globalThis as any).window
  const originalLocal = (globalThis as any).localStorage
  const originalSession = (globalThis as any).sessionStorage

  let local: Storage
  let session: Storage

  beforeEach(() => {
    local = createMemoryStorage()
    session = createMemoryStorage()
    ;(globalThis as any).localStorage = local
    ;(globalThis as any).sessionStorage = session
    ;(globalThis as any).window = { localStorage: local, sessionStorage: session }
  })

  afterEach(() => {
    ;(globalThis as any).window = originalWindow
    ;(globalThis as any).localStorage = originalLocal
    ;(globalThis as any).sessionStorage = originalSession
  })

  it('stores tokens in localStorage when rememberMe is true', () => {
    const apiSession = new ApiSession()
    apiSession.setRememberMe(true)
    apiSession.setAuthToken('access-persist')
    apiSession.setRefreshToken('refresh-persist')

    assert.equal(local.getItem('studio_token'), 'access-persist')
    assert.equal(local.getItem('studio_refresh_token'), 'refresh-persist')
    assert.equal(session.getItem('studio_token'), null)
    assert.equal(apiSession.getAuthToken(), 'access-persist')
    assert.equal(readStoredAuthToken(), 'access-persist')
  })

  it('stores tokens in sessionStorage and removes localStorage copies when rememberMe is false', () => {
    const apiSession = new ApiSession()
    local.setItem('studio_token', 'stale-local')
    local.setItem('studio_refresh_token', 'stale-refresh')

    apiSession.setRememberMe(false)
    apiSession.setAuthToken('access-ephemeral')
    apiSession.setRefreshToken('refresh-ephemeral')

    assert.equal(session.getItem('studio_token'), 'access-ephemeral')
    assert.equal(session.getItem('studio_refresh_token'), 'refresh-ephemeral')
    assert.equal(local.getItem('studio_token'), null)
    assert.equal(local.getItem('studio_refresh_token'), null)
    assert.equal(apiSession.getAuthToken(), 'access-ephemeral')
    assert.equal(apiSession.getRefreshToken(), 'refresh-ephemeral')
  })

  it('clearAuthToken clears tokens from both localStorage and sessionStorage', () => {
    const apiSession = new ApiSession()
    local.setItem('studio_token', 'a')
    session.setItem('studio_token', 'b')
    local.setItem('studio_refresh_token', 'c')
    session.setItem('studio_refresh_token', 'd')

    apiSession.clearAuthToken()

    assert.equal(local.getItem('studio_token'), null)
    assert.equal(session.getItem('studio_token'), null)
    assert.equal(local.getItem('studio_refresh_token'), null)
    assert.equal(session.getItem('studio_refresh_token'), null)
  })
})

