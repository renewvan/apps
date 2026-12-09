import { StyleSheet, Text, View } from 'react-native'
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg'
import { starterGauge, type StarterBattery } from '@renewvan/core/power'
import { tabular } from '@/components/ui'
import { alpha, useTheme } from '@/theme'

// A car battery drawn as a box with its two terminals on top, filled from the bottom by a rough
// gauge of its voltage, with the reading inside. One viewBox: the geometry is in these units
// whatever size it is drawn at.
const VB_W = 240
const VB_H = 150
const TOP = 16
const BODY_H = VB_H - TOP - 4

/** The starter battery's reading, wrapped in a car battery: the voltage large, its unit in the accent. */
export function CarBatteryGauge({
  starter,
  width = 220,
}: {
  starter: StarterBattery
  width?: number
}) {
  const { colors } = useTheme()
  const colour = starter.low ? colors.danger : colors.accent
  const height = (width * VB_H) / VB_W
  const unit = width / VB_W
  const level = starterGauge(starter.voltage) * BODY_H
  const outline = { stroke: colour, strokeWidth: 4, strokeLinejoin: 'round' as const }
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
        <Defs>
          <ClipPath id="car-battery-body">
            <Rect x={4} y={TOP} width={VB_W - 8} height={BODY_H} rx={14} />
          </ClipPath>
        </Defs>
        <Rect x={36} y={2} width={34} height={TOP + 2} rx={4} fill={colour} />
        <Rect x={VB_W - 70} y={2} width={34} height={TOP + 2} rx={4} fill={colour} />
        <Rect
          x={4}
          y={TOP}
          width={VB_W - 8}
          height={BODY_H}
          rx={14}
          fill={colors.surface}
          {...outline}
        />
        <G clipPath="url(#car-battery-body)">
          <Rect
            x={4}
            y={TOP + BODY_H - level}
            width={VB_W - 8}
            height={level}
            fill={alpha(colour, 0.3)}
          />
        </G>
        {/* The terminals' signs, inside the body under each post. */}
        <Path
          d="M45 40 h16 M53 32 v16"
          stroke={colors.muted}
          strokeWidth={4}
          strokeLinecap="round"
        />
        <Path d="M179 40 h16" stroke={colors.muted} strokeWidth={4} strokeLinecap="round" />
      </Svg>
      <View style={[styles.reading, { paddingTop: TOP * unit + 14 * unit }]} pointerEvents="none">
        <Text style={[styles.value, { color: colors.foreground, fontSize: 36 }]}>
          {starter.voltage.toFixed(1)}
          <Text style={{ color: colors.accent, fontSize: 20, fontWeight: '700' }}> V</Text>
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  reading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  value: { fontWeight: '300', fontStyle: 'italic', ...tabular },
})
