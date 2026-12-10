import { locationPermissionLabel } from './position'

describe('location permission label', () => {
  it('distinguishes undetermined, denied, blocked and granted', () => {
    expect(locationPermissionLabel(null)).toBe('Checking…')
    expect(locationPermissionLabel({ status: 'undetermined', canAskAgain: true })).toBe(
      'Not requested',
    )
    expect(locationPermissionLabel({ status: 'denied', canAskAgain: true })).toBe('Denied')
    expect(locationPermissionLabel({ status: 'denied', canAskAgain: false })).toBe(
      'Off for this app',
    )
    expect(locationPermissionLabel({ status: 'granted', canAskAgain: false })).toBe('Allowed')
  })
})
