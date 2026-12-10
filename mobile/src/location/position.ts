export interface Position {
  latitude: number
  longitude: number
  /** Horizontal accuracy in metres. */
  accuracy: number | null
}

export interface PositionPermission {
  status: 'undetermined' | 'denied' | 'granted'
  canAskAgain: boolean
}

export function locationPermissionLabel(permission: PositionPermission | null): string {
  if (permission === null) return 'Checking…'
  if (permission.status === 'granted') return 'Allowed'
  if (permission.status === 'undetermined') return 'Not requested'
  return permission.canAskAgain ? 'Denied' : 'Off for this app'
}
