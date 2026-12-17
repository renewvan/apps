import { useState } from 'react'
import { Button } from '@heroui/react'
import { Video, X } from 'lucide-react'
import { cameraStillPath, type LiveCamera } from '@renewvan/core/camera'
import { useIsMobile } from '@/hooks/use-media-query'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useNow } from '@/hooks/useNow'
import { MAP_GLASS } from '@/components/map/mapGlass'
import { CameraStream } from './CameraStream'

// The Map's zoom buttons: the same glass, size and corner, so overlay controls look alike.
const OVERLAY_BUTTON = `size-11! min-h-11! min-w-11! ${MAP_GLASS}`

/** How often a phone's still list fetches a fresh frame. */
const STILL_REFRESH_MS = 5_000

/** What covers a camera that cannot show a picture; null when it may. */
function unavailableText(camera: LiveCamera): string | null {
  if (camera.reachable === null) return 'Driver offline'
  return camera.reachable ? null : 'Not reachable'
}

/** The camera's name, and what is wrong with it, over the bottom of its picture. */
function Caption({ camera }: { camera: LiveCamera }) {
  const problem = unavailableText(camera)
  return (
    <>
      {problem && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-base font-semibold text-white">
          {problem}
        </span>
      )}
      <span className="absolute bottom-3 left-3 rounded-lg bg-black/60 px-2 py-0.5 text-sm text-white">
        {camera.name}
      </span>
    </>
  )
}

/**
 * The cameras (hub#225). Kiosk and desktop: a grid of live sub-stream tiles. Phone: a list of stills,
 * refreshed every few seconds, so a phone on cellular plays nothing until asked. A tap on either opens
 * that camera's main stream live; a camera that is not reachable keeps its still under a notice while
 * the player retries.
 */
export function CamerasPage() {
  const isMobile = useIsMobile()
  const { cameras } = useLiveVan()
  const [openId, setOpenId] = useState<string | null>(null)
  const open = cameras.find((c) => c.id === openId)

  if (cameras.length === 0) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <Video aria-hidden="true" className="text-muted size-5" />
        <h2 className="text-foreground text-lg font-semibold">No cameras yet.</h2>
        <p className="text-muted text-sm">Waiting for cameras from the Renewvan hub.</p>
      </section>
    )
  }

  if (open) {
    return (
      <section
        aria-label={open.name}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <CameraStream
          stream={open.streamMain}
          stillStream={open.streamSub}
          className="min-h-0 flex-1"
        >
          <Caption camera={open} />
          {/* Positioned by a wrapper, as the Map's zoom buttons are: HeroUI's Button sets its own
              `position`, which would win over `absolute`. */}
          <div className="absolute top-3 right-3 z-10">
            <Button
              isIconOnly
              variant="secondary"
              aria-label={`Close ${open.name}`}
              onPress={() => setOpenId(null)}
              className={OVERLAY_BUTTON}
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
          </div>
        </CameraStream>
      </section>
    )
  }

  if (isMobile) return <StillList cameras={cameras} onOpen={setOpenId} />

  return (
    <section
      className="grid min-h-0 flex-1 auto-rows-fr gap-3 px-4 pb-4"
      style={{ gridTemplateColumns: `repeat(${Math.min(cameras.length, 2)}, minmax(0, 1fr))` }}
    >
      {cameras.map((camera) => (
        <button
          key={camera.id}
          type="button"
          aria-label={`Open ${camera.name}`}
          onClick={() => setOpenId(camera.id)}
          className="relative min-h-0 overflow-hidden rounded-3xl"
        >
          <CameraStream
            stream={camera.streamSub}
            stillStream={camera.streamSub}
            className="size-full"
          >
            <Caption camera={camera} />
          </CameraStream>
        </button>
      ))}
    </section>
  )
}

function StillList({ cameras, onOpen }: { cameras: LiveCamera[]; onOpen: (id: string) => void }) {
  const now = useNow(STILL_REFRESH_MS)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-4">
      {cameras.map((camera) => (
        <button
          key={camera.id}
          type="button"
          aria-label={`Open ${camera.name}`}
          onClick={() => onOpen(camera.id)}
          className="relative aspect-video w-full shrink-0 overflow-hidden rounded-3xl bg-black"
        >
          {camera.reachable && (
            <img
              alt=""
              // A new URL per refresh: go2rtc serves a fresh frame for each request.
              src={`${cameraStillPath(camera.streamSub)}&t=${now}`}
              className="size-full object-contain"
            />
          )}
          <Caption camera={camera} />
        </button>
      ))}
    </div>
  )
}
