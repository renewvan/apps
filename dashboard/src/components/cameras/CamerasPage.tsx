import { useState } from 'react'
import { Button } from '@heroui/react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  House,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { cameraStillPath, type CameraPtz, type LiveCamera } from '@renewvan/core/camera'
import { useCommands } from '@/hooks/useCommands'
import { useIsMobile } from '@/hooks/use-media-query'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useContentStable } from '@/hooks/useStable'
import { useUrlParam } from '@/hooks/useUrlParam'
import { useNow } from '@/hooks/useNow'
import { isKiosk } from '@/lib/kiosk'
import { MAP_GLASS } from '@/components/map/mapGlass'
import { CameraStream } from './CameraStream'

// The Map's zoom buttons: the same glass, size and corner, so overlay controls look alike.
const OVERLAY_BUTTON = `size-11! min-h-11! min-w-11! ${MAP_GLASS}`

/** One arrow press, in degrees (hub#269). */
const PTZ_STEP_DEG = 15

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
  // The open camera lives in `?camera=`, so Back closes it and a device page's Live view row opens it.
  const validIds = useContentStable(cameras.map((c) => c.id))
  const [openId, setOpenId] = useUrlParam('camera', validIds)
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
      <OpenCamera key={open.id} camera={open} showPtz={!isMobile} onClose={() => setOpenId(null)} />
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

/**
 * One camera's main stream, filling the page. It opens muted; a speaker toggle unmutes it where the
 * stream has sound, never on the kiosk (hub#292). Only one camera is ever open, so only one plays sound.
 */
function OpenCamera({
  camera,
  showPtz,
  onClose,
}: {
  camera: LiveCamera
  showPtz: boolean
  onClose: () => void
}) {
  const [muted, setMuted] = useState(true)
  const [hasAudio, setHasAudio] = useState(false)
  return (
    <section
      aria-label={camera.name}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <CameraStream
        stream={camera.streamMain}
        stillStream={camera.streamSub}
        className="min-h-0 flex-1"
        muted={muted}
        onAudio={setHasAudio}
      >
        <Caption camera={camera} />
        {/* Positioned by a wrapper, as the Map's zoom buttons are: HeroUI's Button sets its own
            `position`, which would win over `absolute`. */}
        <div className="absolute top-3 right-3 z-10 flex gap-2">
          {hasAudio && !isKiosk && (
            <Button
              isIconOnly
              variant="secondary"
              aria-label={muted ? `Unmute ${camera.name}` : `Mute ${camera.name}`}
              onPress={() => setMuted((m) => !m)}
              className={OVERLAY_BUTTON}
            >
              {muted ? (
                <VolumeX aria-hidden="true" className="size-5" />
              ) : (
                <Volume2 aria-hidden="true" className="size-5" />
              )}
            </Button>
          )}
          <Button
            isIconOnly
            variant="secondary"
            aria-label={`Close ${camera.name}`}
            onPress={onClose}
            className={OVERLAY_BUTTON}
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </div>
        {/* No controls on the phone in v1 (hub#269). */}
        {showPtz && camera.ptz && camera.reachable && <PtzPad camera={camera} ptz={camera.ptz} />}
      </CameraStream>
    </section>
  )
}

/**
 * Arrows and Home over a pan/tilt camera's picture. Each arrow asks for the read-back position plus
 * one step (absolute, never relative: hub#269). Right pans up the scale and up tilts up it, as the
 * GP5 is mounted.
 */
function PtzPad({ camera, ptz }: { camera: LiveCamera; ptz: CameraPtz }) {
  const { setCameraPan, setCameraTilt, homeCamera } = useCommands()
  const clamp = (deg: number, max: number) => Math.min(Math.max(deg, 0), max)
  const pan = (dir: 1 | -1) => clamp(ptz.pan + dir * PTZ_STEP_DEG, ptz.panMax)
  const tilt = (dir: 1 | -1) => clamp(ptz.tilt + dir * PTZ_STEP_DEG, ptz.tiltMax)
  const arrows = [
    {
      label: 'Tilt up',
      Icon: ChevronUp,
      cell: 'col-start-2 row-start-1',
      target: tilt(1),
      at: ptz.tilt,
      send: setCameraTilt,
    },
    {
      label: 'Pan left',
      Icon: ChevronLeft,
      cell: 'col-start-1 row-start-2',
      target: pan(-1),
      at: ptz.pan,
      send: setCameraPan,
    },
    {
      label: 'Pan right',
      Icon: ChevronRight,
      cell: 'col-start-3 row-start-2',
      target: pan(1),
      at: ptz.pan,
      send: setCameraPan,
    },
    {
      label: 'Tilt down',
      Icon: ChevronDown,
      cell: 'col-start-2 row-start-3',
      target: tilt(-1),
      at: ptz.tilt,
      send: setCameraTilt,
    },
  ]
  return (
    <div
      role="group"
      aria-label={`Move ${camera.name}`}
      className="absolute right-3 bottom-3 z-10 grid grid-cols-3 grid-rows-3 gap-2"
    >
      {arrows.map(({ label, Icon, cell, target, at, send }) => (
        <div key={label} className={cell}>
          <Button
            isIconOnly
            variant="secondary"
            aria-label={label}
            isDisabled={target === at}
            onPress={() => send(camera.id, target)}
            className={OVERLAY_BUTTON}
          >
            <Icon aria-hidden="true" className="size-5" />
          </Button>
        </div>
      ))}
      <div className="col-start-2 row-start-2">
        <Button
          isIconOnly
          variant="secondary"
          aria-label="Home"
          onPress={() => homeCamera(camera.id)}
          className={OVERLAY_BUTTON}
        >
          <House aria-hidden="true" className="size-5" />
        </Button>
      </div>
    </div>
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
