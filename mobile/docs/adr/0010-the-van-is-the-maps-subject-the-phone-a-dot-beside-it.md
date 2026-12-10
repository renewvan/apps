# The van is the map's subject; the phone is a dot beside it

Supersedes the position-source part of [0002](0002-the-phones-position-is-a-source-behind-one-seam.md).

The map's first job is tracking the van, including as security information, so the van is always
its subject and the phone never stands in for it. The van's position is the Live van's GPS through
`vanPosition` in `@renewvan/core/sensors`: its live fix, else its last known position, which the
hub keeps retained after a lost fix (hub ADR 0038), else this phone's cache of it (`AsyncStorage`)
while the hub cannot be reached. A last known position is drawn greyed, with "Last seen 3 h ago"
from `fix_time`. `usePosition()` now gives only this phone's own position, watched in the
foreground while location is allowed, and the map draws it as a blue "Your phone" dot beside the
van. Where the map opens is core's `mapOpening`: the van; for a van with no GPS at all, this phone;
else the basemap file's own centre (read from its PMTiles header), else `DEFAULT_CENTRE`. The
dashboard follows the same rules.

## Considered options

- **Keep the phone as a fallback source for the van** (0002). Rejected: it shows the phone where
  the van should be exactly when the van matters most, after its fix is lost.
- **Phone location before the van's last known position.** Rejected for the same reason; the phone
  is a dot next to the van, so both are on screen.
- **Each device's cache as the only last position.** Rejected: a phone that was not connected when
  the van moved would know nothing. The hub is the source of truth; the cache covers an
  unreachable hub.

## Consequences

- The phone's location is watched whenever the app is in the foreground and allowed, not only
  while the van has no fix: a little more battery, for the "you are here" dot.
- The phone's position still never leaves the phone (0002).
- The staleness rule (2 minutes after `fix_time`, or the GPS Driver offline, or an undated fix) is
  core's, so both apps draw the same van.
