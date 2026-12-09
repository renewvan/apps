// The Power page's Van tiles layout: the van is the hub. Each source is a bordered tile that plugs
// into its own port on the van's body (solar -> roof, alternator and shore -> left side), and the
// loads tile hangs off a port on the right. The accent border and glow on a tile, like the dashes
// on its wire, show power moving through it.
//
// Everything is drawn in one SVG in canvas units (W by the content's height); the van is an HTML
// block positioned over it as a share of the same box.

import type { ReactNode } from 'react'
import { Engine, Plug2, PlugZap, SolarPanel } from 'lucide-react'
import {
  formatPower,
  IDLE_W,
  shownSources,
  sourceOpener,
  type NodeId,
  type PowerSnapshot,
} from '@renewvan/core/power'
import { RollingNumber, Value } from './PowerValue'
import { PortDomes, VanHub, Wire } from './VanDiagram'
import { SourceTarget } from './SourceTarget'
import { VAN_FRAME, wirePath, type Point, type PortSide } from './vanGeometry'
import { SolarHistory } from '@/components/widgets/solar/SolarHistory'
import { yieldHistoryView } from '@renewvan/core/history'
import type { Solar } from '@/types'

const ICON: Partial<Record<NodeId, ReactNode>> = {
  solar: <SolarPanel className="size-8" />,
  alternator: <Engine className="size-8" />,
  shore: <PlugZap className="size-8" />,
  loads: <Plug2 className="size-8" />,
}

// Canvas units, shared with Van orbs (VAN_FRAME) so the van is the same size and place in both. The
// van is an HTML block positioned to match VAN_BOX.
const W = VAN_FRAME.w
// The band is the content's extent in canvas units, from the layout below (the Solar tile's top
// edge, y=20, down to the Shore tile's bottom edge, y=530) plus an equal 30-unit margin each side,
// so the `items-center` parent centres the content (not the canvas) in the view space.
const VIEW_TOP = VAN_FRAME.top
const VIEW_H = VAN_FRAME.h
const VAN_BOX = VAN_FRAME.van
const k = VAN_BOX.w / 113.312
const at = (px: number, py: number): Point => ({ x: VAN_BOX.x + px * k, y: VAN_BOX.y + py * k })

interface Anchor {
  /** The port on the van. */
  port: Point
  /** Where the wire starts: the tile's inner edge (left/right) or bottom edge (top). */
  end: Point
  side: PortSide
}

const TILE_W = 250
/** Wider in a phone card, where the label is larger: "Shore power" stays on one line. */
const COMPACT_TILE_W = 330
const TILE_H = 120
const COMPACT_TILE_H = 210
/** The Alternator tile with the starter battery's line under its reading: room for the extra line. */
const STARTER_TILE_H = 170
/** The Solar tile is taller and wider than the rest: its week of harvest is a row under the value. */
const SOLAR_TILE_W = 320
const SOLAR_TILE_H = 210
const ANCHORS: Partial<Record<NodeId, Anchor>> = {
  solar: {
    port: at(113.312 / 2, 1.25),
    end: { x: VAN_BOX.x + VAN_BOX.w / 2, y: 20 + SOLAR_TILE_H },
    side: 't',
  },
  alternator: { port: at(3.7, 26), end: { x: 30 + TILE_W, y: 150 }, side: 'l' },
  shore: { port: at(1.25, 55.3), end: { x: 30 + TILE_W, y: 470 }, side: 'l' },
  loads: { port: at(108.68, 34), end: { x: W - 30 - TILE_W, y: 150 }, side: 'r' },
}

/**
 * The Alternator tile's starter line: the words muted, the voltage in the foreground like the
 * tile's own reading, its unit in the accent. It stays on one line: in a phone card (`compact`) the
 * text is large, so a longer line ("Charging starter · 14.21 V") steps down a size to fit the tile.
 */
function StarterLine({ sub, compact }: { sub: string; compact: boolean }) {
  const match = /^(.*?)(\d+(?:\.\d+)?)( V)$/.exec(sub)
  const size = !compact
    ? 'text-xl'
    : sub.length <= 16
      ? 'text-3xl'
      : sub.length <= 22
        ? 'text-2xl'
        : 'text-xl'
  return (
    <div className={`text-muted mt-3 whitespace-nowrap ${size}`}>
      {match ? (
        <>
          {match[1]}
          <span className="text-foreground">{match[2]}</span>
          <span className="text-accent font-semibold">{match[3]}</span>
        </>
      ) : (
        sub
      )}
    </div>
  )
}

