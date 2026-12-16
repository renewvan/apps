// PROTOTYPE (hub #225 "Live view in the Renewvan dashboard"): throwaway, never merged to main.
// Three variants of a Cameras page, switchable via `?variant=A|B|C`, all reading go2rtc at the
// same-origin `/go2rtc` (the vite dev proxy here; Caddy + the dashboard nginx in production).
//   A: tile grid, go2rtc's own <video-stream> player (WebRTC + MSE race, transport toggle)
//   B: one big view + camera chips, a hand-rolled MSE-over-WebSocket client (what owning it costs)
//   C: link-out: snapshot cards refreshed every 5 s, "Open live" opens go2rtc's own page
// A fake `missing` camera is listed on purpose, to show each variant's unreachable state.
import { useEffect, useRef, useState } from 'react'
import { PrototypeSwitcher } from '@/components/PrototypeSwitcher'

const BASE = '/go2rtc'
const wsUrl = (src: string) =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${BASE}/api/ws?src=${src}`

interface Camera {
  id: string
  main: string
  sub: string
}

/** Cameras from go2rtc's stream names (`<camera>_main` / `<camera>_sub`): no per-camera config. */
function useCameras(): { cameras: Camera[]; error: string | null } {
  const [cameras, setCameras] = useState<Camera[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch(`${BASE}/api/streams`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((streams: Record<string, unknown>) => {
        const ids = [...new Set(Object.keys(streams).map((s) => s.replace(/_(main|sub)$/, '')))]
        setCameras([...ids, 'missing'].map((id) => ({ id, main: `${id}_main`, sub: `${id}_sub` })))
      })
      .catch((e: Error) => setError(`go2rtc unreachable: ${e.message}`))
  }, [])
  return { cameras, error }
}

// ---------------------------------------------------------------- A: go2rtc <video-stream> grid

let playerLoaded: Promise<unknown> | null = null
const loadPlayer = () => (playerLoaded ??= import(/* @vite-ignore */ `${BASE}/video-stream.js`))

type Mode = 'webrtc,mse,hls,mjpeg' | 'webrtc' | 'mse'

function Go2rtcPlayer({ src, mode }: { src: string; mode: Mode }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let el: (HTMLElement & { mode: string; src: string }) | null = null
    let gone = false
    void loadPlayer().then(() => {
      if (gone || !host.current) return
      el = document.createElement('video-stream') as typeof el & HTMLElement
      el!.mode = mode
      el!.style.cssText = 'display:block;width:100%;height:100%'
      host.current.append(el!)
      el!.src = new URL(`${BASE}/api/ws?src=${src}`, location.href).toString()
    })
    return () => {
      gone = true
      el?.remove()
    }
  }, [src, mode])
  return <div ref={host} className="size-full [&_video]:size-full [&_video]:object-contain" />
}

function VariantA({ cameras }: { cameras: Camera[] }) {
  const [mode, setMode] = useState<Mode>('webrtc,mse,hls,mjpeg')
  const [open, setOpen] = useState<Camera | null>(null)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <div className="flex items-center gap-2 text-sm">
        Transport:
        {(['webrtc,mse,hls,mjpeg', 'webrtc', 'mse'] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-full px-3 py-1 ${m === mode ? 'bg-accent text-accent-foreground' : 'bg-default'}`}
          >
            {m === 'webrtc,mse,hls,mjpeg' ? 'auto (race)' : m}
          </button>
        ))}
        <span className="text-muted">top-right of each tile = what go2rtc's player settled on</span>
      </div>
      {open ? (
        <button
          type="button"
          onClick={() => setOpen(null)}
          className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-black"
        >
          <Go2rtcPlayer key={`${open.main}-${mode}`} src={open.main} mode={mode} />
          <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 text-white">
            {open.id} · main · tap to close
          </span>
        </button>
      ) : (
        <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-2 gap-3">
          {cameras.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setOpen(c)}
              className="relative overflow-hidden rounded-2xl bg-black"
            >
              <Go2rtcPlayer key={`${c.sub}-${mode}`} src={c.sub} mode={mode} />
              <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 text-white">
                {c.id} · sub
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- B: own MSE client, one big view

const CODECS = ['avc1.640029', 'avc1.64002A', 'avc1.640033', 'mp4a.40.2', 'mp4a.40.5', 'opus']

interface MseState {
  phase: 'connecting' | 'playing' | 'offline'
  mime?: string
  bytes: number
  error?: string
  attempts: number
}

function useMse(video: React.RefObject<HTMLVideoElement | null>, src: string): MseState {
  const [state, setState] = useState<MseState>({ phase: 'connecting', bytes: 0, attempts: 0 })
  useEffect(() => {
    let ws: WebSocket | null = null
    let retry: ReturnType<typeof setTimeout>
    let watchdog: ReturnType<typeof setTimeout>
    let closed = false
    let attempts = 0
    let bytesNow = 0
    const connect = () => {
      attempts++
      bytesNow = 0
      setState({ phase: 'connecting', bytes: 0, attempts })
      const queue: ArrayBuffer[] = []
      let sb: SourceBuffer | null = null
      let bytes = 0
      const fail = (error: string) => {
        if (closed) return
        clearTimeout(watchdog)
        setState((s) => ({ ...s, phase: 'offline', error }))
        ws?.close()
        retry = setTimeout(connect, 5000)
      }
      watchdog = setTimeout(() => fail('no video within 8 s'), 8000)
      ws = new WebSocket(wsUrl(src))
      ws.binaryType = 'arraybuffer'
      ws.onopen = () =>
        ws!.send(
          JSON.stringify({
            type: 'mse',
            value: CODECS.filter((c) =>
              MediaSource.isTypeSupported(`video/mp4; codecs="${c}"`),
            ).join(),
          }),
        )
      ws.onclose = () => fail('websocket closed')
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          const msg = JSON.parse(ev.data) as { type: string; value: string }
          if (msg.type === 'error') return fail(msg.value)
          if (msg.type !== 'mse') return
          const ms = new MediaSource()
          video.current!.src = URL.createObjectURL(ms)
          ms.addEventListener('sourceopen', () => {
            sb = ms.addSourceBuffer(msg.value)
            sb.mode = 'segments'
            sb.addEventListener('updateend', () => {
              const v = video.current!
              const end = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0
              if (end - v.currentTime > 1.5) v.currentTime = end - 0.3 // stay live
              if (!sb!.updating && queue.length) sb!.appendBuffer(queue.shift()!)
            })
            if (queue.length) sb.appendBuffer(queue.shift()!) // data that beat sourceopen
          })
          setState((s) => ({ ...s, mime: msg.value }))
          return
        }
        bytes += (ev.data as ArrayBuffer).byteLength
        if (bytes === (ev.data as ArrayBuffer).byteLength) {
          clearTimeout(watchdog)
          setState((s) => ({ ...s, phase: 'playing', error: undefined }))
          void video.current?.play().catch(() => {})
        }
        if (sb && !sb.updating && !queue.length) sb.appendBuffer(ev.data)
        else queue.push(ev.data)
        bytesNow = bytes
      }
    }
    connect()
    const tick = setInterval(() => setState((s) => ({ ...s, bytes: bytesNow })), 1000)
    return () => {
      closed = true
      clearTimeout(retry)
      clearTimeout(watchdog)
      clearInterval(tick)
      ws?.close()
    }
  }, [src, video])
  return state
}

