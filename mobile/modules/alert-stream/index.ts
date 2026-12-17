import { requireOptionalNativeModule } from 'expo'

/**
 * The Android foreground service that holds the hub's ntfy stream and posts the alerts the hub
 * pushes (hub ADR 0041). Null where there is no such service: iOS, and Jest.
 */
export interface AlertStreamModule {
  /**
   * Starts (or restarts with a new address or token) the service. It persists both, so it comes
   * back after a reboot or an app update. The first start asks once to skip battery optimization.
   */
  start(url: string, token: string, openUrl: string): void
  /** Stops the service and forgets the hub, so nothing is posted until `start` again. */
  stop(): void
  /** Whether Android lets the service run unrestricted in the background. */
  isIgnoringBatteryOptimizations(): boolean
  /** Opens Android's prompt to let the app ignore battery optimization. */
  requestIgnoreBatteryOptimizations(): void
}

export const AlertStream = requireOptionalNativeModule<AlertStreamModule>('AlertStream')
