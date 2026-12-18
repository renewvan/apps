import { router } from 'expo-router'
import { useEffect } from 'react'
import { useSession } from '@/session/SessionProvider'

/**
 * The app opens on Home, or on sign-in when no van is signed in: `index` sits outside the
 * protected groups, so a redirect into a guarded route would be refused and leave a blank screen.
 * The root layout's anchor already puts the tabs under this screen, so it dismisses back to them
 * rather than replacing itself with a second copy (a `<Redirect>` would, leaving Home to go back to).
 */
export default function Index() {
  const { status } = useSession()
  const target = status === 'ready' ? '/home' : '/sign-in'
  useEffect(() => {
    router.dismissTo(target)
  }, [target])
  return null
}
