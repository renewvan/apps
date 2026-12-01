import { createElement, useId } from 'react'
import { Card } from '@heroui/react'
import { Heater as HeaterIcon, Thermometer as ThermometerIcon } from 'lucide-react'
import { useIsMobile } from '@/hooks/use-media-query'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useEntityIcon } from '@/hooks/useEntityIcon'
import { entityIcon } from '@/lib/entityIcons'
import { signal } from '@renewvan/brand'
import {
  sensorLabel,
  temperatureBand,
  temperatureReading,
  type TemperatureBandKey,
  type TemperatureProbe,
} from '@renewvan/core/sensors'
import { instanceStateText, type LiveInstance } from '@renewvan/core/van'
import type { TemperatureSensor } from '@/types'

/** Display range of the gauges, in °C. */
const MIN_C = -20
const MAX_C = 50

interface Band {
  label: string
  color: string
  fg: string
}

/** The colour and text colour of each band: the cold bands are fixed brand colours, the rest the theme's. */
const BAND_COLORS: Record<TemperatureBandKey, Pick<Band, 'color' | 'fg'>> = {
  none: { color: 'var(--muted)', fg: 'var(--foreground)' },
  freezing: { color: signal.freezing, fg: signal.freezingForeground },
  cold: { color: signal.cold, fg: signal.coldForeground },
  cool: { color: signal.cool, fg: signal.coolForeground },
  comfortable: { color: 'var(--accent)', fg: 'var(--accent-foreground)' },
  warm: { color: 'var(--warning)', fg: 'var(--warning-foreground)' },
  hot: { color: 'var(--danger)', fg: 'var(--danger-foreground)' },
}

/** One place a temperature becomes a colour + word. */
function band(c: number | null): Band {
  const { key, label } = temperatureBand(c)
  return { label, ...BAND_COLORS[key] }
}

const pctOf = (c: number) => Math.min(100, Math.max(0, ((c - MIN_C) / (MAX_C - MIN_C)) * 100))
const fmt = (c: number | null) =>
  c === null ? '--' : Number(c.toFixed(1)) === 0 ? '0.0' : c.toFixed(1)

interface SensorView {
  id: string
  name: string
  c: number | null
  pct: number
  band: Band
  // Absent while the probe's record is still arriving.
  status: TemperatureSensor['status'] | undefined
  /** A heater's external probe: its icon is the heater's, and a tap opens Settings › Heater. */
  fromHeater: boolean
}

const NONE_HIDDEN: readonly string[] = []

/** One view per probe, in the sensors' order; one not reporting says why in its chip. */
function toViews(sensors: LiveInstance<TemperatureProbe>[]): SensorView[] {
  return sensors.map(({ id, state, record: s }) => {
    const c = temperatureReading(s)
    return {
      id,
      name: sensorLabel(id, s),
      c,
      pct: c === null ? 0 : pctOf(c),
      band:
        state === 'reporting'
          ? band(c)
          : { ...band(null), label: instanceStateText('temperature', state) },
      status: s.status,
      fromHeater: s.heater !== undefined,
    }
  })
}

/** The heater for a heater's probe, else the icon picked for the probe in Settings, else the thermometer. */
function SensorIcon({ v }: { v: SensorView }) {
  const picked = entityIcon(useEntityIcon('temperature', v.id))
  return createElement(v.fromHeater ? HeaterIcon : (picked ?? ThermometerIcon), {
    'aria-hidden': true,
    className: 'text-muted size-4 shrink-0',
  })
}

function Chip({ b }: { b: Band }) {
  return (
    <span
      className="rounded-2xl px-2 py-0.5 text-xs font-semibold"
      style={{ background: b.color, color: b.fg }}
    >
      {b.label}
    </span>
  )
}

