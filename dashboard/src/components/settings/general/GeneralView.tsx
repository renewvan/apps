import { Label, Switch } from '@heroui/react'
import { SunMoon } from 'lucide-react'
import { ownGroups } from '@renewvan/core/relays'
import { Group } from '../shared/Group'
import { GroupRow } from '../shared/GroupRow'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useCommands } from '@/hooks/useCommands'
import { useIsMobile } from '@/hooks/use-media-query'
import { THEME_LABELS, useTheme } from '@/hooks/useTheme'
import { MAP_THEME_LABELS, useMapTheme } from '@/hooks/useMapTheme'
import { START_VIEW_LABELS, useStartView } from '@/hooks/useStartView'
import { useStartLayout } from '@/hooks/useStartLayout'
import { useHiddenTemperatures } from '@/hooks/useHiddenTemperatures'
import { PAGE_ROWS } from './pageRows'
import type { SettingsSubView } from '../views'

interface GeneralViewProps {
  onOpen: (view: SettingsSubView) => void
}

/**
 * Whole-row switch, like Alerts, but inline: it opens no page of its own. Padding sits inside
 * `Switch.Content`, so the label area toggles too.
 */
function DemoModeRow() {
  const { demo: demoMode } = useLiveVan()
  const { setDemoMode } = useCommands()

  return (
    <div className="border-border bg-surface overflow-hidden rounded-2xl border">
      <Switch className="w-full" isSelected={demoMode} onChange={setDemoMode}>
        <Switch.Content className="w-full justify-between gap-3 px-3.5 py-3">
          <Label className="flex flex-col items-start gap-0.5 text-sm font-medium">
            Demo mode
            <span className="text-muted text-xs font-normal">
              {demoMode ? 'Simulated van data' : 'Live van data'}
            </span>
          </Label>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>
    </div>
  )
}

/**
 * Settings › General, as the mobile app's: Preferences (each page's own choices, named as the
 * layout names its pages), This device (Appearance) and System (Firmware, About and the inline
 * Demo mode switch). Each row opens its own page under a live summary.
 */
export function GeneralView({ onOpen }: GeneralViewProps) {
  const isMobile = useIsMobile()
  const [theme] = useTheme()
  const [mapTheme] = useMapTheme()
  const [startView] = useStartView()
  const [startLayout] = useStartLayout()
  const [hiddenTemperatures] = useHiddenTemperatures()
  const { relayGroups, instances } = useLiveVan()
  const relayGroupCount = ownGroups(relayGroups.list).length
  // The sensors the Temperature page lists, a heater's external probe included.
  const temperatureIds = instances.temperature.map(({ id }) => id)
  const shownTemperatures = temperatureIds.filter((id) => !hiddenTemperatures.includes(id)).length
  const descriptions: Partial<Record<SettingsSubView, string>> = {
    'start-page': `Home view: ${START_VIEW_LABELS[startView]}`,
    widgets: `${startLayout.length} widgets shown`,
    'power-page': 'Batteries, power layout',
    'relays-page': `${relayGroupCount} ${relayGroupCount === 1 ? 'group' : 'groups'}`,
    'temperature-page': `${shownTemperatures} of ${temperatureIds.length} sensors shown`,
    'map-page': `Map theme: ${MAP_THEME_LABELS[mapTheme]}`,
  }

  return (
    <div className="flex flex-col gap-4">
      <Group title="Preferences">
        {PAGE_ROWS.map((page) => {
          const view = isMobile ? (page.phoneView ?? page.view) : page.view
          return (
            <GroupRow
              key={page.view}
              icon={page.icon}
              label={isMobile ? page.phone : page.kiosk}
              description={descriptions[view] ?? ''}
              onOpen={() => onOpen(view)}
            />
          )
        })}
      </Group>
      <Group title="This device">
        <GroupRow
          icon={<SunMoon />}
          label="Appearance"
          description={`Theme: ${THEME_LABELS[theme]}`}
          onOpen={() => onOpen('appearance')}
        />
      </Group>
      <Group title="System">
        <GroupRow
          label="Firmware"
          description="Hub and dashboard versions"
          onOpen={() => onOpen('firmware')}
        />
        <GroupRow label="About" description="Credits and licences" onOpen={() => onOpen('about')} />
        <DemoModeRow />
      </Group>
    </div>
  )
}
