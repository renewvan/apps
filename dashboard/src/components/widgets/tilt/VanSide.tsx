import type { CSSProperties } from 'react'
import { VAN_SIDE_PATH, VAN_SIDE_H, VAN_SIDE_W } from '@renewvan/brand'

// Side-view van (nose facing RIGHT), authored as a single stroked outline (`VAN_SIDE_PATH` in @renewvan/brand) (2.5
// stroke on a 68-unit-tall canvas, shared with the rear view so the two
// have identical line weight at one CSS height). Drawn in currentColor so the
// card's green/amber tint applies. The viewBox is the authored canvas: the
// wheel bottoms sit at the bottom edge, which is the ground line that CSS
// `origin-bottom` pivots on.
//
// Round caps and joins on both views: the rear was authored with default
// (butt/miter) ends, which read as sharper than the side van beside it.

interface ArtProps {
  className?: string
  style?: CSSProperties
}

export function VanSide({ className, style }: ArtProps) {
  return (
    <svg
      viewBox={`0 0 ${VAN_SIDE_W} ${VAN_SIDE_H}`}
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path
        d={VAN_SIDE_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
