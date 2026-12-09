// The Power page's Van orbs layout: the van is the hub, and each source and the loads is a round
// orb (a hollow ring, an accent arc for its share of the peak, the icon, the number, and its label
// inside the ring). Wires run from each orb into a port on the van's body; the van carries the
// charge, so there is no Battery orb.

import { motion } from 'motion/react'
import { CarBattery, Engine, Plug2, PlugZap, SolarPanel, type LucideIcon } from 'lucide-react'
import {
  formatPower,
  IDLE_W,
  shownSources,
  sourceOpener,
  starterGauge,
  type NodeId,
  type NotReportingSource,
  type PowerSnapshot,
} from '@renewvan/core/power'
import { RollingNumber, Value } from './PowerValue'
import { PortDomes, StarterText, VanCharge, VanHub, Wire } from './VanDiagram'
import { SourceTarget } from './SourceTarget'
import { VAN_FRAME, wirePath, type Point, type PortSide } from './vanGeometry'

const ICON: Partial<Record<NodeId, LucideIcon>> = {
  solar: SolarPanel,
  alternator: Engine,
  shore: PlugZap,
  loads: Plug2,
  acLoads: Plug2,
  dcLoads: Plug2,
}
/** The icon's size class, and raised for the phone card with the text (see `ORB_VALUE_COMPACT`). */
const ICON_SIZE = 'size-10'
const ICON_SIZE_COMPACT = 'size-16'

const ORB_VALUE = ['text-4xl', 'text-2xl'] as const
/**
 * The same, raised for a phone card, where the canvas is drawn at about a third of its size. The
 * largest that stay inside the ring (272 units across in the card, about 235 of them usable):
 * "1.85 kW" at this size is 171 units wide, and the widest label, "Alternator" at `text-4xl`, 151.
 */
const ORB_VALUE_COMPACT = ['text-6xl', 'text-3xl'] as const

/** Space between an outside label and the ring. */
const LABEL_GAP = 24

const W = VAN_FRAME.w
/** Empty space between the roof and the Solar orb above it. */
const SOLAR_GAP = 60
/** Empty space between the screen edge and an outer orb. */
const EDGE_GAP = 40

// On the Power page the van is where Van tiles draws it, in the same canvas (VAN_FRAME), so it has
// the same size and place in both layouts. The orbs are laid out around it and may paint outside
// the visible band. A phone card draws the van larger, centred on the same spot, to keep the focus.
//
//   Solar                    over the van
//   Alternator               Loads, or AC and DC loads, on the right; each wire runs to its own
//   Shore       [ VAN ]      port on the van's body
const VAN_Y = VAN_FRAME.van.y
/** The van art's width:height. */
const VAN_RATIO = 113.312 / 68.002
/** The bar, the watts line and the state line under the van (on the Power page only). */
const VAN_STACK_H = 100

interface Spot {
  /** Orb centre. */
  c: Point
  /** Port on the van the wire plugs into. */
  port: Point
  /** Which edge of the orb the wire leaves from. */
  side: PortSide
}

interface Geometry {
  /** Orb radius in canvas units. */
  r: number
  /** Height of the label drawn outside an orb (phone card only). */
  labelH: number
  /** The van's box. */
  van: { x: number; y: number; w: number; h: number }
  spots: Partial<Record<NodeId, Spot>>
  /** The van's side-port row, where a column's lone orb sits. */
  sideY: number
  /** The lower slot of a stacked pair: its label hangs below the ring. */
  slotDownY: number
}

/**
 * Each side column has up to two slots, `gap` apart, stacked about the figure's middle: halfway
 * between the top of the Solar orb and the bottom of the van and whatever `stackH` hangs under it.
 * A column with one orb puts it on the van's side-port row instead, level with its port. Alternator
 * and Shore fill the left column; Loads, or AC and DC loads, the right.
 */