// Kiosk: an outlined thermometer with a gradient liquid and a °C scale.
// Drawn in a fixed 200x380 box and scaled to the card, so the tube, bulb and scale stay in proportion.
const TUBE_L = 48
const TUBE_R = 92
const TUBE_TOP = 40
const TUBE_BOTTOM = 280
const BULB_R = 32
/** The tube and bulb as one closed shape: the outline, and the clip for the liquid. */
const THERMOMETER_PATH = `M${TUBE_L},${TUBE_BOTTOM} V${TUBE_TOP + 22} A22,22 0 0 1 ${TUBE_R},${TUBE_TOP + 22} V${TUBE_BOTTOM} A${BULB_R},${BULB_R} 0 1 1 ${TUBE_L},${TUBE_BOTTOM} Z`
const yOf = (c: number) => TUBE_BOTTOM - ((c - MIN_C) / (MAX_C - MIN_C)) * (TUBE_BOTTOM - TUBE_TOP)
const MAJOR_TICKS = [-20, -10, 0, 10, 20, 30, 40, 50]
const MINOR_TICKS = [-15, -5, 5, 15, 25, 35, 45]

function ThermometerGauge({ v, id }: { v: SensorView; id: string }) {
  const gradient = `${id}-liquid`
  const clip = `${id}-clip`
  const liquidTop =
    v.c === null ? 380 : Math.min(TUBE_BOTTOM, yOf(Math.min(MAX_C, Math.max(MIN_C, v.c))))
  return (
    <svg
      viewBox="-14 32 168 308"
      role="img"
      aria-label={v.c === null ? `${v.name}: no reading` : `${v.name}: ${fmt(v.c)} degrees Celsius`}
      className="h-full min-h-0 w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: v.band.color }} />
          <stop
            offset="1"
            style={{ stopColor: `color-mix(in srgb, ${v.band.color}, black 30%)` }}
          />
        </linearGradient>
        <clipPath id={clip}>
          <path d={THERMOMETER_PATH} />
        </clipPath>
      </defs>
      <path d={THERMOMETER_PATH} style={{ fill: 'var(--surface-secondary)' }} />
      <g clipPath={`url(#${clip})`}>
        <rect
          x="0"
          y={liquidTop}
          width="200"
          height="380"
          fill={v.c === null ? 'var(--muted)' : `url(#${gradient})`}
        />
      </g>
      <path
        d={THERMOMETER_PATH}
        fill="none"
        strokeWidth="7"
        strokeLinejoin="round"
        style={{ stroke: 'var(--foreground)', opacity: 0.8 }}
      />
      {MINOR_TICKS.map((t) => (
        <line
          key={t}
          x1="106"
          x2="112"
          y1={yOf(t)}
          y2={yOf(t)}
          strokeWidth="2"
          style={{ stroke: 'var(--border)' }}
        />
      ))}
      {MAJOR_TICKS.map((t) => (
        <g key={t}>
          <line
            x1="106"
            x2="118"
            y1={yOf(t)}
            y2={yOf(t)}
            strokeWidth={t === 0 ? 3 : 2}
            style={{ stroke: t === 0 ? 'var(--foreground)' : 'var(--muted)' }}
          />
          <text x="124" y={yOf(t) + 4} fontSize="12" style={{ fill: 'var(--muted)' }}>
            {t}°
          </text>
        </g>
      ))}
      {v.c !== null && (
        <path
          d={`M${TUBE_R + 4},${liquidTop} l-12,-7 v14 z`}
          style={{ fill: v.band.color, stroke: 'var(--foreground)', strokeWidth: 1.5 }}
          transform="translate(8 0)"
        />
      )}
    </svg>
  )
}

/** Stretched over a card so the whole card opens the sensor's Settings page (a heater's: Settings › Heater). */
function OpenSensor({ v, onOpen }: { v: SensorView; onOpen?: Opener }) {
  const { temperature, heater } = onOpen ?? {}
  const open = v.fromHeater ? heater : temperature && (() => temperature(v.id))
  if (!open) return null
  return (
    <button
      type="button"
      aria-label={`${v.name} settings`}
      onClick={open}
      className="absolute inset-0 z-10 rounded-[inherit]"
    />
  )
}

