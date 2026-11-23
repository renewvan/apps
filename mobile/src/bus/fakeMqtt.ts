// For tests only: a stand-in for mqtt.js's client, so a test drives the real RenewvanBusProvider
// with retained messages. A test file mocks `mqtt` to hand it out:
//
//   let mockClient: FakeClient
//   jest.mock('mqtt', () => ({ __esModule: true, default: { connect: () => mockClient } }))

type Handler = (...args: unknown[]) => void

/** The provider only listens, subscribes, publishes and ends. */
export class FakeClient {
  connected = false
  handlers = new Map<string, Handler[]>()
  publish = jest.fn()
  subscribe = jest.fn()
  end = jest.fn()
  on(event: string, handler: Handler) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler])
    return this
  }
  emit(event: string, ...args: unknown[]) {
    for (const handler of this.handlers.get(event) ?? []) handler(...args)
  }
  connect() {
    this.connected = true
    this.emit('connect')
  }
  message(topic: string, payload: string) {
    this.emit('message', topic, Buffer.from(payload))
  }
}