function geometry(o: {
  r: number
  labelH: number
  vanW: number
  gap: number
  stackH: number
}): Geometry {
  const { r, gap } = o
  const van = { x: (W - o.vanW) / 2, y: VAN_Y, w: o.vanW, h: o.vanW / VAN_RATIO }
  const k = o.vanW / 113.312
  const at = (px: number, py: number): Point => ({ x: van.x + px * k, y: van.y + py * k })
  const solarY = van.y - (r + SOLAR_GAP)
  const columnY = (solarY - r + van.y + van.h + o.stackH) / 2
  const leftX = EDGE_GAP + r
  const rightX = W - EDGE_GAP - r
  const up = columnY - (r + gap / 2)
  const down = columnY + (r + gap / 2)
  const sideY = van.y + 30 * k
  return {
    r,
    labelH: o.labelH,
    van,
    sideY,
    slotDownY: down,
    spots: {
      solar: { c: { x: W / 2, y: solarY }, port: at(113.312 / 2, 1.25), side: 't' },
      alternator: { c: { x: leftX, y: up }, port: at(3.7, 26), side: 'l' },
      shore: { c: { x: leftX, y: down }, port: at(1.25, 55.3), side: 'l' },
      loads: { c: { x: rightX, y: sideY }, port: at(108.68, 34), side: 'r' },
      acLoads: { c: { x: rightX, y: up }, port: at(108.68, 30), side: 'r' },
      dcLoads: { c: { x: rightX, y: down }, port: at(108.68, 46), side: 'r' },
    },
  }
}

/** The Power page: orbs sized to stack in the band beside the van, its text stack under it. */
const PAGE = geometry({
  r: 115,
  labelH: 44,
  vanW: VAN_FRAME.van.w,
  gap: 50,
  stackH: VAN_STACK_H,
})
/**
 * The phone card: the charge sits under the canvas, not under the van, so the van and the orbs
 * grow into its room.
 */
const CARD = geometry({ r: 136, labelH: 44, vanW: 466, gap: 50, stackH: 0 })

// On the Power page the visible band is the tiles layout's, so the canvas scales to the screen the
// same way and the van comes out the same size. The orbs reach past it. A phone card fits the band
// to what it draws instead, so the card has no empty margin.
const VIEW_TOP = VAN_FRAME.top
const VIEW_H = VAN_FRAME.h

/**
 * Where the wire leaves the orb: the point of its ring nearest the van along its side. Solar's wire
 * leaves downward, below its label, so the label never sits on the dashes.
 */
function edge({ c, side }: Spot, r: number): Point {
  if (side === 'l') return { x: c.x + r, y: c.y }
  if (side === 'r') return { x: c.x - r, y: c.y }
  return { x: c.x, y: c.y + r }
}

