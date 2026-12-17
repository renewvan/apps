import { connectCameraRtc } from './cameraRtc'

type Listener = (ev: Record<string, unknown>) => void
class FakePc {
  connectionState = 'new'
  listeners: Record<string, Listener> = {}
  addEventListener = (type: string, fn: Listener) => (this.listeners[type] = fn)
  addTransceiver = jest.fn()
  createOffer = jest.fn(async () => ({ type: 'offer', sdp: 'OFFER' }))
  setLocalDescription = jest.fn(async () => {})
  setRemoteDescription = jest.fn(async () => {})
  addIceCandidate = jest.fn(async () => {})
  close = jest.fn()
  emit(type: string, ev: Record<string, unknown> = {}) {
    this.listeners[type]?.(ev)
  }
}
let mockPc: FakePc
jest.mock('react-native-webrtc', () => ({
  RTCPeerConnection: jest.fn(() => mockPc),
  MediaStream: jest.fn((tracks: unknown[]) => ({ tracks, release: jest.fn() })),
}))

class FakeWs {
  static OPEN = 1
  readyState = 1
  sent: unknown[] = []
  onopen?: () => Promise<void>
  onmessage?: (ev: { data: string }) => void
  onclose?: () => void
  onerror?: () => void
  constructor(
    public url: string,
    _protocols: unknown,
    public options: unknown,
  ) {
    FakeWs.last = this
  }
  static last: FakeWs
  send = (data: string) => this.sent.push(JSON.parse(data))
  close = jest.fn()
  receive = (type: string, value: string) =>
    this.onmessage?.({ data: JSON.stringify({ type, value }) })
}
;(global as unknown as { WebSocket: unknown }).WebSocket = FakeWs

let ws: FakeWs
beforeEach(() => {
  mockPc = new FakePc()
})
const connect = (...args: Parameters<typeof connectCameraRtc>) => {
  const close = connectCameraRtc(...args)
  ws = FakeWs.last
  return close
}

it('signals as go2rtc does and hands over what the camera sends once connected', async () => {
  const onStream = jest.fn()
  const onFail = jest.fn()
  const close = connect('wss://hub/go2rtc/api/ws?src=gp5_main', { Cookie: 'c' }, onStream, onFail)
  expect(ws.options).toEqual({ headers: { Cookie: 'c' } })

  await ws.onopen?.()
  expect(mockPc.addTransceiver).toHaveBeenCalledWith('video', { direction: 'recvonly' })
  expect(ws.sent).toEqual([{ type: 'webrtc/offer', value: 'OFFER' }])

  ws.receive('webrtc/answer', 'ANSWER')
  ws.receive('webrtc/candidate', 'candidate:1 1 udp 1 10.0.0.2 8555 typ host')
  expect(mockPc.setRemoteDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'ANSWER' })
  expect(mockPc.addIceCandidate).toHaveBeenCalledWith({
    candidate: 'candidate:1 1 udp 1 10.0.0.2 8555 typ host',
    sdpMid: '0',
  })
  mockPc.emit('icecandidate', { candidate: { candidate: 'candidate:mine' } })
  expect(ws.sent).toContainEqual({ type: 'webrtc/candidate', value: 'candidate:mine' })

  mockPc.emit('track', { track: 'video-track' })
  mockPc.connectionState = 'connected'
  mockPc.emit('connectionstatechange')
  expect(onStream).toHaveBeenCalledWith(expect.objectContaining({ tracks: ['video-track'] }))

  // go2rtc closing the signalling once media flows is not a failure.
  ws.onclose?.()
  expect(onFail).not.toHaveBeenCalled()

  close()
  expect(mockPc.close).toHaveBeenCalled()
  expect(ws.close).toHaveBeenCalled()
})

it('fails once, and closes, when the stream drops', () => {
  const onFail = jest.fn()
  connect('wss://hub/x', {}, jest.fn(), onFail)
  mockPc.connectionState = 'failed'
  mockPc.emit('connectionstatechange')
  ws.onclose?.()
  expect(onFail).toHaveBeenCalledTimes(1)
  expect(mockPc.close).toHaveBeenCalled()
})

it('fails when go2rtc refuses the stream', () => {
  const onFail = jest.fn()
  connect('wss://hub/x', {}, jest.fn(), onFail)
  ws.receive('error', 'streams: unknown stream')
  expect(onFail).toHaveBeenCalledTimes(1)
})
