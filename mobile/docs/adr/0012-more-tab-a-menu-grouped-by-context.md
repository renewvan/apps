# The More tab: a menu grouped by context

Amends [0011](0011-more-tab-a-drawer-above-the-tab-bar.md). More still never selects and still
opens over the current tab, but what opens is a menu, not a bottom sheet: a popup in the
bottom-right corner, anchored over the More tab and overlapping the bar's top edge, shaped like
Chrome's Android overflow menu. One line per screen (icon and label, no summary), with a divider
between contexts: Van (Tanks, Temperature, Tilt: Levels' two sub-tabs became rows of their own), Security (Cameras, Detections), Location (Map) and Without
the hub (Direct control). The groups have no labels; the dividers carry them.

Four shapes were prototyped on the phone (branch `prototype/more-menu-groups`): the drawer split
into labelled lists, a HeroUI `Menu` sheet, a grid of group cards, and the Chrome-style popup. The
popup won: it reads as the bar's own overflow menu, as on Android, and six short rows need no
sheet.

## Consequences

- The summaries the drawer showed (camera names, GPS fix) are gone from More; each screen shows its
  own.
- The menu is drawn by hand, not with HeroUI's `Menu`: its popover needs a measured trigger, and the
  More tab is a native tab with none.
- The tab bar stays tappable outside the menu, so More (or another tab) closes it; so do a tap
  outside and Back.
