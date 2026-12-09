import { useId } from 'react'
import { starterGauge, type StarterBattery } from '@renewvan/core/power'
import { Value } from './PowerValue'

// A car battery drawn as a box with its two terminals on top, filled from the bottom by a rough
// gauge of its voltage, with the reading inside. One viewBox: the geometry is in these units
// whatever size it is drawn at.
const VB_W = 240
const VB_H = 150
const TOP = 16
const BODY_H = VB_H - TOP - 4

/** The starter battery's reading, wrapped in a car battery: the voltage large, its unit in the accent. */
export function CarBatteryGauge({ starter }: { starter: StarterBattery }) {
  const clip = useId()
  const colour = starter.low ? 'var(--danger)' : 'var(--accent)'
  const level = starterGauge(starter.voltage) * BODY_H
  return (
    <div className="relative w-full max-w-[260px]" style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="absolute inset-0 size-full"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clip}>
            <rect x={4} y={TOP} width={VB_W - 8} height={BODY_H} rx={14} />
          </clipPath>
        </defs>
        <rect x={36} y={2} width={34} height={TOP + 2} rx={4} fill={colour} />
        <rect x={VB_W - 70} y={2} width={34} height={TOP + 2} rx={4} fill={colour} />
        <rect
          x={4}
          y={TOP}
          width={VB_W - 8}
          height={BODY_H}
          rx={14}
          fill="var(--surface)"
          stroke={colour}
          strokeWidth={4}
          strokeLinejoin="round"
        />
        <g clipPath={`url(#${clip})`}>
          <rect
            x={4}
            y={TOP + BODY_H - level}
            width={VB_W - 8}
            height={level}
            fill={`color-mix(in oklch, ${colour} 30%, transparent)`}
          />
        </g>
        {/* The terminals' signs, inside the body under each post. */}
        <path
          d="M45 40 h16 M53 32 v16"
          stroke="var(--muted)"
          strokeWidth={4}
          strokeLinecap="round"
        />
        <path d="M179 40 h16" stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pt-[12%]">
        <Value sizeClass={['text-4xl', 'text-xl']} value={starter.voltage.toFixed(1)} unit="V" />
      </div>
    </div>
  )
}