function Orb({
  id,
  spot,
  label,
  watts,
  shown,
  peakW,
  note,
  notReporting,
  compact,
  g,
  onPress,
}: {
  id: NodeId
  spot: Spot
  label: string
  /** What the wire carries: drives the arc and the glow. */
  watts: number
  /** What the orb reads out (undefined = not published). */
  shown: number | undefined
  peakW: number
  /** A short line under the reading (the Alternator orb's starter battery). */
  note?: string
  /** A source the van has that is not reporting: muted, its state in place of the reading. */
  notReporting?: NotReportingSource
  /** Phone card: the text is raised, as the canvas is drawn at about a third of its size. */
  compact: boolean
  g: Geometry
  /** Opens the device behind the orb; absent, the orb is a readout. */
  onPress: (() => void) | undefined
}) {
  const { x, y } = spot.c
  const { r: R, labelH } = g
  const CIRC = 2 * Math.PI * R
  const p = formatPower(shown)
  const share = Math.min(1, Math.abs(watts) / peakW)
  const active = watts > IDLE_W
  const colour = notReporting ? 'var(--muted)' : 'var(--accent)'
  const isSource = id === 'solar' || id === 'alternator' || id === 'shore'
  const Icon = ICON[id]
  // On the Power page every orb carries its label inside the ring, above the icon. In a phone card
  // the ring is too small for it, so the label sits outside: above the ring, or below the lower
  // orb of a stacked pair.
  const inside = !compact
  const below = spot.c.y >= g.slotDownY
  return (
    <g
      data-testid={isSource ? `power-source-${id}` : undefined}
      data-state={isSource ? (notReporting?.state ?? 'reporting') : undefined}
      opacity={notReporting ? 0.6 : undefined}
    >
      <circle
        cx={x}
        cy={y}
        r={R}
        fill="var(--surface)"
        stroke={colour}
        strokeOpacity={0.25}
        strokeWidth={6}
      />
      {/* A source that is not reporting has no share: no arc, never a 0 W reading. */}
      {!notReporting && (
        <motion.circle
          cx={x}
          cy={y}
          r={R}
          fill="none"
          stroke={colour}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={CIRC}
          transform={`rotate(-90 ${x} ${y})`}
          initial={{ strokeDashoffset: CIRC }}
          animate={{ strokeDashoffset: CIRC * (1 - share) }}
          transition={{ type: 'spring', stiffness: 50, damping: 16 }}
          style={{ filter: active ? `drop-shadow(0 0 5px ${colour})` : 'none' }}
        />
      )}
      <foreignObject x={x - R} y={y - R} width={R * 2} height={R * 2}>
        <SourceTarget
          onPress={onPress}
          label={
            notReporting
              ? `${label}: ${notReporting.text}`
              : `${label}: ${p.value} ${p.unit}`.trim()
          }
          className="text-foreground flex size-full flex-col items-center justify-center rounded-full"
        >
          {inside && <div className="text-muted mb-3 text-2xl leading-none">{label}</div>}
          {Icon && (
            <Icon
              className={`${compact ? `${ICON_SIZE_COMPACT} mb-2` : `${ICON_SIZE} mb-3`}`}
              style={{ color: colour }}
            />
          )}
          {notReporting ? (
            <div className={`text-muted leading-none ${compact ? 'text-5xl' : 'text-3xl'}`}>
              {notReporting.text}
            </div>
          ) : (
            <Value
              sizeClass={compact ? ORB_VALUE_COMPACT : ORB_VALUE}
              value={<RollingNumber value={shown} />}
              unit={p.unit}
            />
          )}
          {note && (
            <div
              className={`text-muted mt-2 text-center ${compact ? 'px-8 text-3xl leading-tight' : 'text-lg'}`}
            >
              <StarterText sub={note} />
            </div>
          )}
        </SourceTarget>
      </foreignObject>
      {/* The label sits outside the ring, above it, or below it for the lower orb of a stacked
          pair, to leave the ring to the icon and number, in a phone card only. */}
      {!inside && (
        <foreignObject
          x={x - R}
          y={below ? y + R + LABEL_GAP : y - R - labelH - LABEL_GAP}
          width={R * 2}
          height={labelH}
        >
          <div
            className={`text-muted flex size-full justify-center leading-none ${compact ? 'text-4xl' : 'text-2xl'} ${below ? 'items-start' : 'items-end'}`}
          >
            {label}
          </div>
        </foreignObject>
      )}
    </g>
  )
}

