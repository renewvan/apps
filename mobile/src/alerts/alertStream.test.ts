import { ntfyUrlOf } from './alertStream'

// jest hoists these above the import. Only the pure address helper is under test; the providers need native storage.
jest.mock('@/preferences/PreferencesProvider', () => ({}))
jest.mock('@/session/SessionProvider', () => ({}))

describe('ntfyUrlOf', () => {
  it("is plain http on ntfy's port, on the host the owner signed in to", () => {
    expect(ntfyUrlOf('https://renewvan.tail1234.ts.net')).toBe(
      'http://renewvan.tail1234.ts.net:2586',
    )
    expect(ntfyUrlOf('https://192.168.10.111:8443')).toBe('http://192.168.10.111:2586')
  })
})
