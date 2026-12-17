// The part of go2rtc's VideoRTC (video-rtc.js beside it) the dashboard uses.
export class VideoRTC extends HTMLElement {
  /** Comma-separated: webrtc, webrtc/tcp, mse, hls, mp4, mjpeg. */
  mode: string
  /** Comma-separated: video, audio, microphone. */
  media: string
  pcConfig: RTCConfiguration
  /** Created on first connect (`oninit`). */
  video: HTMLVideoElement
  /** The stream's WebSocket URL; a path is taken as same-origin. Setting it connects. */
  set src(value: string)
  oninit(): void
}