function ThermometerCard({ v, onOpen }: { v: SensorView; onOpen?: Opener }) {
  const id = useId().replace(/:/g, '')
  return (
    <Card className="relative h-full min-h-0 gap-0! p-0!">
      <OpenSensor v={v} onOpen={onOpen} />
      <Card.Header className="flex-row! items-center justify-between gap-2 px-5 py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <SensorIcon v={v} />
          <span className="truncate">{v.name}</span>
        </div>
        <Chip b={v.band} />
      </Card.Header>
      <Card.Content className="min-h-0 flex-1 items-center gap-4 px-4 pt-2 pb-4">
        {/* The number and degree sign are what centre over the tube; the C hangs off to the right. */}
        <div
          className="relative text-5xl leading-none font-semibold"
          style={{ color: v.band.color }}
        >
          {fmt(v.c)}°<span className="absolute bottom-0.5 left-full text-xl">C</span>
        </div>
        <div className="flex min-h-0 w-full flex-1 justify-center py-3">
          <ThermometerGauge v={v} id={id} />
        </div>
      </Card.Content>
    </Card>
  )
}

// Phone: a full-width row with a horizontal gradient scale and a marker.
function ScaleRow({ v, onOpen }: { v: SensorView; onOpen?: Opener }) {
  return (
    <Card className="relative shrink-0 gap-0! p-0!">
      <OpenSensor v={v} onOpen={onOpen} />
      <Card.Header className="flex-row! items-center justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <SensorIcon v={v} />
          <span className="truncate">{v.name}</span>
        </div>
        <Chip b={v.band} />
      </Card.Header>
      <Card.Content className="gap-3 px-4 pb-5">
        <div className="text-5xl leading-none font-semibold">
          {fmt(v.c)}
          <span className="text-muted text-2xl">°C</span>
        </div>
        <div className="relative pt-3">
          <div
            className="h-3 rounded-lg"
            style={{
              background:
                'linear-gradient(to right, #3b82f6 0%, #38bdf8 29%, #67e8f9 43%, var(--accent) 54%, var(--accent) 66%, var(--warning) 80%, var(--danger) 100%)',
            }}
          />
          {v.c !== null && (
            <div
              className="bg-foreground border-background absolute top-1 size-6 -translate-x-1/2 rounded-full border-4 transition-[left]"
              style={{ left: `${v.pct}%` }}
            />
          )}
          <div className="text-muted mt-2 flex justify-between text-[10px]">
            {[-20, -10, 0, 10, 20, 30, 40, 50].map((m) => (
              <span key={m}>{m}°</span>
            ))}
          </div>
        </div>
      </Card.Content>
    </Card>
  )
}

interface Opener {
  temperature?: (id: string) => void
  heater?: () => void
}

export interface TemperaturePageProps {
  /** Sensor ids the owner left off this page (Settings › Temperature page). */
  hidden?: readonly string[]
  /** A thermometer's tap: opens that sensor's Settings page. */
  onOpenTemperature?: (id: string) => void
  /** A heater's external probe's tap: opens Settings › Heater. */
  onOpenHeater?: () => void
}

/**
 * The van's probes (every one the Live van knows, with a heater's external probe while one is
 * fitted), but those the owner hid; a reading counts only while it is ok, and a
 * probe that is not reporting says so (Not reporting, Driver offline).
 */
export function TemperaturePage({
  hidden = NONE_HIDDEN,
  onOpenTemperature,
  onOpenHeater,
}: TemperaturePageProps) {
  const onOpen: Opener = { temperature: onOpenTemperature, heater: onOpenHeater }
  const isMobile = useIsMobile()
  const sensors = useLiveVan().instances.temperature
  const views = toViews(sensors.filter(({ id }) => !hidden.includes(id)))

  if (views.length === 0) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <ThermometerIcon aria-hidden="true" className="text-muted size-5" />
        <h2 className="text-lg font-semibold">No temperature sensors yet.</h2>
      </section>
    )
  }

  if (!isMobile) {
    return (
      <section
        className="grid h-full min-h-0 flex-1 gap-3 px-4 pb-4"
        style={{ gridTemplateColumns: `repeat(${views.length}, minmax(0, 1fr))` }}
      >
        {views.map((v) => (
          <ThermometerCard key={v.id} v={v} onOpen={onOpen} />
        ))}
      </section>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-16">
      {views.map((v) => (
        <ScaleRow key={v.id} v={v} onOpen={onOpen} />
      ))}
    </div>
  )
}
