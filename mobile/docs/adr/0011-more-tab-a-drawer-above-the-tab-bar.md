# The More tab: a drawer above the tab bar

Amended by [0012](0012-more-tab-a-menu-grouped-by-context.md): the drawer became a menu grouped by
context, anchored over the More tab.

Amends [0006](0006-native-tab-bar-settings-in-the-header.md). The bar is Home, Energy, Controls,
Climate, More. More is never selected: a tap opens a HeroUI bottom sheet that rises from the top
edge of the tab bar, over the current tab, and a second tap (or any other tab) closes it. It holds
Levels, Tilt, Cameras, Detections (with Frigate), Map and Direct control, one row each with a
summary. Levels (Tanks and Temperature) and Tilt, which was a Levels sub-tab, each open over the
tabs with a back arrow, as a Settings screen does; the others are the Settings screens they always
were.

Settings › Advanced is gone. Its screens are in More, except About and Automation, which joined
Firmware and Demo mode in a System group on the Settings root (moved up from General).

Three shapes were prototyped on the phone: a menu anchored on the
More tab, this drawer, and More as a full page of its own. The drawer won: it shows each screen's
summary like the page did, without taking the user away from the tab they were on, and the bar
stays visible under it so More reads as part of the bar.

## Consequences

- The sixth section the bar had no room for (0006) goes into More, not Settings.
- `NativeTabs` does not expose the bar's height, so the drawer measures it: the tabs' root height
  less a tab page's, reported by `TabStack` (`src/components/more/tabBarHeight.ts`). On iOS the
  bar floats over the page, so the drawer runs to the bottom there; iOS has not been run.
- Levels and Tilt are no longer tabs: they have no stack of their own, and Levels ends its edit mode
  with Done in its own app bar.