function VariantB({ cameras }: { cameras: Camera[] }) {
  const [id, setId] = useState<string | null>(null)
  const [hd, setHd] = useState(false)
  const cam = cameras.find((c) => c.id === id) ?? cameras[0]
  const video = useRef<HTMLVideoElement>(null)
  const src = cam ? (hd ? cam.main : cam.sub) : ''
  const s = useMse(video, src)
  if (!cam) return null
  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-black">
      <video
        ref={video}
        muted
        playsInline
        autoPlay
        poster={`${BASE}/api/frame.jpeg?src=${cam.sub}`}
        className="min-h-0 flex-1 object-contain"
      />
      {s.phase !== 'playing' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-white">
          <span className="text-lg font-semibold">
            {s.phase === 'offline' ? `${cam.id} is not reachable` : `Connecting to ${cam.id}…`}
          </span>
          {s.phase === 'offline' && (
            <span className="text-sm opacity-80">Retrying every 5 s · {s.error}</span>
          )}
        </div>
      )}
      <pre className="absolute top-3 right-3 rounded bg-black/70 p-2 text-xs text-white">
        {JSON.stringify({ src, ...s }, null, 1)}
      </pre>
      <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2">
        {cameras.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setId(c.id)}
            className={`rounded-full px-5 py-3 text-base ${c.id === cam.id ? 'bg-white text-black' : 'bg-black/60 text-white'}`}
          >
            {c.id}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setHd(!hd)}
          className="rounded-full bg-black/60 px-5 py-3 text-base text-white"
        >
          {hd ? 'HD (main)' : 'SD (sub)'}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- C: snapshots + link-out

