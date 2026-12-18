import { router } from 'expo-router'
import { BottomSheet, ListGroup, Separator } from 'heroui-native'
import {
  Bluetooth,
  Droplet,
  Map as MapIcon,
  Move3d,
  UserRound,
  Video,
  type LucideIcon,
} from 'lucide-react-native'
import { Fragment } from 'react'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { useFrigateAvailable } from '@/components/detections/useDetections'
import { openSettings } from '@/components/settings/routes'
import { useSettingsData } from '@/components/settings/useSettingsData'
import { gpsSummary } from '@renewvan/core/sensors'
import { useTheme } from '@/theme'
import { isCompleteGps } from '@/types'

interface MoreItem {
  key: string
  label: string
  description: string
  icon: LucideIcon
  open: () => void
}

/** What the More tab holds (ADR 0011): Levels and Tilt, out of the bar, then the van's extra screens. */
function useMoreItems(): MoreItem[] {
  const { state } = useSettingsData()
  const { cameras } = useLiveVan()
  const frigate = useFrigateAvailable()
  const items: (MoreItem | false)[] = [
    {
      key: 'levels',
      label: 'Levels',
      description: 'Tanks, temperature',
      icon: Droplet,
      open: () => router.push('/levels'),
    },
    {
      key: 'tilt',
      label: 'Tilt',
      description: 'Roll and pitch: is the van level',
      icon: Move3d,
      open: () => router.push('/tilt'),
    },
    {
      key: 'cameras',
      label: 'Cameras',
      description: cameras.length === 0 ? 'No cameras' : cameras.map((c) => c.name).join(', '),
      icon: Video,
      open: () => openSettings('cameras'),
    },
    frigate && {
      key: 'detections',
      label: 'Detections',
      description: 'Person Detections, snapshots and clips',
      icon: UserRound,
      open: () => openSettings('detections'),
    },
    {
      key: 'map',
      label: 'Map',
      description: gpsSummary(Object.values(state.gps).find(isCompleteGps)),
      icon: MapIcon,
      open: () => openSettings('map'),
    },
    {
      key: 'direct-control',
      label: 'Direct control',
      description: 'Lights and relays over Bluetooth, without the hub',
      icon: Bluetooth,
      open: () => openSettings('direct-control'),
    },
  ]
  return items.filter((item): item is MoreItem => item !== false)
}

/**
 * The More tab's drawer: a HeroUI bottom sheet of rows rising from the top edge of the tab bar,
 * which stays visible and tappable under it (its overlay stops there too).
 */
export function MoreDrawer({
  isOpen,
  onClose,
  tabBar,
}: {
  isOpen: boolean
  onClose: () => void
  /** The tab bar's height (`useTabBarHeight`): where the drawer and its overlay stop. */
  tabBar: number
}) {
  const { colors } = useTheme()
  const items = useMoreItems()
  return (
    <BottomSheet isOpen={isOpen} onOpenChange={(open) => (open ? undefined : onClose())}>
      <BottomSheet.Portal>
        <BottomSheet.Overlay style={{ bottom: tabBar }} />
        <BottomSheet.Content bottomInset={tabBar}>
          <BottomSheet.Title className="mb-3">More</BottomSheet.Title>
          <ListGroup variant="secondary">
            {items.map((item, index) => (
              <Fragment key={item.key}>
                {index > 0 ? <Separator className="mx-4" /> : null}
                <ListGroup.Item
                  onPress={() => {
                    onClose()
                    item.open()
                  }}
                >
                  <ListGroup.ItemPrefix>
                    <item.icon size={22} color={colors.muted} />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>{item.label}</ListGroup.ItemTitle>
                    <ListGroup.ItemDescription numberOfLines={1}>
                      {item.description}
                    </ListGroup.ItemDescription>
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix />
                </ListGroup.Item>
              </Fragment>
            ))}
          </ListGroup>
        </BottomSheet.Content>
      </BottomSheet.Portal>
    </BottomSheet>
  )
}
