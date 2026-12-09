import { CarBattery, Engine, Plug, PlugZap, Sun, type LucideIcon } from 'lucide-react-native'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native'
import Svg, {
  Circle,
  ClipPath,
  Defs,
  FeGaussianBlur,
  Filter,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg'
import {
  VAN_SIDE_H,
  VAN_SIDE_PATH,
  VAN_SIDE_W,
  VAN_SILHOUETTE_PATH,
} from '@/components/art/vanPaths'
import { tabular } from '@/components/ui'
import {
  formatTimeToGo,
  BATTERY_STATE_LABEL,
  flowSeconds,
  formatPower,
  IDLE_W,
  inputWatts,
  PULSE_PAUSE_S,
  pulsePass,
  shownSources,
  starterGauge,
  type NodeId,
  type NotReportingSource,
  type PowerSnapshot,
} from '@renewvan/core/power'
import type { PowerLayout } from '@/preferences/preferences'
import { alpha, radius, useTheme } from '@/theme'

// The Power page's diagram as the dashboard draws it on a phone: solar, alternator and shore
// charger wired into the van, the van out to the loads, and the battery's charge inside and under
// the van. Two layouts, the owner's choice in Settings, as on the dashboard: Van tiles (dashboard
// `components/power/VanTilesLayout.tsx`, boxed readings) and Van orbs (`VanOrbsLayout.tsx`, round
// ones with an arc for each one's share of the peak). The van is the same size and in the same
// place in both. The geometry is the dashboard's own 1200-unit frame, scaled to the card's width.

const FRAME_W = 1200
const FRAME_TOP = -10
const FRAME_H = 570
const VAN = { x: 410, y: 290.3, w: 380 }
const K = VAN.w / VAN_SIDE_W
// Wide enough for "Shore power" and the Alternator's starter line each on one line.
const TILE_W = 330
const TILE_H = 210
const SOLAR_W = 320

type Side = 'l' | 'r' | 't'
interface Point {
  x: number
  y: number
}
interface Anchor {
  /** Where the wire meets the van. */
  port: Point
  /** Where the wire meets the tile. */
  end: Point
  side: Side
  /** The tile's box. */
  box: { x: number; y: number; w: number }
}

const onVan = (px: number, py: number): Point => ({ x: VAN.x + px * K, y: VAN.y + py * K })

const ANCHORS: Record<'solar' | 'alternator' | 'shore' | 'loads', Anchor> = {
  solar: {
    port: onVan(VAN_SIDE_W / 2, 1.25),
    end: { x: VAN.x + VAN.w / 2, y: 20 + TILE_H },
    side: 't',
    box: { x: VAN.x + VAN.w / 2 - SOLAR_W / 2, y: 20, w: SOLAR_W },
  },
  alternator: {
    port: onVan(3.7, 26),
    end: { x: 30 + TILE_W, y: 150 },
    side: 'l',
    box: { x: 30, y: 150 - TILE_H / 2, w: TILE_W },
  },
  shore: {
    port: onVan(1.25, 55.3),
    end: { x: 30 + TILE_W, y: 470 },
    side: 'l',
    box: { x: 30, y: 470 - TILE_H / 2, w: TILE_W },
  },
  loads: {
    port: onVan(108.68, 34),
    end: { x: FRAME_W - 30 - TILE_W, y: 150 },
    side: 'r',
    box: { x: FRAME_W - 30 - TILE_W, y: 150 - TILE_H / 2, w: TILE_W },
  },
}

type NodeKey = keyof typeof ANCHORS

// Van orbs, in one of two geometries: the Energy tab's, with the van where Van tiles has it, and
// a Home card's, where the van and the orbs are larger and the frame fits what it draws (the
// dashboard's phone card, `VanOrbsLayout.tsx`). Each side column holds up to two orbs, stacked
// about the figure's vertical centre; a column with one puts it level with the van's side port.
const ORB_R = 115
/** The orbs reach lower than the tiles, and the lower one's label sits under it. */
const ORBS_FRAME_H = 640
const ORB_EDGE_GAP = 40
/** Space between an orb's ring and the label outside it. */
const ORB_LABEL_GAP = 24
/** The orb label's line height, in points. */
const ORB_LABEL_H = 16

interface Spot {
  /** Orb centre. */
  c: Point
  /** Port on the van the wire plugs into. */
  port: Point
  /** Which edge of the orb the wire leaves from. */
  side: Side
}

interface OrbGeometry {
  r: number
  /** The van's box. */
  van: { x: number; y: number; w: number }
  spots: Record<NodeKey, Spot>
  /** The van's side-port row, where a column's lone orb sits. */
  sideY: number
  /** The lower slot of a stacked pair: its label hangs below the ring. */
  slotDownY: number
}

/**
 * Orbs of radius `r` round a van `vanW` wide, centred where Van tiles has it. A stacked pair is
 * `gap` apart, centred halfway between the top of the Solar orb and the bottom of the van plus
 * `stackH` (the room the Energy tab once kept for the charge under it).
 */
function orbGeometry({
  r,
  vanW,
  gap,
  stackH,
}: {
  r: number
  vanW: number
  gap: number
  stackH: number
}): OrbGeometry {
  const van = { x: (FRAME_W - vanW) / 2, y: VAN.y, w: vanW }
  const k = vanW / VAN_SIDE_W
  const at = (px: number, py: number): Point => ({ x: van.x + px * k, y: van.y + py * k })
  const solarY = van.y - (r + 60)
  const columnY = (solarY - r + van.y + (vanW * VAN_SIDE_H) / VAN_SIDE_W + stackH) / 2
  const up = columnY - (r + gap / 2)
  const down = columnY + (r + gap / 2)
  const sideY = van.y + 30 * k
  const leftX = ORB_EDGE_GAP + r
  return {
    r,
    van,
    sideY,
    slotDownY: down,
    spots: {
      solar: { c: { x: FRAME_W / 2, y: solarY }, port: at(VAN_SIDE_W / 2, 1.25), side: 't' },
      alternator: { c: { x: leftX, y: up }, port: at(3.7, 26), side: 'l' },
      shore: { c: { x: leftX, y: down }, port: at(1.25, 55.3), side: 'l' },
      loads: { c: { x: FRAME_W - leftX, y: sideY }, port: at(108.68, 34), side: 'r' },
    },
  }
}

const PAGE_ORBS = orbGeometry({ r: ORB_R, vanW: VAN.w, gap: 50, stackH: 100 })
const CARD_ORBS = orbGeometry({ r: 146, vanW: 430, gap: 50, stackH: 0 })

// The starter battery, as on the dashboard (Van orbs, `VanOrbsLayout.tsx`): a small orb tucked
// against the alternator's, with Alternator raised and Shore lowered to make room for it. The
// frame grows equally on both sides to hold it, so the van stays centred.
const STARTER_R = 70
const STARTER_CIRC = 2 * Math.PI * STARTER_R
const STARTER_GAP = 20
/** How far below the alternator's centre the starter orb's centre sits. */
const STARTER_DY = 150
const ALT_RISE = 20
const SHORE_DROP = 30
/** Where the starter orb sits for an alternator orb at `alt`, with room round it for the canvas. */
function starterAt(alt: Point): { c: Point; extra: number } {
  const c = {
    x: alt.x - Math.sqrt((ORB_R + STARTER_R + STARTER_GAP) ** 2 - STARTER_DY ** 2),
    y: alt.y + STARTER_DY,
  }
  return { c, extra: Math.max(0, STARTER_R - c.x + 20) }
}

/** Where the wire leaves the orb: the point of its ring nearest the van along its side. */
function orbEdge({ c, side }: Spot, r: number): Point {
  if (side === 'l') return { x: c.x + r, y: c.y }
  if (side === 'r') return { x: c.x - r, y: c.y }
  return { x: c.x, y: c.y + r }
}

// Memoised: an icon's props never change, so a new reading never redraws its SVG.
const ICONS: Record<NodeKey, LucideIcon> = {
  solar: memo(Sun) as unknown as LucideIcon,
  alternator: memo(Engine) as unknown as LucideIcon,
  shore: memo(PlugZap) as unknown as LucideIcon,
  loads: memo(Plug) as unknown as LucideIcon,
}

/**
 * A wire between a tile and the van's port: an S-curve, leaving each end square to its edge. `bend`
 * is how far along the gap its control points reach: 0.5 meets in the middle, 1 makes a fuller S.
 */
function wirePath(a: Point, b: Point, side: Side, bend = 0.5): string {
  const cy = (b.y - a.y) * bend
  const cx = (b.x - a.x) * bend
  return side === 't'
    ? `M${a.x} ${a.y} C ${a.x} ${a.y + cy}, ${b.x} ${b.y - cy}, ${b.x} ${b.y}`
    : `M${a.x} ${a.y} C ${a.x + cx} ${a.y}, ${b.x - cx} ${b.y}, ${b.x} ${b.y}`
}

const DOME_R = 9

/** A semicircle on the van's outline at a port, bulging away from the van (the dashboard's). */
function domePath({ x, y }: Point, side: Side): string {
  if (side === 'l') return `M${x} ${y - DOME_R} A${DOME_R} ${DOME_R} 0 0 0 ${x} ${y + DOME_R} Z`
  if (side === 'r') return `M${x} ${y - DOME_R} A${DOME_R} ${DOME_R} 0 0 1 ${x} ${y + DOME_R} Z`
  return `M${x - DOME_R} ${y} A${DOME_R} ${DOME_R} 0 0 1 ${x + DOME_R} ${y} Z`
}

const AnimatedPath = Animated.createAnimatedComponent(Path)
const AnimatedRect = Animated.createAnimatedComponent(Rect)

/** One dash and one gap: the distance the dashes travel per loop, so the loop has no seam. */
const DASH_PERIOD = 24

/**
 * The moving dashes on a live wire, as the dashboard draws them: they run along the wire in the
 * direction the power flows, faster the larger this wire's share of the peak. The wire's path is
 * drawn from where the power comes from to where it goes, so a falling dash offset moves them
 * forward. With the phone's "remove animations" setting on, the dashes are drawn but stand still.
 */
function FlowDashes({
  d,
  color,
  duration,
  still,
}: {
  d: string
  color: string
  /** Milliseconds for the dashes to advance one period (`dashDuration`). */
  duration: number
  still: boolean
}) {
  const [offset] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (still) return
    offset.setValue(0)
    const loop = Animated.loop(
      Animated.timing(offset, {
        toValue: -DASH_PERIOD,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [offset, duration, still])
  const dashes = {
    d,
    fill: 'none',
    stroke: color,
    strokeLinecap: 'round' as const,
    strokeDasharray: [3, DASH_PERIOD - 3],
    strokeDashoffset: offset,
  }
  return (
    <>
      {/* The dashboard's `drop-shadow(0 0 5px accent)`: a blurred copy under the dashes. */}
      <AnimatedPath {...dashes} strokeWidth={6} filter="url(#wire-glow)" />
      <AnimatedPath {...dashes} strokeWidth={6} />
    </>
  )
}

/**
 * The dash loop's period in steps of a quarter faster or slower: a reading that wanders by a few
 * watts must neither restart the loop nor redraw the wire, and a step that small is not seen.
 */
const DASH_STEP = Math.log(1.25)
function dashDuration(seconds: number): number {
  const ms = Math.max(100, seconds * 1000)
  return Math.round(100 * Math.exp(Math.round(Math.log(ms / 100) / DASH_STEP) * DASH_STEP))
}

/**
 * One wire: the grey line, and the moving dashes while power runs on it. Memoised, so a new
 * reading redraws a wire only when its speed (to a tenth of a second) or its on/off state changes.
 */
const Wire = memo(function Wire({
  id,
  d,
  active,
  duration,
  still,
}: {
  id: NodeKey
  d: string
  active: boolean
  duration: number
  still: boolean
}) {
  const { colors } = useTheme()
  return (
    <G testID={`power-wire-${id}`}>
      <Path d={d} fill="none" stroke={colors.border} strokeWidth={4} strokeLinecap="round" />
      {active && <FlowDashes d={d} color={colors.accent} duration={duration} still={still} />}
    </G>
  )
})

/** Whether the phone asks apps to keep still (Settings › Accessibility › Remove animations). */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    let live = true
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live) setReduce(on)
    })
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    return () => {
      live = false
      subscription.remove()
    }
  }, [])
  return reduce
}