export function VanTilesLayout({
  flow,
  solar,
  compact = false,
  onOpenInstance,
}: {
  flow: PowerSnapshot
  /** Absent until a solar controller has published its required fields: then no history is drawn. */
  solar?: Solar
  /**
   * Phone card: the canvas is drawn at about a third of its size, so the tiles' text is raised to
   * stay readable there.
   */
  compact?: boolean
  /** Opens a source's device in Settings (its `instanceKey`); absent, the sources are readouts. */
  onOpenInstance?: (key: string) => void
}) {
  const solarHistory = yieldHistoryView(solar?.yield_history_wh)
  // A source that is not reporting keeps its tile, muted, but has no wire and no port.
  const sources = shownSources(flow)
  const out = flow.edges.find((e) => e.to === 'loads')?.watts ?? 0
  const all: NodeId[] = [...sources, 'loads']
  const wired = all.filter((id) => flow.nodes[id].present)
  const viewBox = `0 ${VIEW_TOP} ${W} ${VIEW_H}`
  // A phone card draws the canvas at about a quarter of its size, so its tiles are taller to hold a
  // label large enough to read there. Wires end at a tile's centre line, so they do not move.
  const tileH = compact ? COMPACT_TILE_H : TILE_H
  const solarH = solarHistory ? SOLAR_TILE_H : tileH
  const tileW = compact ? COMPACT_TILE_W : TILE_W
  const anchorOf = (id: NodeId): Anchor => {
    const a = ANCHORS[id]!
    if (id === 'solar') return { ...a, end: { ...a.end, y: 20 + solarH } }
    // A wire meets the tile's inner edge, which moves with its width.
    if (a.side === 'l') return { ...a, end: { ...a.end, x: 30 + tileW } }
    if (a.side === 'r') return { ...a, end: { ...a.end, x: W - 30 - tileW } }
    return a
  }
  return (
    <div
      data-testid="power-van-tiles"
      className={`flex min-h-0 flex-1 items-center justify-center ${
        flow.bmsAlert === undefined ? 'pb-16' : 'pb-24'
      }`}
    >
      <div className="relative h-full max-w-full" style={{ aspectRatio: `${W} / ${VIEW_H}` }}>
        <svg viewBox={viewBox} className="absolute inset-0 size-full">
          <g aria-hidden="true">
            {wired.map((id) => {
              const a = anchorOf(id)
              const isLoad = id === 'loads'
              const watts = isLoad ? out : (flow.nodes[id].watts ?? 0)
              return (
                <g key={id} data-testid={`power-wire-${id}`}>
                  <Wire
                    d={wirePath(a.end, a.port, a.side, isLoad)}
                    watts={watts}
                    peakW={flow.peakW}
                  />
                </g>
              )
            })}
          </g>
          {all.map((id) => {
            const a = anchorOf(id)
            const n = flow.nodes[id]
            const off = n.notReporting
            const p = formatPower(n.watts)
            const watts = id === 'loads' ? out : (n.watts ?? 0)
            const active = watts > IDLE_W
            const isSolar = id === 'solar'
            const w = isSolar ? SOLAR_TILE_W : tileW
            // The wire ends at the tile's centre line, so a taller tile grows evenly up and down.
            const h = isSolar
              ? solarH
              : id === 'alternator' && n.sub && !compact
                ? STARTER_TILE_H
                : tileH
            const x = a.side === 'r' ? W - 30 - w : a.side === 'l' ? 30 : a.end.x - w / 2
            const y = a.side === 't' ? 20 : a.end.y - h / 2
            return (
              <foreignObject
                key={id}
                data-testid={id === 'loads' ? undefined : `power-source-${id}`}
                data-state={id === 'loads' ? undefined : (off?.state ?? 'reporting')}
                opacity={off ? 0.6 : undefined}
                x={x}
                y={y}
                width={w}
                height={h}
                // The active tile's glow extends past the tile's own box; the default `hidden`
                // clips it flat, leaving a hard-edged square at the corners.
                className="overflow-visible"
              >
                <SourceTarget
                  onPress={sourceOpener(flow, id, onOpenInstance)}
                  className="bg-surface flex size-full flex-col justify-center rounded-3xl border-2 px-5 py-4 text-left"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    boxShadow: active
                      ? '0 0 22px 2px color-mix(in oklch, var(--accent) 45%, transparent)'
                      : 'none',
                  }}
                >
                  <div
                    className={`text-muted flex items-center ${compact ? 'mb-2 gap-3 text-4xl [&_svg]:size-12' : 'mb-2 gap-2 text-xl'}`}
                  >
                    {ICON[id]}
                    {n.label}
                  </div>
                  {off ? (
                    <div className={`text-muted ${compact ? 'text-5xl' : 'text-3xl'}`}>
                      {off.text}
                    </div>
                  ) : (
                    <Value
                      value={<RollingNumber value={n.watts} />}
                      unit={p.unit}
                      sizeClass={['text-5xl', 'text-xl']}
                    />
                  )}
                  {/* The starter battery under the alternator (flowModel's `alternatorSub`). */}
                  {id === 'alternator' && n.sub ? (
                    <StarterLine sub={n.sub} compact={compact} />
                  ) : null}
                  {isSolar && solarHistory ? (
                    <div className="mt-6 h-14 min-h-0">
                      <SolarHistory view={solarHistory} />
                    </div>
                  ) : null}
                </SourceTarget>
              </foreignObject>
            )
          })}
        </svg>
        <VanHub
          flow={flow}
          onPress={sourceOpener(flow, 'battery', onOpenInstance)}
          left={`${(VAN_BOX.x / W) * 100}%`}
          top={`${((VAN_BOX.y - VIEW_TOP) / VIEW_H) * 100}%`}
          width={`${(VAN_BOX.w / W) * 100}%`}
        />
        <PortDomes ports={wired.map((id) => ANCHORS[id]!)} viewBox={viewBox} />
      </div>
    </div>
  )
}
