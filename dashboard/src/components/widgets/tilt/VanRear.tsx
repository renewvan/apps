import type { CSSProperties } from 'react'
import { VAN_REAR_PATH, VAN_REAR_W, VAN_SIDE_H } from '@renewvan/brand'

// Rear-view van, authored as a single stroked outline (`VAN_REAR_PATH` in @renewvan/brand) (2.5
// stroke on a 68-unit-tall canvas, shared with the side view so the two
// have identical line weight at one CSS height). Drawn in currentColor so the
// card's green/amber tint applies. The viewBox is the authored canvas: the
// feet sit at the bottom edge, which is the ground line that CSS
// `origin-bottom` pivots on.
//
// Round caps and joins on both views: the rear was authored with default
// (butt/miter) ends, which read as sharper than the side van beside it.

interface ArtProps {
  className?: string
  style?: CSSProperties
}

export function VanRear({ className, style }: ArtProps) {
  return (
    <svg
      viewBox={`0 0 ${VAN_REAR_W} ${VAN_SIDE_H}`}
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path
        d={VAN_REAR_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
