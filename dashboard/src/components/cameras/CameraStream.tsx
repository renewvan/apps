import { useEffect, useRef, useState } from 'react'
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

/**
 * One camera stream, live. Until its first frame plays it shows a still of `stillStream` (the
 * sub-stream), so a tile is never blank while it connects.
 */
export function CameraStream({
  stream,
  stillStream,
  className,
}: {
  stream: string
  stillStream: string
  className?: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const el = document.createElement(TAG) as CameraStreamElement
    el.className = 'block size-full'
    host.current?.append(el)
    // Appending ran `oninit`, which made its <video>.
    const onPlaying = () => setPlaying(true)
    el.video.addEventListener('playing', onPlaying)
    el.src = cameraWsPath(stream)
    return () => {
      el.video.removeEventListener('playing', onPlaying)
      el.remove()
    }
  }, [stream])
  return (
    <div className={cn('relative bg-black', className)}>
      {/* The player's own node, outside what React renders. */}
      <div ref={host} className="absolute inset-0" />
      {!playing && (
        <img
          alt=""
          src={cameraStillPath(stillStream)}
          className="absolute inset-0 size-full object-contain"
        />
      )}
    </div>
  )
}