/** Share of one band loop spent travelling; the rest is the pause before the next pass. */
const PASS_SHARE = 0.6
const TOP = 1.25
const BOTTOM = 66.752

/** Room around the van's artwork for its glow, in the artwork's own units. */
const GLOW_PAD = 14
const SIDE_BOX = `${-GLOW_PAD} ${-GLOW_PAD} ${VAN_SIDE_W + 2 * GLOW_PAD} ${VAN_SIDE_H + 2 * GLOW_PAD}`

/**
 * The van as the dashboard draws it (`power/VanArt.tsx`): filled from the bottom to the battery's
 * state of charge, danger at 20% and below. While power flows in, a soft band rises through the
 * fill and the whole van glows; the outline's tight halo is dark theme only.
 */
const VanArt = memo(function VanArt({
  soc,
  width,
  powered,
  pulseS,
  still,
}: {
  soc: number | undefined
  width: number
  /** Power is coming in (solar, alternator, shore), not just a positive net. */
  powered: boolean
  /** Seconds one charging band takes to rise through the van. */
  pulseS: number
  still: boolean
}) {
  const { colors, isDark } = useTheme()
  const low = soc !== undefined && soc <= 20
  const colour = low ? colors.danger : colors.accent
  const level = (BOTTOM - TOP) * Math.min(1, Math.max(0, (soc ?? 0) / 100))
  const bandH = (BOTTOM - TOP) * 0.2
  const known = soc !== undefined
  const [t] = useState(() => new Animated.Value(0))
  const charging = powered && !still
  // Where the band is in its loop (0–1), kept across a change of pace: a new reading that speeds
  // the band up or slows it down carries on from here instead of restarting from the bottom.
  const at = useRef(0)
  useEffect(() => {
    if (!charging) return
    let live = true
    const run = (from: number) => {
      t.setValue(from)
      Animated.timing(t, {
        toValue: 1,
        duration: (1 - from) * (pulseS + PULSE_PAUSE_S) * 1000,
        easing: Easing.linear,
        // `y` is an SVG attribute, not a style: it cannot run on the native driver.
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished && live) run(0)
      })
    }
    run(at.current)
    return () => {
      live = false
      t.stopAnimation((value) => {
        at.current = value
      })
    }
  }, [t, charging, pulseS])
  // The band's pass is a fixed share of the loop at any pace, so a change of pace never moves it.
  const bandY = t.interpolate({
    inputRange: [0, PASS_SHARE, 1],
    outputRange: [BOTTOM, TOP - bandH, TOP - bandH],
  })
  const px = (width * (VAN_SIDE_W + 2 * GLOW_PAD)) / VAN_SIDE_W
  const pad = (width * GLOW_PAD) / VAN_SIDE_W
  const fill = alpha(colour, isDark ? 0.35 : 0.16)
  return (
    <View style={{ width, height: (width * VAN_SIDE_H) / VAN_SIDE_W }}>
      <Svg
        width={px}
        height={(px * (VAN_SIDE_H + 2 * GLOW_PAD)) / (VAN_SIDE_W + 2 * GLOW_PAD)}
        viewBox={SIDE_BOX}
        style={{ position: 'absolute', left: -pad, top: -pad }}
      >
        <Defs>
          <ClipPath id="van-body">
            <Path d={VAN_SILHOUETTE_PATH} />
          </ClipPath>
          <ClipPath id="van-fill">
            <Rect x={0} y={BOTTOM - level} width={VAN_SIDE_W} height={level} />
          </ClipPath>
          <LinearGradient id="van-glow" x1="0" x2="0" y1="1" y2="0">
            <Stop offset="0" stopColor={colour} stopOpacity={0} />
            <Stop offset="1" stopColor={colour} stopOpacity={1} />
          </LinearGradient>
          <Filter id="van-shadow" filterUnits="userSpaceOnUse" {...SIDE_REGION}>
            <FeGaussianBlur stdDeviation={4} />
          </Filter>
          <Filter id="van-halo-wide" filterUnits="userSpaceOnUse" {...SIDE_REGION}>
            <FeGaussianBlur stdDeviation={1.2} />
          </Filter>
          <Filter id="van-halo-tight" filterUnits="userSpaceOnUse" {...SIDE_REGION}>
            <FeGaussianBlur stdDeviation={0.5} />
          </Filter>
        </Defs>
        {powered && (
          // The tile's glow, traced round the van: the fill and the outline, blurred.
          <G opacity={0.45} filter="url(#van-shadow)">
            <G clipPath="url(#van-body)">
              <Rect x={0} y={BOTTOM - level} width={VAN_SIDE_W} height={level} fill={fill} />
            </G>
            <Path
              d={VAN_SIDE_PATH}
              fill="none"
              stroke={colour}
              strokeWidth={1.3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </G>
        )}
        <G clipPath="url(#van-body)">
          <Rect
            x={0}
            y={0}
            width={VAN_SIDE_W}
            height={VAN_SIDE_H}
            fill={isDark ? colors.surface : 'none'}
          />
          <Rect x={0} y={BOTTOM - level} width={VAN_SIDE_W} height={level} fill={fill} />
          {charging && (
            <G clipPath="url(#van-fill)">
              <AnimatedRect
                x={0}
                y={bandY}
                width={VAN_SIDE_W}
                height={bandH}
                fill="url(#van-glow)"
                opacity={0.55}
              />
            </G>
          )}
        </G>
        {isDark && known && (
          <>
            <Path
              d={VAN_SIDE_PATH}
              fill="none"
              stroke={colour}
              strokeWidth={1.3}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={powered ? 1 : 0.7}
              filter="url(#van-halo-tight)"
            />
            {powered && (
              <Path
                d={VAN_SIDE_PATH}
                fill="none"
                stroke={colour}
                strokeWidth={1.3}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#van-halo-wide)"
              />
            )}
          </>
        )}
        <Path
          d={VAN_SIDE_PATH}
          fill="none"
          stroke={colour}
          strokeWidth={1.3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  )
})

const SIDE_REGION = {
  x: -GLOW_PAD,
  y: -GLOW_PAD,
  width: VAN_SIDE_W + 2 * GLOW_PAD,
  height: VAN_SIDE_H + 2 * GLOW_PAD,
}

const GRIDLINES = [25, 50, 75]

/** The charge bar under the van, in the style of the Tanks tab's level bar. */
const ChargeBar = memo(function ChargeBar({ soc }: { soc: number | undefined }) {
  const { colors } = useTheme()
  const pct = Math.max(0, Math.min(100, soc ?? 0))
  const low = soc !== undefined && soc <= 20
  return (
    <View
      style={[styles.bar, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
    >
      <View
        style={[
          styles.barFill,
          { width: `${pct}%`, backgroundColor: low ? colors.danger : colors.accent },
        ]}
      />
      {GRIDLINES.map((mark) => (
        <View
          key={mark}
          style={[
            styles.barLine,
            { left: `${mark}%`, backgroundColor: alpha(colors.foreground, 0.35) },
          ]}
        />
      ))}
    </View>
  )
})

/** An orb's ring, filled clockwise from the top with `share` (0–1) of the peak. */
const OrbRing = memo(function OrbRing({
  x,
  y,
  r,
  share,
  active,
  muted = false,
}: {
  x: number
  y: number
  r: number
  share: number
  active: boolean
  /** A source that is not reporting: a muted ring with no arc. */
  muted?: boolean
}) {
  const { colors } = useTheme()
  const circ = 2 * Math.PI * r
  const arc = {
    cx: x,
    cy: y,
    r,
    fill: 'none',
    stroke: colors.accent,
    strokeLinecap: 'round' as const,
    strokeDasharray: `${circ * share} ${circ}`,
    transform: `rotate(-90 ${x} ${y})`,
  }
  return (
    <G>
      <Circle
        cx={x}
        cy={y}
        r={r}
        fill={colors.surface}
        stroke={muted ? colors.muted : colors.accent}
        strokeOpacity={0.25}
        strokeWidth={6}
        opacity={muted ? 0.6 : 1}
      />
      {share > 0 && active && <Circle {...arc} strokeWidth={7} filter="url(#wire-glow)" />}
      {share > 0 && <Circle {...arc} strokeWidth={7} />}
    </G>
  )
})

interface ReadoutProps {
  id: NodeKey
  label: string
  /** `formatPower`'s parts: the readout redraws only when what it shows changes. */
  value: string
  unit: string
  scale: number
  /** A source the van has that is not reporting: muted, its state in place of the reading. */
  notReporting?: NotReportingSource
}

/** An orb's icon, reading and label, over its ring; centred on (`x`, `y`) in the frame. */
const OrbReadout = memo(function OrbReadout({
  id,
  label,
  value,
  unit,
  x,
  y,
  r,
  frameTop,
  scale,
  labelAbove,
  below,
  notReporting,
  note,
}: ReadoutProps & {
  x: number
  y: number
  r: number
  /** The frame's top edge, in its units. */
  frameTop: number
  labelAbove: boolean
  /** The lower orb of a stacked pair: its label hangs under it. */
  below: boolean
  /** A line under the reading (the Alternator orb's starter battery, in a Home card). */
  note?: string
}) {
  const { colors } = useTheme()
  const Icon = ICONS[id]
  const size = r * 2 * scale
  const left = (x - r) * scale
  const top = (y - r - frameTop) * scale
  // The label sits outside the ring: above the Solar orb in a card, which leaves room for it
  // under its title, and left of it elsewhere; under the lower orb of a stacked pair, above any
  // other.
  const beside = id === 'solar' && !labelAbove
  const labelGap = ORB_LABEL_GAP * scale
  return (
    <View
      accessible
      accessibilityLabel={readoutLabel(label, value, unit, notReporting)}
      style={{
        position: 'absolute',
        left,
        top,
        width: size,
        height: size,
        opacity: notReporting ? 0.6 : 1,
      }}
    >
      <View style={styles.orb}>
        <Icon size={15} color={notReporting ? colors.muted : colors.accent} />
        {notReporting ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.sourceState, { color: colors.muted }]}
          >
            {notReporting.text}
          </Text>
        ) : (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.orbValue, { color: colors.foreground }]}
          >
            {value}
            <Text style={[styles.tileUnit, { color: colors.accent }]}> {unit}</Text>
          </Text>
        )}
        {note ? <TileNote note={note} /> : null}
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.orbLabel,
          { color: colors.muted },
          beside
            ? { right: size + labelGap, top: size / 2 - 8, textAlign: 'right' }
            : below
              ? { top: size + labelGap / 2, left: -20, right: -20 }
              : { bottom: size + labelGap / 2, left: -20, right: -20 },
        ]}
      >
        {label}
      </Text>
    </View>
  )
})