function VariantC({ cameras }: { cameras: Camera[] }) {
  const [t, setT] = useState(Date.now())
  const [failed, setFailed] = useState<Record<string, boolean>>({})
  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), 5000)
    return () => clearInterval(i)
  }, [])
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
      <p className="text-muted text-sm">
        No live video in the dashboard: a still every 5 s, live opens go2rtc's own page (Frigate's
        UI later).
      </p>
      {cameras.map((c) => (
        <div key={c.id} className="bg-default flex items-center gap-4 rounded-2xl p-3">
          <div className="flex aspect-video w-64 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black text-white">
            {failed[c.id] ? (
              <span className="text-sm">No picture</span>
            ) : (
              <img
                alt={`${c.id} snapshot`}
                src={`${BASE}/api/frame.jpeg?src=${c.sub}&t=${t}`}
                onError={() => setFailed((f) => ({ ...f, [c.id]: true }))}
                onLoad={() => setFailed((f) => ({ ...f, [c.id]: false }))}
                className="size-full object-cover"
              />
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-lg font-semibold">{c.id}</span>
            <span className="text-muted text-sm">
              {failed[c.id]
                ? 'Offline (snapshot failed)'
                : `Snapshot ${new Date(t).toLocaleTimeString()}`}
            </span>
          </div>
          <a
            href={`${BASE}/stream.html?src=${c.main}`}
            target="_blank"
            rel="noreferrer"
            className="bg-accent text-accent-foreground rounded-full px-5 py-3"
          >
            Open live ↗
          </a>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- switcher

const VARIANTS = [
  { key: 'A', name: 'tile grid · go2rtc player' },
  { key: 'B', name: 'one big view · own MSE' },
  { key: 'C', name: 'snapshots · link-out' },
]

export function CamerasPrototype() {
  const { cameras, error } = useCameras()
  const [variant, setVariant] = useState(
    () => new URLSearchParams(location.search).get('variant') ?? 'A',
  )
  const change = (v: string) => {
    const url = new URL(location.href)
    url.searchParams.set('variant', v)
    history.replaceState(history.state, '', url)
    setVariant(v)
  }
  return (
    <section data-testid="pane-cameras" className="flex min-h-0 flex-1 flex-col">
      {error ? (
        <p className="p-6 text-center">{error}</p>
      ) : (
        <>
          {variant === 'A' && <VariantA cameras={cameras} />}
          {variant === 'B' && <VariantB cameras={cameras} />}
          {variant === 'C' && <VariantC cameras={cameras} />}
        </>
      )}
      <PrototypeSwitcher variants={VARIANTS} current={variant} onChange={change} />
    </section>
  )
}
