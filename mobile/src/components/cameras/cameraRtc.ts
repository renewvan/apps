import { useEffect, useState } from 'react'
import { MediaStream, MediaStreamTrack, RTCPeerConnection } from 'react-native-webrtc'

/** React Native's WebSocket takes headers as a third argument; the DOM type it is declared as does not. */
type RnWebSocket = new (
  url: string,
  protocols: undefined,
  options: { headers: Record<string, string> },
) => WebSocket

/** A dropped or refused stream is tried again after this long. */
const RETRY_MS = 2000

/**
 * Plays a go2rtc stream over WebRTC, signalled as go2rtc's own player (`video-rtc.js`) does: an offer
 * on the stream's WebSocket, the answer and ICE candidates back, ours sent on. No STUN server, as on
 * the dashboard: the hub is reached over the van LAN or the tailnet, where host candidates connect.
 * Calls `onStream` once media flows and `onFail` once if it never does or drops; returns the close.
 */
export function connectCameraRtc(
  url: string,
  headers: Record<string, string>,
  onStream: (stream: MediaStream) => void,
  onFail: () => void,
): () => void {
  let closed = false
  let stream: MediaStream | null = null
  // Only what go2rtc sends: a camera without sound answers its audio inactive, with no track.
  const tracks: MediaStreamTrack[] = []
  const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle', iceServers: [] })
  // The session cookie, which only the hub's origin gets.
  const ws = new (WebSocket as unknown as RnWebSocket)(url, undefined, { headers })
  const send = (type: string, value: string) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, value }))
  }
  const fail = () => {
    if (closed) return
    close()
    onFail()
  }
  const close = () => {
    closed = true
    ws.close()
    stream?.release(false)
    pc.close()
  }

  pc.addEventListener('icecandidate', (ev) =>
    send('webrtc/candidate', ev.candidate?.candidate ?? ''),
  )
  pc.addEventListener('track', (ev) => {
    if (ev.track) tracks.push(ev.track)
  })
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'connected' && stream === null) {
      stream = new MediaStream(tracks)
      onStream(stream)
    } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
      fail()
    }
  })

  ws.onopen = async () => {
    pc.addTransceiver('video', { direction: 'recvonly' })
    pc.addTransceiver('audio', { direction: 'recvonly' })
    const offer = await pc.createOffer({})
    await pc.setLocalDescription(offer)
    send('webrtc/offer', offer.sdp)
  }
  ws.onmessage = (ev) => {
    const msg = JSON.parse(String(ev.data)) as { type: string; value: string }
    if (msg.type === 'webrtc/answer') {
      pc.setRemoteDescription({ type: 'answer', sdp: msg.value }).catch(fail)
    } else if (msg.type === 'webrtc/candidate' && msg.value) {
      pc.addIceCandidate({ candidate: msg.value, sdpMid: '0' }).catch(() => {})
    } else if (msg.type === 'error') {
      fail()
    }
  }
  // Once media flows the signalling is done: go2rtc closing it leaves the stream playing.
  ws.onclose = () => {
    if (stream === null) fail()
  }
  ws.onerror = () => {
    if (stream === null) fail()
  }
  return close
}

/** The camera's live stream while mounted, or null until it plays; retries when it drops. */
export function useCameraRtc(url: string, headers: Record<string, string>): MediaStream | null {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const close = connectCameraRtc(url, headers, setStream, () => {
      setStream(null)
      timer = setTimeout(() => setAttempt((a) => a + 1), RETRY_MS)
    })
    return () => {
      clearTimeout(timer)
      close()
      setStream(null)
    }
  }, [url, headers, attempt])
  return stream
}