const STARTER_R = 70
/** The starter battery as a small orb of its own, tied to the alternator (Power page only). */
function StarterOrb({
  starter,
  centre,
  targets,
  onPress,
}: {
  centre: Point
  /** The left-column orbs it is tied to (alternator, and shore when it shares the column). */
  targets: Point[]
  starter: NonNullable<PowerSnapshot['starter']>
  onPress?: () => void
}) {
  const colour = starter.low ? 'var(--danger)' : 'var(--accent)'
  const fill = starterGauge(starter.voltage)
  const { x, y } = centre
  const c = 2 * Math.PI * STARTER_R
  return (
    <g data-testid="power-starter-orb">
      {targets.map((t, i) => {
        const d = Math.hypot(t.x - x, t.y - y)
        const ux = (t.x - x) / d
        const uy = (t.y - y) / d
        return (
          <line
            key={i}
            x1={x + ux * STARTER_R}
            y1={y + uy * STARTER_R}
            x2={t.x - ux * PAGE.r}
            y2={t.y - uy * PAGE.r}
            stroke="var(--accent)"
            strokeOpacity={0.8}
            strokeWidth={5}
          />
        )
      })}
      <circle
        cx={x}
        cy={y}
        r={STARTER_R}
        fill="var(--surface)"
        stroke={colour}
        strokeOpacity={0.25}
        strokeWidth={6}
      />
      <motion.circle
        cx={x}
        cy={y}
        r={STARTER_R}
        fill="none"
        stroke={colour}
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={c}
        transform={`rotate(-90 ${x} ${y})`}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - fill) }}
        style={{ filter: `drop-shadow(0 0 5px ${colour})` }}
      />
      <foreignObject
        x={x - STARTER_R}
        y={y - STARTER_R}
        width={STARTER_R * 2}
        height={STARTER_R * 2}
      >
        <SourceTarget
          onPress={onPress}
          label={`Starter battery: ${starter.voltage.toFixed(1)} V`}
          className="text-foreground flex size-full flex-col items-center justify-center rounded-full"
        >
          <div className="text-muted text-lg leading-none">Starter</div>
          <CarBattery className="my-1 size-7" style={{ color: colour }} />
          <Value
            sizeClass={['text-2xl', 'text-base']}
            value={starter.voltage.toFixed(1)}
            unit="V"
          />
          {starter.low ? (
            <div className="text-base" style={{ color: colour }}>
              Low
            </div>
          ) : null}
        </SourceTarget>
      </foreignObject>
    </g>
  )
}

/** The orbs on the right: what the van feeds. One derived Loads, or AC and DC loads with an inverter. */
const LOAD_IDS = ['loads', 'acLoads', 'dcLoads'] as const
const isLoad = (id: NodeId) => (LOAD_IDS as readonly NodeId[]).includes(id)

