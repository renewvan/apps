import type { ReactNode } from 'react'
import { Label, Switch } from '@heroui/react'
import { POWER_LAYOUTS, POWER_LAYOUT_LABELS, type PowerLayout } from '@/hooks/usePowerLayout'
import { Card, ChoiceRow } from '../../shared/ChoiceRow'
import { Group } from '../../shared/Group'

/** The layouts the picker offers. Tiles and Orbs still exist and still render if one is stored. */
const OFFERED: readonly PowerLayout[] = ['van-tiles', 'van-orbs']

const LAYOUT_CHOICES = POWER_LAYOUTS.filter((value) => OFFERED.includes(value)).map((value) => ({
  value,
  label: POWER_LAYOUT_LABELS[value],
}))

const LAYOUT_HINTS: Record<PowerLayout, string> = {
  tiles: 'Boxed readings for each source, the battery and the loads, joined by flowing lines.',
  orbs: 'Round nodes on a diagram, with dots travelling along the wires from source to load.',
  'van-tiles':
    'The van at the centre, charging as it fills, with boxed readings plugged into it by flowing lines.',
  'van-orbs':
    'The van at the centre, charging as it fills, with round readings plugged into it by flowing lines.',
}

interface PowerPageViewProps {
  layout: PowerLayout
  onChange: (layout: PowerLayout) => void
  showStarter: boolean
  onShowStarterChange: (show: boolean) => void
  /** The shared battery choices, drawn first (`BatteryChoiceGroups`). */
  batteries?: ReactNode
}

/**
 * Settings › General › Power page: how the Power page draws the van's
 * power. The choice only changes the picture; both layouts show the same numbers.
 */
export function PowerPageView({
  layout,
  onChange,
  showStarter,
  onShowStarterChange,
  batteries,
}: PowerPageViewProps) {
  return (
    <div className="flex flex-col gap-4">
      {batteries}
      <Group title="Layout">
        <Card>
          <ChoiceRow
            label="Power layout"
            choices={LAYOUT_CHOICES}
            value={layout}
            onChange={onChange}
          />
        </Card>
        <p className="text-muted px-1 text-sm">{LAYOUT_HINTS[layout]}</p>
      </Group>
      <Group title="Starter battery">
        <Card>
          <Switch className="w-full" isSelected={showStarter} onChange={onShowStarterChange}>
            <Switch.Content className="w-full justify-between px-3.5 py-3">
              <Label>Show the starter battery</Label>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
        </Card>
        <p className="text-muted px-1 text-sm">
          Van orbs draw it as an orb by the alternator; the tiles add a line to the Alternator tile.
          The Starter battery card is not affected.
        </p>
      </Group>
    </div>
  )
}