/** The starter battery's orb: its ring a rough 11-14.4 V gauge, a line to the alternator's orb. */
const StarterRing = memo(function StarterRing({
  c,
  alt,
  volts,
  low,
}: {
  c: Point
  alt: Point
  volts: number
  low: boolean
}) {
  const { colors } = useTheme()
  const colour = low ? colors.danger : colors.accent
  const share = starterGauge(volts)
  const d = Math.hypot(alt.x - c.x, alt.y - c.y)
  const ux = (alt.x - c.x) / d
  const uy = (alt.y - c.y) / d
  return (
    <G>
      <Path
        d={`M${c.x + ux * STARTER_R} ${c.y + uy * STARTER_R} L${alt.x - ux * ORB_R} ${alt.y - uy * ORB_R}`}
        stroke={colors.accent}
        strokeOpacity={0.8}
        strokeWidth={5}
      />
      <Circle
        cx={c.x}
        cy={c.y}
        r={STARTER_R}
        fill={colors.surface}
        stroke={colour}
        strokeOpacity={0.25}
        strokeWidth={6}
      />
      <Circle
        cx={c.x}
        cy={c.y}
        r={STARTER_R}
        fill="none"
        stroke={colour}
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={`${STARTER_CIRC * share} ${STARTER_CIRC}`}
        transform={`rotate(-90 ${c.x} ${c.y})`}
      />
    </G>
  )
})

