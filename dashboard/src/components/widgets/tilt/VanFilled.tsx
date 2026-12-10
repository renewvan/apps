import type { CSSProperties } from 'react'
import {
  VAN_BODY_PATH,
  VAN_BUMPER_PATH,
  VAN_GLASS_PATHS,
  VAN_HEADLIGHT_COLOR,
  VAN_HEADLIGHT_PATH,
  VAN_HUBS,
  VAN_SIDE_H,
  VAN_SIDE_PATH,
  VAN_SIDE_W,
  VAN_TAILLIGHT_COLOR,
  VAN_TAILLIGHT_PATH,
  VAN_TYRE_PATHS,
} from '@renewvan/brand'

// A solid side-view van (nose RIGHT) on the same 113.312 x 68.002 canvas as `VanSide`, for places
// the stroked outline is too faint to read: the map marker. The body is `color`, the windows are
// `glass`, the tyres `outline`, the wheel hubs light, a white headlight and red taillight on the ends, and `VanSide`'s own outline path is stroked
// over it in `outline` so the doors, panels and bumpers keep the weight they have everywhere else.

interface Props {
  /** Body colour (any CSS colour). */
  color: string
  /** Outline and tyre colour. */
  outline: string
  /** Window colour. */
  glass: string
  className?: string
  style?: CSSProperties
}

export function VanFilled({ color, outline, glass, className, style }: Props) {
  return (
    <svg
      viewBox={`0 0 ${VAN_SIDE_W} ${VAN_SIDE_H}`}
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path d={VAN_BODY_PATH} fill={color} />
      <path d={VAN_BUMPER_PATH} fill={color} />
      {VAN_GLASS_PATHS.map((d) => (
        <path key={d} d={d} fill={glass} />
      ))}
      {VAN_TYRE_PATHS.map((d) => (
        <path key={d} d={d} fill={outline} />
      ))}
      <path d={VAN_HEADLIGHT_PATH} fill={VAN_HEADLIGHT_COLOR} />
      <path d={VAN_TAILLIGHT_PATH} fill={VAN_TAILLIGHT_COLOR} />
      {VAN_HUBS.map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r={4.2} fill="#9e9e9eff" />
      ))}
      <path
        d={VAN_SIDE_PATH}
        fill="none"
        stroke={outline}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
