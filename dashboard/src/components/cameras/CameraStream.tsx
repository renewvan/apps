import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cameraStillPath, cameraWsPath } from '@renewvan/core/camera'
import { VideoRTC } from '@/vendor/go2rtc/video-rtc.js'
import { cn } from '@/lib/utils'

/**
 * go2rtc's player as the dashboard uses it: video and the camera's audio, muted until asked, no controls, WebRTC with MSE (or HLS on
 * iOS) as the fallback, and no public STUN server: the hub is reached over the van LAN or the
 * tailnet, where the host candidates connect. It reconnects by itself when the stream drops.
 */
class CameraStreamElement extends VideoRTC {
  constructor() {
    super()
    this.mode = 'webrtc,mse,hls'
    this.media = 'video,audio'
    this.pcConfig = { ...this.pcConfig, iceServers: [] }
  }

  oninit() {
    super.oninit()
    this.video.controls = false
    this.video.muted = true
    this.video.style.objectFit = 'contain'
  }
}
const TAG = 'renewvan-camera-stream'
if (!customElements.get(TAG)) customElements.define(TAG, CameraStreamElement)

/**
 * Whether what plays has sound: a WebRTC track, an audio codec go2rtc chose for MSE (FLAC for the
 * cameras' G.711), or Safari's HLS audio tracks.
 */
function hasAudio(el: CameraStreamElement): boolean {
  const { video } = el
  const stream = video.srcObject
  if (stream && 'getAudioTracks' in stream) return stream.getAudioTracks().length > 0
  if (el.mseCodecs) return el.mseCodecs.split(',').some((codec) => !/^(avc1|hvc1)\./.test(codec))
  return ((video as { audioTracks?: { length: number } }).audioTracks?.length ?? 0) > 0
}

/** Until the first frame or still says otherwise: the cameras' usual shape. */
const DEFAULT_ASPECT = 16 / 9

/**
 * One camera stream, live, letterboxed into `className`'s box. Until its first frame plays it shows
 * a still of `stillStream` (the sub-stream), so a tile is never blank while it connects.
 * `children` are laid over the picture itself (its corners, not the letterbox's), sized to the
 * video's own shape. It plays `muted` (the default) until told otherwise, and reports through
 * `onAudio` whether the stream has sound once it plays.
 */
export function CameraStream({
  stream,
  stillStream,
  className,
  children,
  muted = true,
  onAudio,
}: {
  stream: string
  stillStream: string
  className?: string
  children?: ReactNode
  muted?: boolean
  onAudio?: (hasAudio: boolean) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<CameraStreamElement | null>(null)
  const onAudioRef = useRef(onAudio)
  useEffect(() => {
    onAudioRef.current = onAudio
  })
  const [playing, setPlaying] = useState(false)
  const [aspect, setAspect] = useState(DEFAULT_ASPECT)
  const fit = (width: number, height: number) => {
    if (width > 0 && height > 0) setAspect(width / height)
  }
  useEffect(() => {
    const el = document.createElement(TAG) as CameraStreamElement
    el.className = 'block size-full'
    host.current?.append(el)
    // Appending ran `oninit`, which made its <video>.
    const video = el.video
    player.current = el
    const onPlaying = () => {
      setPlaying(true)
      onAudioRef.current?.(hasAudio(el))
    }
    const onResize = () => fit(video.videoWidth, video.videoHeight)
    video.addEventListener('playing', onPlaying)
    video.addEventListener('resize', onResize)
    el.src = cameraWsPath(stream)
    return () => {
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('resize', onResize)
      el.remove()
      player.current = null
    }
  }, [stream])
  useEffect(() => {
    if (player.current) player.current.video.muted = muted
  }, [muted, stream])
  return (
    // A size container, so the picture's box can be the largest of its shape that fits.
    <div
      className={cn('flex items-center justify-center bg-black', className)}
      style={{ containerType: 'size' }}
    >
      <div
        className="relative"
        style={{ aspectRatio: aspect, width: `min(100cqw, 100cqh * ${aspect})` }}
      >
        {/* The player's own node, outside what React renders. */}
        <div ref={host} className="absolute inset-0" />
        {!playing && (
          <img
            alt=""
            src={cameraStillPath(stillStream)}
            onLoad={(e) => fit(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
            className="absolute inset-0 size-full object-contain"
          />
        )}
        {children}
      </div>
    </div>
  )
}