/** The starter orb's icon and voltage over its ring (centred on `c`, in the frame's units). */
const StarterReadout = memo(function StarterReadout({
  c,
  volts,
  low,
  scale,
}: {
  c: Point
  volts: number
  low: boolean
  scale: number
}) {
  const { colors } = useTheme()
  const size = STARTER_R * 2 * scale
  const text = volts.toFixed(1)
  return (
    <View
      accessible
      accessibilityLabel={`Starter battery: ${text} V${low ? ', low' : ''}`}
      style={{
        position: 'absolute',
        left: (c.x - STARTER_R) * scale,
        top: (c.y - STARTER_R - FRAME_TOP) * scale,
        width: size,
        height: size,
      }}
    >
      <View style={styles.orb}>
        <CarBattery size={12} color={low ? colors.danger : colors.accent} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.orbValue, { color: low ? colors.danger : colors.foreground }]}
        >
          {text}
          <Text style={[styles.tileUnit, { color: colors.accent }]}> V</Text>
        </Text>
      </View>
    </View>
  )
})

/** A boxed reading (Van tiles), outlined in the accent while power runs through it. */
const Tile = memo(function Tile({
  id,
  label,
  value,
  unit,
  active,
  scale,
  notReporting,
  note,
}: ReadoutProps & {
  active: boolean
  /** A line under the reading (the Alternator tile's starter battery). */
  note?: string
}) {
  const { colors } = useTheme()
  const a = ANCHORS[id]
  const Icon = ICONS[id]
  return (
    <View
      accessible
      accessibilityLabel={readoutLabel(label, value, unit, notReporting)}
      style={[
        styles.tile,
        {
          left: a.box.x * scale,
          top: (a.box.y - FRAME_TOP) * scale,
          width: a.box.w * scale,
          height: TILE_H * scale,
          backgroundColor: colors.surface,
          borderColor: active ? colors.accent : colors.border,
        },
        active && { elevation: 6, shadowColor: colors.accent },
        notReporting && { opacity: 0.6 },
      ]}
    >
      <View style={styles.tileLabel}>
        <Icon size={12} color={colors.muted} />
        <Text
          // One word stays on one line and shrinks to fit; it is never broken mid-word.
          numberOfLines={label.includes(' ') ? 2 : 1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[styles.tileName, { color: colors.muted }]}
        >
          {label}
        </Text>
      </View>
      {notReporting ? (
        <Text numberOfLines={1} style={[styles.sourceState, { color: colors.muted }]}>
          {notReporting.text}
        </Text>
      ) : (
        <Text style={[styles.tileValue, { color: colors.foreground }]}>
          {value}
          <Text style={[styles.tileUnit, { color: colors.accent }]}> {unit}</Text>
        </Text>
      )}
      {note ? <TileNote note={note} /> : null}
    </View>
  )
})