export function VanOrbsLayout({
  flow,
  compact = false,
  onOpenInstance,
}: {
  flow: PowerSnapshot
  /** Phone card: raises the orbs' text, as the canvas is drawn at about a third of its size. */
  compact?: boolean
  /** Opens a source's device in Settings (its `instanceKey`); absent, the sources are readouts. */
  onOpenInstance?: (key: string) => void
}) {
  const g = compact ? CARD : PAGE
  const { r: R } = g
  // A source that is not reporting keeps its orb, muted, but has no wire and no port.
  const sources = shownSources(flow)
  const loads = LOAD_IDS.filter((id) => flow.nodes[id].present)
  const all: NodeId[] = [...sources, ...loads]
  const wired = all.filter((id) => flow.nodes[id].present)
  // What the wire carries: a load's is the flow into it, a source's is its own reading.
  const wattsOf = (id: NodeId) =>
    isLoad(id) ? (flow.edges.find((e) => e.to === id)?.watts ?? 0) : (flow.nodes[id].watts ?? 0)
  // A column with a single orb puts it on the side-port row; two stack about the column's centre.
  const starter = flow.starter
  // A phone card has no room for the starter's own orb: the alternator orb reads it out instead.
  const ownOrb = !compact && starter !== undefined && sources.includes('alternator')
  const leftCount = sources.filter((id) => id !== 'solar').length
  const spotOf = (id: NodeId): Spot => {
    const s = g.spots[id]!
    if (leftCount === 1 && (id === 'alternator' || id === 'shore')) {
      return { ...s, c: { ...s.c, y: g.sideY } }
    }
    // shore drops and alternator rises a little, to give the starter orb more room.
    if (ownOrb && id === 'shore') return { ...s, c: { ...s.c, y: s.c.y + 30 } }
    if (ownOrb && id === 'alternator') return { ...s, c: { ...s.c, y: s.c.y - 20 } }
    return s
  }
  // tucked into the notch between Alternator and Shore (30 units clear of each), or
  // left of a lone alternator. The canvas grows by the same on both sides, so the van stays centred.
  const altC = spotOf('alternator').c
  const shoreC = sources.includes('shore') && leftCount === 2 ? spotOf('shore').c : undefined
  const STARTER_GAP = 20
  const starterDy = 150
  const starterC: Point = shoreC
    ? {
        x: altC.x - Math.sqrt((R + STARTER_R + STARTER_GAP) ** 2 - starterDy ** 2),
        y: altC.y + starterDy,
      }
    : { x: altC.x - R - STARTER_GAP - STARTER_R, y: altC.y }
  const extra = ownOrb ? Math.max(0, STARTER_R - starterC.x + 20) : 0
  const vbX = -extra
  const vbW = W + 2 * extra
  // The card's band runs from the highest label to the lowest one, with a little air.
  const label = LABEL_GAP + g.labelH
  const reach = all.map((id) => {
    const { y } = spotOf(id).c
    return y >= g.slotDownY ? [y - R, y + R + label] : [y - R - label, y + R]
  })
  const vbTop = compact ? Math.min(...reach.map(([t]) => t)) - 10 : VIEW_TOP
  const vbH = compact
    ? Math.max(g.van.y + g.van.h, ...reach.map(([, b]) => b)) + 10 - vbTop
    : VIEW_H
  const viewBox = `${vbX} ${vbTop} ${vbW} ${vbH}`
  const canvas = (
    <div
      className={compact ? 'relative w-full' : 'relative h-full max-w-full'}
      style={{ aspectRatio: `${vbW} / ${vbH}` }}
    >
      <svg viewBox={viewBox} className="absolute inset-0 size-full overflow-visible">
        <g aria-hidden="true">
          {wired.map((id) => {
            const s = spotOf(id)
            return (
              <g key={id} data-testid={`power-wire-${id}`}>
                <Wire
                  // A card's orbs sit close to the van, so their wires bend more to read as curves.
                  d={wirePath(edge(s, R), s.port, s.side, isLoad(id), compact ? 1 : 0.5)}
                  watts={wattsOf(id)}
                  peakW={flow.peakW}
                />
              </g>
            )
          })}
        </g>
        {ownOrb && starter ? (
          <StarterOrb
            starter={starter}
            centre={starterC}
            targets={[altC]}
            onPress={sourceOpener(flow, 'alternator', onOpenInstance)}
          />
        ) : null}
        {all.map((id) => (
          <Orb
            key={id}
            id={id}
            spot={spotOf(id)}
            label={flow.nodes[id].label}
            watts={wattsOf(id)}
            shown={flow.nodes[id].watts}
            peakW={flow.peakW}
            // With the starter's own orb drawn, the alternator's line would only repeat it.
            note={id === 'alternator' && !ownOrb ? flow.nodes.alternator.sub : undefined}
            notReporting={flow.nodes[id].notReporting}
            compact={compact}
            g={g}
            onPress={sourceOpener(flow, id, onOpenInstance)}
          />
        ))}
      </svg>
      <VanHub
        flow={flow}
        onPress={sourceOpener(flow, 'battery', onOpenInstance)}
        left={`${((g.van.x - vbX) / vbW) * 100}%`}
        top={`${((g.van.y - vbTop) / vbH) * 100}%`}
        width={`${(g.van.w / vbW) * 100}%`}
        compact={compact}
        charge={!compact}
      />
      <PortDomes ports={wired.map(spotOf)} viewBox={viewBox} />
    </div>
  )
  // In a phone card the charge leaves the van for the bottom of the card, so the orbs get its room.
  if (compact) {
    return (
      <div data-testid="power-van-orbs" className="flex w-full flex-col items-center">
        {canvas}
        <VanCharge flow={flow} compact className="mt-4 w-1/2" />
      </div>
    )
  }
  return (
    <div
      data-testid="power-van-orbs"
      className={`flex min-h-0 flex-1 items-center justify-center ${
        flow.bmsAlert === undefined ? 'pb-16' : 'pb-24'
      }`}
    >
      {canvas}
    </div>
  )
}
