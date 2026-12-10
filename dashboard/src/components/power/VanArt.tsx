// The van as the Power page's hub: the existing side-view outline
// (widgets/tilt/VanSide) plus a battery fill clipped to the WHOLE icon silhouette (body, bumper and
// wheels), so the van itself is the battery gauge and the fill rises from the wheels' bottom.
// Coordinates are the van's own canvas (113.312 x 68.002, nose RIGHT).

import { motion, useReducedMotion } from 'motion/react'
import {
  IDLE_W,
  PULSE_PAUSE_S,
  inputWatts,
  pulseSeconds,
  type PowerSnapshot,
} from '@renewvan/core/power'
import { VanSide } from '@/components/widgets/tilt/VanSide'
import { VAN_SIDE_H, VAN_SIDE_W, VAN_SILHOUETTE_PATH } from '@renewvan/brand'

const VAN_W = VAN_SIDE_W
const VAN_H = VAN_SIDE_H

/** The icon's extent: roof line to the wheels' bottom. */
const TOP = 1.25
const BOTTOM = 66.752
const HEIGHT = BOTTOM - TOP

export function VanArt({
  flow,
  className,
  glow = true,
  clock,
}: {
  flow: PowerSnapshot
  className?: string
  glow?: boolean
  /** The pulse's pass and phase when it must beat with another band on screen (`pulseClock`). */
  clock?: { passS: number; delayS: number }
}) {
  const reduce = useReducedMotion()
  const soc = (flow.soc ?? 0) / 100
  const low = flow.soc !== undefined && flow.soc <= 20
  const colour = low ? 'var(--danger)' : 'var(--accent)'
  // "Charging" here means power is coming IN (solar, alternator, shore), not that the battery's net
  // is positive: a van can be net-discharging at 95% while its sources still feed it, and it should
  // still glow.
  const inputW = inputWatts(flow)
  const powered = flow.batteryState !== 'unknown' && inputW > IDLE_W
  const charging = powered && !reduce
  const level = HEIGHT * soc
  const pulse = clock?.passS ?? pulseSeconds(inputW, flow.peakW)
  const bandH = HEIGHT * 0.2
  // Strong halo while power flows in; a faint one when the van has data but nothing feeds it, so
  // a discharging van is not dark. No data, no halo. `--van-halo` (global.css) scales the whole
  // outline glow: 100% as designed, 0% none (the light theme keeps only the drop-shadow below).
  const halo =
    flow.batteryState === 'unknown'
      ? 'none'
      : powered
        ? `drop-shadow(0 0 2px color-mix(in oklch, ${colour} var(--van-halo), transparent)) drop-shadow(0 0 6px color-mix(in oklch, ${colour} var(--van-halo), transparent))`
        : `drop-shadow(0 0 2px color-mix(in oklch, ${colour} calc(var(--van-halo) * 0.7), transparent))`
  // The Tiles' active-tile shadow (`0 0 22px 2px` accent at 45%), as a shape-following drop-shadow
  // so it traces the van, fill included, instead of its bounding box. Only while power flows in,
  // like Tiles' `active`. The tight outline glow below is separate. Strength comes from the theme
  // (`--van-*` in global.css): the light theme is much quieter.
  const shadow = powered
    ? `drop-shadow(0 0 var(--van-shadow-blur) color-mix(in oklch, ${colour} var(--van-shadow-mix), transparent))`
    : 'none'
  return (
    <div
      className={`relative ${className ?? ''}`}
      style={{ aspectRatio: `${VAN_W} / ${VAN_H}`, filter: shadow }}
    >
      <svg
        viewBox={`0 0 ${VAN_W} ${VAN_H}`}
        className="absolute inset-0 size-full"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="van-body-clip">
            <path d={VAN_SILHOUETTE_PATH} />
          </clipPath>
          <clipPath id="van-fill-clip">
            <motion.rect
              x={0}
              width={VAN_W}
              initial={{ y: BOTTOM, height: 0 }}
              animate={{ y: BOTTOM - level, height: level }}
              transition={{ type: 'spring', stiffness: 60, damping: 18 }}
            />
          </clipPath>
          <linearGradient id="van-glow" x1="0" x2="0" y1="1" y2="0">
            <stop offset="0" stopColor={colour} stopOpacity="0" />
            <stop offset="1" stopColor={`color-mix(in oklch, ${colour} 100%, white 15%)`} />
          </linearGradient>
        </defs>
        <g clipPath="url(#van-body-clip)">
          <rect x={0} y={0} width={VAN_W} height={VAN_H} fill="var(--van-body)" />
          <motion.rect
            x={0}
            width={VAN_W}
            fill={`color-mix(in oklch, ${colour} var(--van-fill-mix), transparent)`}
            initial={{ y: BOTTOM, height: 0 }}
            animate={{ y: BOTTOM - level, height: level }}
            transition={{ type: 'spring', stiffness: 60, damping: 18 }}
          />
          {charging ? (
            <g clipPath="url(#van-fill-clip)">
              <motion.rect
                x={0}
                width={VAN_W}
                height={bandH}
                fill="url(#van-glow)"
                opacity={0.55}
                initial={{ y: BOTTOM }}
                animate={{ y: [BOTTOM, TOP - bandH, TOP - bandH] }}
                transition={{
                  duration: pulse + PULSE_PAUSE_S,
                  times: [0, pulse / (pulse + PULSE_PAUSE_S), 1],
                  repeat: Infinity,
                  ease: 'linear',
                  delay: clock?.delayS ?? 0,
                }}
              />
            </g>
          ) : null}
        </g>
      </svg>
      <div
        className="absolute inset-0 [&_path]:!stroke-[0.55]"
        style={{ color: colour, filter: glow ? halo : 'none' }}
      >
        <VanSide className="size-full" />
      </div>
    </div>
  )
}