/**
 * The Alternator tile's starter line, on one line (it shrinks to fit): the words muted, the voltage
 * in the foreground like the tile's own reading, its unit in the accent.
 */
function TileNote({ note }: { note: string }) {
  const { colors } = useTheme()
  const match = /^(.*?)(\d+(?:\.\d+)?)( V)$/.exec(note)
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      style={[styles.tileNote, { color: colors.muted }]}
    >
      {match ? (
        <>
          {match[1]}
          <Text style={{ color: colors.foreground }}>{match[2]}</Text>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>{match[3]}</Text>
        </>
      ) : (
        note
      )}
    </Text>
  )
}

/** A reading as a screen reader says it: its watts, or its state while it is not reporting. */
function readoutLabel(
  label: string,
  value: string,
  unit: string,
  notReporting: NotReportingSource | undefined,
): string {
  return notReporting ? `${label}: ${notReporting.text}` : `${label}: ${value} ${unit}`.trim()
}

/**
 * The power-flow diagram and the battery readout under it, in the layout chosen in Settings. Draws
 * nothing until it knows its width.
 */
export function PowerFlow({
  flow,
  layout = 'van-tiles',
  card = false,
}: {
  flow: PowerSnapshot
  layout?: PowerLayout
  /**
   * In a card on the Start tab, Van orbs draw larger round a larger van, in a frame that fits them,
   * with the Solar label above its orb and the starter battery as a line in the Alternator orb.
   */
  card?: boolean
}) {
  const { colors } = useTheme()
  const [width, setWidth] = useState(0)
  const orbs = layout === 'van-orbs'
  const g = card ? CARD_ORBS : PAGE_ORBS
  const reduceMotion = useReduceMotion()
  // A source that is not reporting keeps its tile or orb, muted, but has no wire and no port.
  const sources = shownSources(flow)
  const all = [...sources, 'loads'] as const
  const wired = all.filter((id) => flow.nodes[id].present)
  const out = flow.edges.find((e) => e.to === 'loads')?.watts ?? 0
  const wattsOf = (id: NodeId) => (id === 'loads' ? out : (flow.nodes[id].watts ?? 0))
  const batteryW = flow.nodes.battery.watts
  const battery = formatPower(batteryW === undefined ? undefined : Math.abs(batteryW))
  const togo = flow.timeToGoS === undefined ? undefined : formatTimeToGo(flow.timeToGoS)
  // To the percent shown: the van's fill and the bar redraw only when the figure does.
  const soc = flow.soc === undefined ? undefined : Math.round(flow.soc)
  const charging = flow.batteryState !== 'unknown' && inputWatts(flow) > IDLE_W
  // A left column with a single orb puts it level with the van's side port.
  const leftCount = sources.filter((id) => id !== 'solar').length
  const starter = flow.starter
  // A card has no room for the starter's own orb: the Alternator orb reads it out instead.
  const ownOrb = orbs && !card && starter !== undefined && sources.includes('alternator')
  const spotOf = (id: NodeKey): Spot => {
    const spot = g.spots[id]
    if (leftCount === 1 && (id === 'alternator' || id === 'shore')) {
      return { ...spot, c: { ...spot.c, y: g.sideY } }
    }
    // Shore drops and Alternator rises, to leave room for the starter orb between them.
    if (ownOrb && id === 'shore') return { ...spot, c: { ...spot.c, y: spot.c.y + SHORE_DROP } }
    if (ownOrb && id === 'alternator') return { ...spot, c: { ...spot.c, y: spot.c.y - ALT_RISE } }
    return spot
  }
  const altC = spotOf('alternator').c
  // With shore in the column the starter orb tucks into the notch; alone, it sits left of Alternator.
  const starterC =
    leftCount === 2
      ? starterAt(altC)
      : {
          c: { x: altC.x - ORB_R - STARTER_GAP - STARTER_R, y: altC.y },
          extra: Math.max(0, STARTER_R - (altC.x - ORB_R - STARTER_GAP - STARTER_R) + 20),
        }
  const extra = ownOrb ? starterC.extra : 0
  const frameW = FRAME_W + 2 * extra
  const scale = width / frameW
  // A card's frame runs from the highest orb label to the lowest, with a little air; the label's
  // line is in points, so in frame units it depends on the scale.
  const label = ORB_LABEL_GAP / 2 + (scale > 0 ? ORB_LABEL_H / scale : 0)
  const reach = all.map((id) => {
    const { y } = spotOf(id).c
    return y >= g.slotDownY ? [y - g.r, y + g.r + label] : [y - g.r - label, y + g.r]
  })
  const fit = orbs && card
  const frameTop = fit ? Math.min(...reach.map(([t]) => t)) - 10 : FRAME_TOP
  const frameH = fit
    ? Math.max(g.van.y + (g.van.w * VAN_SIDE_H) / VAN_SIDE_W, ...reach.map(([, b]) => b)) +
      10 -
      frameTop
    : orbs
      ? ORBS_FRAME_H
      : FRAME_H
  const van = orbs ? g.van : VAN
  /** The wire between a reading and the van, drawn in the direction the power runs. */
  const wireOf = (id: NodeKey): string => {
    const port = orbs ? spotOf(id).port : ANCHORS[id].port
    const side = ANCHORS[id].side
    const end = orbs ? orbEdge(spotOf(id), g.r) : ANCHORS[id].end
    // A card's orbs sit close to the van, so their wires bend more to read as curves.
    const bend = fit ? 1 : 0.5
    return id === 'loads' ? wirePath(port, end, side, bend) : wirePath(end, port, side, bend)
  }

  // The wires and rings, redrawn only when one of them changes: what each draws, as one key.
  const wires = wired.map((id) => {
    const active = wattsOf(id) > IDLE_W
    return {
      id,
      d: wireOf(id),
      active,
      // Unused while idle: a constant keeps an idle wire from redrawing.
      duration: active ? dashDuration(flowSeconds(wattsOf(id), flow.peakW) / 6) : 0,
      ...spotOf(id).c,
      // The ring fills clockwise from the top with this reading's share of the peak, to a
      // percent: finer than that is invisible, and would redraw the ring every reading.
      share: Math.round(Math.min(1, Math.abs(wattsOf(id)) / flow.peakW) * 100) / 100,
    }
  })
  // The orbs of the sources that are not reporting: a muted ring each, no wire and no arc.
  const muted = all.filter((id) => !flow.nodes[id].present).map((id) => ({ id, ...spotOf(id).c }))
  const wiresKey = JSON.stringify([
    wires,
    muted,
    ownOrb && starter ? [starter.voltage, starter.low, starterC.c, altC, extra] : null,
  ])
  const wireLayer = useMemo(
    () => (
      <Svg
        width={width}
        height={frameH * scale}
        viewBox={`${-extra} ${frameTop} ${frameW} ${frameH}`}
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <Filter
            id="wire-glow"
            filterUnits="userSpaceOnUse"
            x={-extra}
            y={frameTop}
            width={frameW}
            height={frameH}
          >
            <FeGaussianBlur stdDeviation={2.5} />
          </Filter>
        </Defs>
        {wires.map(({ id, d, active, duration }) => (
          <Wire key={id} id={id} d={d} active={active} duration={duration} still={reduceMotion} />
        ))}
        {orbs &&
          wires.map(({ id, x, y, share, active }) => (
            <OrbRing key={id} x={x} y={y} r={g.r} share={share} active={active} />
          ))}
        {ownOrb && starter && (
          <StarterRing c={starterC.c} alt={altC} volts={starter.voltage} low={starter.low} />
        )}
        {orbs &&
          muted.map(({ id, x, y }) => (
            <OrbRing key={id} x={x} y={y} r={g.r} share={0} active={false} muted />
          ))}
      </Svg>
    ),
    // `wires` is read through its key: a new array with the same contents draws the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wiresKey, width, frameTop, frameH, scale, orbs, g.r, reduceMotion, extra],
  )

  return (
    <View
      testID="power-flow"
      style={styles.wrap}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <View style={{ width, height: frameH * scale }}>
          {wireLayer}

          <View
            style={{
              position: 'absolute',
              left: (van.x + extra) * scale,
              top: (van.y - frameTop) * scale,
              opacity: charging || flow.batteryState !== 'unknown' ? 1 : 0.6,
            }}
          >
            <VanArt
              soc={soc}
              width={van.w * scale}
              powered={charging}
              pulseS={pulsePass(inputWatts(flow), flow.peakW)}
              still={reduceMotion}
            />
          </View>

          <Svg
            width={width}
            height={frameH * scale}
            viewBox={`${-extra} ${frameTop} ${frameW} ${frameH}`}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            {wired.map((id) => (
              <Path
                key={id}
                d={domePath(orbs ? spotOf(id).port : ANCHORS[id].port, ANCHORS[id].side)}
                fill={colors.accent}
              />
            ))}
          </Svg>

          {/* The readouts are placed in the frame's own units: the frame's left edge is `extra` in. */}
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              left: extra * scale,
              top: 0,
              width: FRAME_W * scale,
              height: frameH * scale,
            }}
          >
            {ownOrb && starter && (
              <StarterReadout
                c={starterC.c}
                volts={starter.voltage}
                low={starter.low}
                scale={scale}
              />
            )}
            {orbs &&
              all.map((id) => {
                const spot = spotOf(id)
                const power = formatPower(flow.nodes[id].watts)
                return (
                  <OrbReadout
                    key={id}
                    id={id}
                    label={flow.nodes[id].label}
                    value={power.value}
                    unit={power.unit}
                    x={spot.c.x}
                    y={spot.c.y}
                    r={g.r}
                    frameTop={frameTop}
                    scale={scale}
                    labelAbove={card}
                    below={spot.c.y >= g.slotDownY}
                    notReporting={flow.nodes[id].notReporting}
                    note={id === 'alternator' && card ? flow.nodes.alternator.sub : undefined}
                  />
                )
              })}

            {!orbs &&
              all.map((id) => {
                const power = formatPower(flow.nodes[id].watts)
                return (
                  <Tile
                    key={id}
                    id={id}
                    label={flow.nodes[id].label}
                    value={power.value}
                    unit={power.unit}
                    active={wattsOf(id) > IDLE_W}
                    scale={scale}
                    notReporting={flow.nodes[id].notReporting}
                    note={id === 'alternator' ? flow.nodes.alternator.sub : undefined}
                  />
                )
              })}
          </View>
        </View>
      )}

      <View style={styles.soc}>
        <View style={styles.socBar}>
          <ChargeBar soc={soc} />
        </View>
        <Text style={[styles.socText, { color: colors.foreground }]}>
          {soc === undefined ? '—' : `${soc}%`}
        </Text>
      </View>
      <View style={styles.state}>
        <Text style={[styles.stateWatts, { color: colors.muted }]}>
          {batteryW !== undefined && batteryW < 0 ? '−' : '+'}
          {battery.value} {battery.unit}
        </Text>
        <Text style={[styles.stateLabel, { color: colors.muted }]}>
          {BATTERY_STATE_LABEL[flow.batteryState]}
        </Text>
        {togo ? (
          <Text style={[styles.stateTogo, { color: colors.foreground }]}>· {togo}</Text>
        ) : null}
      </View>
      {flow.bmsAlert ? (
        <Text style={[styles.alert, { color: colors[flow.bmsAlert.tone] }]}>
          {flow.bmsAlert.names.join(' · ')}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', gap: 8 },
  tile: {
    position: 'absolute',
    borderWidth: 1.5,
    borderRadius: radius.lg,
    paddingHorizontal: 6,
    justifyContent: 'center',
    gap: 2,
  },
  orb: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 6 },
  orbValue: { fontSize: 15, fontWeight: '300', fontStyle: 'italic', ...tabular },
  orbLabel: { position: 'absolute', fontSize: 11, lineHeight: 16, textAlign: 'center' },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tileName: { fontSize: 10, lineHeight: 12, flexShrink: 1 },
  tileValue: { fontSize: 16, fontWeight: '300', fontStyle: 'italic', ...tabular },
  tileNote: { fontSize: 10, lineHeight: 12 },
  tileUnit: { fontSize: 10, fontWeight: '700', fontStyle: 'normal' },
  /** A source's state in place of its reading (`Off`, `Not reporting`, `Driver offline`). */
  sourceState: { fontSize: 13 },
  // Room between the van and the charge bar under it.
  soc: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 20,
  },
  socBar: { width: 96 },
  socText: { fontSize: 20, ...tabular },
  bar: { height: 24, borderRadius: radius.lg, borderWidth: 2, overflow: 'hidden' },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  barLine: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth * 2 },
  state: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 10 },
  stateWatts: { fontSize: 16, ...tabular },
  stateLabel: { fontSize: 18 },
  stateTogo: { fontSize: 16, ...tabular },
  alert: { fontSize: 14, textAlign: 'center' },
})
