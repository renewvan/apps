import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cameraStillPath, cameraWsPath } from '@renewvan/core/camera'
import { VideoRTC } from '@/vendor/go2rtc/video-rtc.js'
import { cn } from '@/lib/utils'

/**
 * go2rtc's player as the dashboard uses it: video only, no controls, WebRTC with MSE (or HLS on
 * iOS) as the fallback, and no public STUN server: the hub is reached over the van LAN or the
 * tailnet, where the host candidates connect. It reconnects by itself when the stream drops.
 */
class CameraStreamElement extends VideoRTC {
  constructor() {
    super()
    this.mode = 'webrtc,mse,hls'
    this.media = 'video'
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

/** Until the first frame or still says otherwise: the cameras' usual shape. */
const DEFAULT_ASPECT = 16 / 9

/**
 * One camera stream, live, letterboxed into `className`'s box. Until its first frame plays it shows
 * a still of `stillStream` (the sub-stream), so a tile is never blank while it connects.
 * `children` are laid over the picture itself (its corners, not the letterbox's), sized to the
 * video's own shape.
 */
export function CameraStream({
  stream,
  stillStream,
  className,
  children,
}: {
  stream: string
  stillStream: string
  className?: string
  children?: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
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
    const onPlaying = () => setPlaying(true)
    const onResize = () => fit(video.videoWidth, video.videoHeight)
    video.addEventListener('playing', onPlaying)
    video.addEventListener('resize', onResize)
    el.src = cameraWsPath(stream)
    return () => {
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('resize', onResize)
      el.remove()
    }
  }, [stream])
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
