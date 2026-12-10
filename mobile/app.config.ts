// The app config is app.json (packages/brand writes its colours there); this only layers the
// development variant over it. A development build (`APP_VARIANT=development`: the `android`/`ios`
// scripts and the `development` EAS profile) gets its own id, name and scheme, so it installs next
// to a preview or store build on the same phone. Preview and production keep app.json's identity.
import type { ConfigContext, ExpoConfig } from 'expo/config'

const DEV = process.env.APP_VARIANT === 'development'

export default ({ config }: ConfigContext): ExpoConfig => {
  const app = config as ExpoConfig
  if (!DEV) return app
  return {
    ...app,
    name: `${app.name} (Dev)`,
    scheme: 'renewvan-dev',
    ios: { ...app.ios, bundleIdentifier: `${app.ios?.bundleIdentifier}.dev` },
    android: { ...app.android, package: `${app.android?.package}.dev` },
  }
}
