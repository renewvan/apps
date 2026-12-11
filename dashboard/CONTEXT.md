# Renewvan Dashboard

The web dashboard: the van's touchscreen **Kiosk**, a laptop's browser, or a phone. It renders live van state (tanks, batteries, relays) published by the hub over MQTT, and is read at a glance by a possibly-gloved driver. The whole app is the dashboard; the Kiosk is only one place it runs.

## Language

**Kiosk**:
The van's touchscreen: the Pi's own browser showing the dashboard from `http://localhost` (`isKioskHost`), whose display the hub's **Kiosk plugin** (`renewvan/hub/kiosk/*`: backlight power, brightness, auto-sleep) controls. One per van. A laptop or phone showing the dashboard is a client, not a kiosk.
_Avoid_: kiosk for the app (that is the dashboard), kiosk for any client (say client or browser), kiosk for the wide layout (that is the **Kiosk layout**)

**Kiosk layout** / **Phone layout**:
The two layouts of the app shell, chosen by width alone at the 800px breakpoint (`useIsMobile`): the **Kiosk layout** at 800px and wider, designed for the **Kiosk** and also what a laptop browser gets; the **Phone layout** below 800px, whatever the device. A layout says nothing about which host the page runs on (that is `isKioskHost`).
_Avoid_: desktop layout, mobile layout (the mobile app is a separate app)

**Browser-local**:
A preference stored in this browser's `localStorage` (one `useX` hook over `useStoredState`) with no bus topic behind it, so the Kiosk, each laptop and each phone keep their own. The opposite of a setting **shared by every client**, which lives on the bus (**Demo mode**, the **Primary battery**, the Kiosk plugin's display settings).
_Avoid_: kiosk-local (the old name: a laptop or phone has its own copy too), per-device

**Live van**:
The van as the dashboard shows it (hub `CONTEXT.md`): `@renewvan/core/van`'s `liveVan`, built once per bus change by `App` (`useLiveVanOf`) and read by every page and Start widget with `useLiveVan()`. Every instance the bus knows, each reporting, **Silent** (hub `CONTEXT.md`) or unknown (its **Driver** offline), with the power snapshot, the **Primary battery** and the starter drawn only from reporting ones; the **Primary battery** resolved, the router chosen, and an entity whose **Driver** is offline unknown or not controllable (the tilt everywhere, Settings › Tilt included). Settings › Devices and its diagnostics read the raw retained records instead. The Tanks and Temperature pages keep a Silent instance listed: `Not reporting` in its chip, `Driver offline` when unknown (core's `instanceStateText`); the **Energy page**'s Chargers card lists a Silent charger as `Off`, and the power snapshot keeps a Silent or unknown source as not reporting (see **Energy page**).
_Avoid_: bus state (the raw records), snapshot (the power flow's), van (the drawing and its colour)

**Bus link**:
This client's live MQTT-over-WebSocket connection to the van's broker — reported as the Hub dot row inside the uplink popover and as the first block of the **Hub page**. Says nothing about the van's internet reachability.
_Avoid_: Connection status, router status, internet connection

**Operating mode**:
What the heater does, named as the Autoterm Comfort Control panel names it: Power, Temperature, Thermostat, Heat + ventilation or Ventilation. The hub's heater `mode` carries only Power and the temperature **sensor** (heater or external probe); Thermostat is a sensor mode with the hub's `thermostat` on (the burner pauses above the setpoint, phase `standby`). Heat + ventilation is shown on the Climate page but cannot be commanded yet. Ventilation is not a `mode` value: it is selected on the page with the heater off and started by Start, which sends the Driver's `ventilating/set` action. Ventilation and the heating modes exclude each other while the heater runs (manual §3.3-3.4). See `docs/heater.md`.
_Avoid_: Heater mode (the hub's `mode` field is narrower), program

**Uplink**:
The van's internet connection as the header's connection status button
(`UplinkStatusButton`) reports it. While the cellular router entity is
feeding (`renewvan/entity/router/<id>/*` + the router **Driver**'s health,
`state.drivers.router`, hub schema `router.schema.json`) the icon shows five
signal tiers (0–4 bars) from RSRP (≥ -85/-95/-105/-115 dBm). When the router
is silent (no data, data older than 180 s, or driver health offline) the van
can still be online over wifi / LAN / Tailscale, so the icon shows
**connected** while the **Bus link** or Tailscale is up, **checking** only
while the Bus link is still connecting, and **offline** only when every path
is down. There is no wifi/LAN signal on the bus: non-cellular reachability is
inferred from the Bus link + Tailscale. The icon carries a small **connection
type** badge: the mobile technology (`LTE`, `5G`, `3G`, `2G`; the schema's `nr`
reads 5G) while the router feeds, or how this client reaches the hub (`LAN`,
`TS`, `WAN`, judged from the broker address in `VITE_MQTT_WS_URL`) while it
does not. Its popover keeps the router and the hub apart: a **Router
connection** block (network, RSRP, data; only while the router feeds), a **Hub
connection** block (the Bus link and the hub's address) and **Remote access**
(Tailscale). How this client reaches the hub (local network, Tailscale or remotely)
is not in the popover: it is the connection-type badge and Settings → Hub's
"Reached over" row. The router carries no IP on the bus (`router.schema.json` has no
such field), so the hub's address is the Pi's own: the hub plugin publishes it
retained to `renewvan/hub/status` (hub `hub-status.schema.json`), read from the
Pi itself, so it is there with or without a router. How this client reaches the
hub is still judged from the broker it connected to (`VITE_MQTT_WS_URL`), never
from the Pi's address, which is always its LAN one: a phone on Tailscale shows
the Pi's LAN address and "Tailscale". Until the Pi has published, the broker's
host stands in for the address.
_Avoid_: Internet connection, WAN, network status, signal strength (alone —
it's the whole connection state, including connected/offline/no-service)

**Map page**:
The `map` page (`MapPage`): a full-bleed MapLibre map with the van as its subject: its live GPS fix,
with a readout of the place, fix quality, satellites, speed and heading; else its **last known
position** (the hub keeps it retained after a lost fix, hub ADR 0038; this browser's cache stands in
while the hub is out of reach), drawn greyed with "Last seen 3 h ago". A fix is live for 2 minutes
after its `fix_time` and while its Driver is online (`vanPosition`, `@renewvan/core/sensors`). It is a live view, not a
navigator: it centres once, so the van moves on a still map and the view re-centres only when the
page remounts. The basemap is **offline**: Protomaps vector tiles read from one regional
`basemap.pmtiles` on the dashboard's own origin (`/maps/`), with fonts and sprites baked into the
image, so no tile request ever leaves the LAN (`docs/adr/0001-self-hosted-pmtiles-basemap.md`, how to
make the file: `docs/offline-map.md`). Outside the file's area the map is an
empty background with the van on it; with no readable file mounted it is the same empty map plus a
small notice that the offline map is unavailable. Nothing falls back to the internet.
_Avoid_: GPS page (the old name; the page shows a map, the GPS readings are its readout), OpenStreetMap tiles (the data is OSM's, the tiles are ours)

**Router row**:
The first row of Settings → Connectivity (`ConnectivityView`, page `CellularView`, still
`?view=cellular` so links keep working), named for the **Driver** that feeds the router entity:
the one whose retained info `publishes` `router` (`routerDriver`, `@renewvan/core/drivers`),
shown by its model, `RUT-360`, read out of the Driver's `product`
(`Teltonika RUT-360 router`), or by the whole product when it names no model. The page shows that
Driver (product, status, version) above the radio readings. With no router Driver and no router
data the row reads **Not installed**, not "Checking…"; router data with no Driver behind it
(a driver that publishes no info yet) is still shown, under the plain name `Router`.
_Avoid_: Cellular (the old name; it described the radio, not the hardware or the driver)

**Hub page**:
Settings → Connectivity → Hub (`HubView`, `?view=hub`), the hub as this client sees it, in four titled blocks.
**Bus link**: the live status, the broker's endpoint (`host:port`) and protocol (`WebSocket`, or
`WebSocket (TLS)` for `wss:`), whether a **Login** is configured, and how this client **reaches** the broker
(local network, Tailscale or remote). **Hub**: the Pi's own address and hostname, from the hub plugin's
`renewvan/hub/status`. **Drivers**: how many **Driver**s are on the bus and what they last said
(`3 online · 1 offline`), counting only Drivers, never an entity type no Driver claims. **Dashboard**:
the address this page was served from. A value not yet known reads as a dash, never a guess. The broker
is shown only through `brokerLink`, built from the URL's host and scheme and nothing else, and its Login
is only ever `Required` or `None`: the username, password and any `user:pass@` in `VITE_MQTT_WS_URL` never
reach the page.
_Avoid_: Broker page, Hub status (that is the plugin's topic, one block of this page)

**Tailscale page**:
Settings → Connectivity → Tailscale (`TailscaleView`, `?view=tailscale`): the Status row (its wording is
the row summary on the Connectivity list), then the **Node** (daemon `Connected`, `Needs login` or `Not
installed`; address; hostname; peers online) and **Reachable at**, the dashboard (`http://<ip>`) and the
broker (`<ip>:1883`) over the tailnet, as the Tailscale plugin documents them. The plugin publishes only
`false`, `null` and `0` while signed out, so those rows read as dashes and Reachable at offers no link
rather than a dead one.
_Avoid_: VPN page

**Status button**:
A header icon button that reports a live condition and opens a detail popover on tap; visually transparent, unlike an action button.

**Alert**:
A condition the van or its link is in that a driver must see: a tank in alarm, the starter battery low, the hub connection lost, Tailscale disconnected. Which alerts are open, when they open and resolve, and the Demo mode rule come from core's alert rules (`@renewvan/core/alerts`, read off the **Live van**); the dashboard only shows them as toasts (`useAlertToasts`) and keeps their history on the Alerts page (`lib/alertHistory.ts`). An alert is raised only by a reporting instance, and one whose source stops reporting (Silent, or its Driver offline) stays open until a reporting value clears it.

**Alerts toggle**:
The **Browser-local** Settings → Hub → Alerts switch (`useAlertsEnabled`, `localStorage`, default on) that shows or hides alert toasts. Muting only suppresses the toast: the alert is still tracked and recorded in the Alerts page's history, and an alert still open when un-muted is shown again. It does not stop the hub from raising alarms.
_Avoid_: Disable alerts, alarm off (alarms and history are unaffected)
_Avoid_: Icon button (ambiguous — could mean an action button)

**Demo mode**:
The Settings → General → System → Demo mode switch (a toggle inline in General that opens no page of its own): one switch **shared by every client on the bus**, not a per-client preference. It publishes `renewvan/demo/enabled/set` (a JSON boolean, not retained) and the hub's `driver-demo`, which always runs and is idle while off, answers by publishing the retained state `renewvan/demo/enabled` and, while it is `true`, the simulated van under `renewvan/demo/entity/<entity>/<id>/<property>` (see hub `docs/demo-mode.md`). Every dashboard follows that retained flag, so toggling in one client shows the demo in all of them, and it survives a reload or a `driver-demo` restart. The switch never changes the view itself: it only asks, and the view changes when the bus reports it did. `useRenewvanBus` subscribes once to `renewvan/#` (the `renewvan/demo/` namespace sits inside it, so a second wildcard would deliver every demo message twice) and `@renewvan/core`'s reducer keeps the real and demo entities apart, so switching is instant (no reconnect) and real and simulated values cannot mix; the Kiosk and Tailscale host plugins stay on the real `renewvan/` root because no demo driver simulates them, and demo state is read-only (only Kiosk plugin Commands, the **Primary battery** choice and the switch itself are published while it is on, the core's `commandAllowed`). Off by default: a real van never silently shows fake data, and a header "Demo" pill is shown while it is on; tapping the pill, in the app header or in the Settings subpage bar, sends the same switch command and turns the mode off. With no `driver-demo` running the flag is never answered, so the switch does nothing. **Nothing simulated is ever persisted**: the alerts follow the demo van (core's alert rules), so its tank and starter battery alerts still raise toasts (the alert UI can be developed against them) but are never written to the Alerts page history; the real van's open alerts wait, toasts hidden, until it is shown again, so switching the mode neither resolves nor duplicates a real alert's history row. Real drivers and the logger keep running throughout, so the real van's history has no gap.
_Avoid_: Simulation mode, test mode, demo data (the mode is the toggle; the data is the simulated van)

**About**:
Settings → Advanced → About (`AboutView`, `?view=about`), as the mobile app's: the app, its version (`v` plus the build's own), licence (MIT), a Data credits row (its chevron alone) and the source. No update check: the dashboard has no OTA, a new build only comes with a hub deploy. The Data credits row opens its own page (`CreditsView`, `?view=credits`): the map's data credits (© OpenStreetMap contributors under the ODbL with a link to its copyright page, Protomaps, Natural Earth, ESA WorldCover), one list in `@renewvan/core/map` (`MAP_CREDITS`) that the mobile app shows too. No software licences. The Map page's on-screen attribution control is unchanged.
_Avoid_: Credits page, Licences page (the page is About; credits and licences are what it holds)

**Van**:
Settings → Profile → Van (`VanView`, `?view=van`), opened from the top list's Profile group (last, below Hub and Advanced, as in the mobile app), where the owner types the van's Name, Brand, Model, Kms and Plate. All five are free text, kept as typed (Kms is not a number: nothing computes with it), empty until filled in. **Shared** through the hub (`renewvan/hub/van`, hub ADR 0036), so the Kiosk, every laptop and the mobile app show the same van: a saved field is sent as a Command (`setVanDetail`; an emptied field clears it) and shows once the hub republishes it. A browser that kept the details in `localStorage` before (`renewvan-dashboard-van`) sends them to a hub that has none, once, and forgets its copy (`useShareLocalVanDetails`). A field saves on Enter or on leaving it (trimmed), not per keystroke, and Escape drops the edit. Not a **Driver** (the software that publishes on the bus); it describes the vehicle itself.
_Avoid_: Vehicle page, Vehicle info (the page and term are Van), Driver (that is software that publishes on the bus)

**Settings subpage**:
How Settings opens each deeper view: the view replaces the page, and its own navigation bar replaces the app header (a back button named for the parent view, and the view's title). The only way, in both layouts: there is no drawer alternative and no choice to make (the former Navigation style toggle and its stored `renewvan-dashboard-settings-nav-style` value are gone; a value left in a browser is ignored).
_Avoid_: Navigation style, drawer, sheet

**Navbar**:
The app's primary navigation, always a bar at the bottom of the screen: each tab is its icon above its label, the selected icon on an accent wash with the theme's tab radius, laid out as the Android app's Material bar. There is no left rail and no choice of position (the former Navbar position toggle and its stored `renewvan-dashboard-navbar-position` value are gone; a value left in a browser is ignored). In the **Kiosk layout** the navbar is a translucent, blurred **overlay** that never pushes the pages: it floats over them, and a page that must not run under it (today the Home page) pads itself by the edge it covers (57px), which the app shell publishes as `--navbar-inset-bottom`. The pages that fill their pane (e.g. Tanks) ignore it, so the translucent navbar floats over their bottom edge. It **auto-hides**: it slides downwards after about 4s without a touch or key, the inset drops to 0 so the Home page stretches into the freed space, and a touch anywhere on the screen brings it back and the Home page makes room again; a pointer merely moving does not. The navbar has no pin button, so in the Kiosk layout it always auto-hides; only a dev build can hold it up (the Pin navbar switch in Settings → Hub → Dashboard, or `?flag.nav-pinned=1`): the navbar stays up, the pages keep the room they made for it, and the header and pages stop animating their padding (nothing moves, so nothing needs to glide); that pin resets on reload. The header spans the full width, always carries the full lockup, and has no background in the Kiosk layout; its padding is the same 16px as the pages'. In the **Phone layout** the navbar never hides and stays in the layout (solid surface background, pages end above it), with the header on a surface background, and it holds the mobile app's five tabs rather than every page: Home (the Home page), Energy (Power), Controls (Relays), Levels (Tanks and Temperature as sub-tabs over one page; the URL keeps `?page=tanks` or `?page=temperature`, so deep links and Back agree with the kiosk) and Climate (Heater). Settings, Alerts and Map are no tab there: as in the mobile app, the header carries the logo on the left and the Alerts bell and Settings on the right, and Settings and Alerts open as pages pushed over the tabs (no navbar, a back bar to the tab they came from in place of the header); the Map opens from Settings › Advanced and goes back there. There is no menu drawer.
_Avoid_: Sidebar, rail, Navbar position, Navigation style

**Tank alarm zones** (the tank gauge fill and badge):
Three severity zones—based on the per-tank `alarm_direction`/`alarm_threshold_pct`/`alarm_restore_pct` wire fields (hub schema v0.5, published retained/static by driver-tank)—shown by the gauge fill and the badge, both painted from one severity key (`@renewvan/core/tank`) so they never disagree:

- **Normal**: Safe level; for low-direction tanks, at/above restore (e.g. fresh ≥48%); for high-direction tanks, at/below restore (e.g. grey ≤80%). The fill is the accent, the same for every fluid; colour means severity and nothing else.
- **Caution**: Open band between threshold and restore; requires attention but not yet an alarm. The fill is `--warning`.
- **Danger**: At/past the alarm threshold (e.g. fresh ≤27%, grey ≥90%), or a sensor fault, or the hub's committed `alarm_state: alarm` (covers delay and hysteresis). The fill is `--danger`. Direct visual match: tank is draining to empty or filling to full.

The `alarm_state` wire field publishes only committed transitions (after hysteresis + delay); the dashboard reads the threshold/restore band straight off the wire to color the danger/caution zones without delay, so a driver sees the full severity story even before the hub's own alert fires. See hub's `docs/adr/0004-tank-alarm-config-published-on-wire.md` for why these are wire fields rather than a dashboard-side hardcoded mirror.
_Avoid_: Alarm state, alert state, warning state (use alarm/caution/normal zones for the colors)

**Driver**:
Anything that publishes onto the bus, identified by its retained `renewvan/driver/<driver>/info` and `renewvan/driver/<driver>/health` topics (hub ADR 0011, `driver-info.schema.json`); the **Board** is the hardware it runs on. The bus hook accumulates them per root into `state.drivers` (an empty payload clears; an info that is not a JSON object with string `driver`, `product`, `source` and `version`, and `publishes` a list of strings if present, reads as no info). `demo` is a reserved key, never a Driver (the hub's `driver-demo` is the simulator, not a Driver: it has no manifest and no info, and keeps its artifact name for historical reasons), and the host plugins (Kiosk, Tailscale) are not Drivers. A Driver is named for its source, not an entity type (`venus` publishes batteries, solar and chargers). Entities are joined to a Driver by the **instance's own `driver` property** (`renewvan/entity/<entity>/<id>/driver`, the owning Driver's key): an instance belongs to the Driver it names. An instance with no `driver` (a legacy publisher) falls back to the `publishes` list, so every Driver publishing that type shows it. An instance whose `driver` names a key that is not on the bus as a Driver lands in the type's fallback row.
_Avoid_: Device (the previous name: it read as the physical thing, not the software that publishes), Node (superseded earlier — renamed to avoid a third-party trademark, see hub `docs/adr/0014-node-to-device-rename.md`), Driver as the old per-domain `renewvan/<domain>/driver/status` publisher (nothing publishes that any more and the dashboard no longer special-cases it)

**Driver row**:
One line of Settings › Drivers (`driverRows`, `@renewvan/core/drivers`): a Driver, or a **fallback row** for an entity type that no Driver claims (key `domain:<entity>`, the old label such as Tanks or GPS, version `Unknown`, health unknown). A row reads `<version> · <N entities>` beside a status dot, N being the instances attributed to that Driver (see **Driver**), not every instance of the types it publishes: green online, grey offline or health unknown, amber online with no info. A Driver with no info has no `publishes`, so its entity count is unknown and its row shows the version alone; its entities appear in the fallback row, so an un-migrated driver shows twice. The same wording feeds the Firmware page: `v0.8.0`, `dev`, `Unknown`, `offline, last seen v0.1.0`.
_Avoid_: Entity row, driver summary (the old per-entity-type summary, removed)

**Driver page**:
The Settings view for one Driver or fallback row (`?page=settings&view=driver&driver=<key>`), a real breadcrumb level `Settings › Drivers › <name>`. `driver` is valid only while it names a currently reported Driver or a fallback key, otherwise the page falls back to the Drivers list. It shows the Driver's Status, a Driver row that opens the **Driver info page**, and the entities it publishes. A Driver offline with info greys the whole page to 60% opacity. Tanks, Temperature, Relays and GPS stay at their own views under Drivers; the Battery, Solar and Charger rows open the **Instances view** of that type (each counting the Driver's own attributed instances, e.g. `1 battery`); all open from the page's Publishes rows.
_Avoid_: Node page, Node settings

**Instances view**:
The one generic, read-only Settings view (`InstancesView`) behind a **Driver page**'s Battery, Solar and Charger rows, parameterised by entity type: `?page=settings&view=batteries|solar|chargers`, parent Drivers, titled Batteries, Solar, Chargers. It lists every instance of the type on the bus, whichever Driver publishes it (so one bank's two sources sit side by side), one card each: a label (its own `name`, else `<owning Driver's name> · <id>`, else the id), a muted line naming the owning Driver (resolved by the instance's `driver`; `—` for a legacy instance that names none), and its live key readings — battery state of charge, voltage, current, power (plus temperature and time to go when published), solar power and yield today, charger voltage and current. A measurement the instance has not published reads `—`, never a number. The Batteries view lists leisure and starter batteries alike, a starter one marked `Starter`; the battery choices are not made here but on the Energy page (**Battery choice**).
_Avoid_: Entity list, entities page (an entity is one instance's type; the view is of its instances)

**Primary battery**:
The one battery instance the headline readouts (the Start dial, the Energy page) read, chosen from the Energy page (**Battery choice**) and **shared by every client**: it is the retained hub topic `renewvan/hub/primary-battery` (a JSON string, `auto` or a battery instance id) that a client changes by publishing the unretained `renewvan/hub/primary-battery/set`, the same state/`/set` convention as the Kiosk plugin's display settings, so a change in one dashboard shows in all. Every consumer goes through one helper (`primaryBattery`, `@renewvan/core/power`): **Auto** (the default, and what no retained value reads as) is the first complete leisure battery by sorted id (a starter battery is never one, hub ADR 0037) (numeric-aware, so `9` before `10`), never arrival order; a specific id is that instance while it is on the bus and complete, otherwise it falls back to Auto and the selector's note says so (`<id> is not available, using <label>`). The phone's Energy page names, in its Power card's header, the instance it reads. Demo mode keeps reading and writing the same topic: an id the simulated van lacks falls back to Auto.
_Avoid_: Main battery, default battery, battery selector (that is only the control)

**Starter battery**:
The van's engine battery as every client shows it (hub `CONTEXT.md`, ADR 0037): a `battery` instance with `kind` `starter`, picked by the shared `renewvan/hub/starter-battery` choice (Auto is the first starter instance by sorted id), else, while no such instance is on the bus, the older Drivers' starter voltage on a shunt or an alternator charger (`starterBattery`, `@renewvan/core/power`). Drawn as the Alternator source's second line and the **Starter battery** card; whether this browser draws it in the flow is its own **Local preference**.

**Battery choice**:
Where the **Primary battery** and **Starter battery** choices are made: on the Energy page, from the battery each one reads (`BatteryChoiceButton`, a popover over `BatteryChoiceList`). On a phone, the Power and Starter battery cards' headers; the Kiosk layout draws no choice on the page (only in Settings). Each opens while the van has an instance of its kind, even one: Auto or that one. The radios: Auto first, then each instance of that kind labelled like its card (with `Not reporting` or `Driver offline` under one that is not reporting), the selected one checked, and a note saying which is actually read (`Reading from <label>`, or `<id> is not available, using <label>` while the chosen one is absent). Picking a radio applies at once. The same radios are also in Settings › General › Energy (`BatteryChoiceGroups`), so each choice is findable from Settings too.
_Avoid_: Primary battery page (it is a group of Settings › General › Energy, not a page), selector, picker

**BMS data**:
The optional per-cell properties a battery instance may carry (hub ADR 0022): `cell_voltages_v`, the cell extremes, `cell_balancing`, `temperatures_c` (probes), `allow_charge` / `allow_discharge`, the source-reported limits and `protections`. It is shown on that instance's own device page (`InstanceView`), in a group hidden while none of it is published; it is never borrowed from a sibling instance. Every property may be absent; a `null` cell or probe is unknown and reads `—`, never `0`; a `cell_balancing` whose length differs from the cells is ignored; a balancing mark shows only on `true`; the cell extremes show even with no per-cell array; `protections` `[]` reads "None active" while absent shows nothing. An active protection is danger-coloured, a `false` `allow_*` amber (Venus cannot tell it from "not reporting"). The Primary battery's active protections reach the Energy page and the Start dial as a **BMS alert**.
_Avoid_: bms entity (ADR 0022 folded it into `battery`), cell data page

**BMS alert**:
The Primary battery's active `protections`, surfaced where a driver glances rather than on its device page: named on the Energy page battery node, a compact indicator on the Start dial that opens the Primary battery's device page. Each protection belongs to one of two tiers: a charge-side or maintenance protection (`cell_imbalance`, `charge_overtemperature`, `charge_undertemperature`, `charge_overcurrent`) is advisory and amber, every other protection, including `other` and any name not recognised, is danger-coloured; the alert takes the colour of its worst active protection. It reads the Primary battery only, never a sibling instance. It shows nothing while `protections` is absent or `[]`, and never shows `allow_charge` / `allow_discharge` (Venus cannot tell a `false` from "not reporting", so those stay on the device page).
_Avoid_: BMS warning, battery fault

**Driver info page**:
The Venus-style Settings subpage behind a **Driver page**'s Driver row (`?page=settings&view=driver-info&driver=<key>`, titled Driver): the **Driver info** of that Driver. Rows are always Product, Version, Host, Manufacturer, Source (the Driver's repo URL), with `—` for a missing value. Host is the Pi's hostname (from `renewvan/hub/status`); a Driver that reports an address of its own (`ip`, an ESP32 board) shows an IP address row in its place instead. Manufacturer reads `renewvan` only when info exists without one. The Board serial is not shown. A Driver with no info shows a muted note.
_Avoid_: Driver details page

**Tank settings**:
The per-tank page at Settings › Drivers › Tanks › _tank_ (`?page=settings&view=tank&tank=<id>`), opened by the Configure button on a tank's card or row (and, from a **Driver page**, by its Tanks row). It is meant to mirror the driver's own config (the `[tank.*]` parameters of driver-tank, as documented in [driver-tank's README](https://github.com/renewvan/driver-tank#readme)). Today it shows only **Enabled**, read-only: `enabled` is a driver-tank `config.ini` value read at startup, with no wire field or `/set` topic to change it, and a disabled tank stops publishing and so would drop out of the list. Each setting becomes editable once the hub schema and driver-tank define a command topic for it.
_Avoid_: Tank config (the driver's `config.ini` is the source; this page is the dashboard's view of it)

**Home page**:
The first page (`?page=start`, `src/components/start/`): the **Dial** in the **Kiosk layout**, edge to edge, or one card per widget in the **Phone layout**. The Kiosk layout has no widget row: the Weather widget (forecast) has no place there and the van's tilt lives in the Dial; the van's own indoor and outdoor probe readings float above the Dial's half-moons instead (see **Dial**). In the Phone layout it is one card per widget (an empty slot, Weather, tilt, then the battery, fresh and grey water dials), battery first, with the solar readout at the top of the fresh water card. A dial or ring whose record has not fully arrived over MQTT shows "No data yet" or a dash, never a number.
_Avoid_: Start page (the old name; Home is the mobile app's), dashboard (the whole app is the dashboard), overview

**Energy page**:
The `energy` page (`?page=energy`; the old `?page=power` still opens it; `src/components/power/`): where the van's power comes from, where it goes, and what the battery is doing, drawn as one **power snapshot** (`flowFromBus`, `@renewvan/core/power`) so every layout shows identical numbers. In Tiles and Orbs the sources (solar, alternator, shore charger) sit on the left, the battery in the middle and the loads on the right; in the van layouts the van is the middle. It is the full picture; the **Dial** on the **Home page** is the cockpit summary of the same entities. Until the battery has published its core measurements it says "No data yet" rather than drawing numbers it does not have.
A source the van has that is not reporting (a **Silent** solar controller, alternator charger or shore charger, such as a BlueSmart without shore power, or one whose **Driver** is offline) stays in every layout as a muted node (60% opacity, muted ring or border) reading its state in place of the watts: `Off` for a Silent charger, `Not reporting` for a Silent solar controller, `Driver offline` when unknown (core's `instanceStateText`, carried by the snapshot's `notReporting`). It has no link, no port, no arc and never reads 0 W, and a tap still opens its device; a source kind with no instance at all is not drawn. The totals, Loads and time to go read only reporting sources.
In the **Phone layout**, a **Chargers** card lists every charger the bus knows, as the phone's Energy tab does: its name, then its source (`Shore power`, `Alternator`) and, while it reports, its charge stage (`Shore power · Bulk`), with its power on the right; a Silent charger reads `Off`, an unknown one `Driver offline`. It is a card between Power and Solar production, and is absent while the van has no charger. The Kiosk layout has no such card: its flow already shows each charger as a source.
_Avoid_: Power page (the old name; Energy is the mobile app's), overview

**Power layout**:
The **Browser-local** choice, in Settings → General → Energy page (`usePowerLayout`, `localStorage`, default **Van orbs**), of how the **Energy page** draws the snapshot: **Tiles** (boxed readings) or **Orbs** (round nodes on a diagram), both joined by the same links (`PowerLinks`): grey rails with blue dashes crawling in the direction of power, the sources merging into one shared run into the battery whose speed follows their summed watts. Both fill the page, so they grow and shrink as the **Navbar** slides, and both fill the battery from the bottom by its charge; only while it charges do they send a soft glow rising up through the fill (and glow around the battery), and it is dark when the battery discharges or idles. Flow speed and pulse rate follow the watts. Only the picture differs between layouts.

**Van tiles** and **Van orbs** are the same two styles with the van, not the battery, as the hub (`VanTilesLayout`, `VanOrbsLayout`, sharing `VanDiagram`). The van is drawn from the tilt widget's side outline and its charge fills the whole silhouette from the wheels up; a flat bar under it (the Tanks page's level bar, with ticks at 25, 50 and 75%) repeats the charge, with the battery's signed power and what it is doing ("Charging", "Discharging", "Idle") and the time to empty beside it. Each source and the loads is wired to its own port on the van, marked by a half-dome on the outline: solar to the roof, alternator and shore charger to the rear, the loads leaving through the nose. Unlike Tiles and Orbs, the van glows, and its fill pulses, whenever power is coming in from a source, even while the battery as a whole is discharging.
_Avoid_: Power style, power view, variant

**Loads**:
On the **Energy page**, **derived, never measured**: the hub publishes no load entity, so Loads is everything the sources put in minus what the battery absorbed (the battery's signed `power_w`, positive while charging), clamped at zero. It splits into **AC loads** (through an inverter/charger) and **DC loads** (straight off the battery) only while an inverter reading is supplied to the snapshot; driver-venus maps none of Venus's `vebus` or `system/0/Ac|Dc` paths yet, so on today's bus the page always shows one Loads node and the inverter and the AC/DC split are unreachable until the hub gains those entities.
_Avoid_: Consumption, house load, AC/DC loads (alone: they only exist alongside an inverter)

**Dial**:
`src/components/start/Dial.tsx`. The **Kiosk layout**'s cockpit row, in the style of Venus OS: two **half-moons** either side of three concentric **rings**. The left half-moon carries the solar reading and, while an alternator or shore charger is present, a charging reading under it; the right one carries the outgoing power; the rings are in the middle. The middle of the rings shows the van's tilt while it has a usable reading (both angles present and `status` ok; a sensor error does not count, its retained angles are stale) and the battery readout otherwise. Under the rings a legend lists each ring's level; while the battery readout is in the middle the battery is left out of it, and while the tilt is in the middle it is listed so the battery % stays visible. Above the half-moons float the van's temperatures (`DialTemperature`): the `outdoor` probe over the left one, the `indoor` probe over the right (`@renewvan/core/sensors`), each in its own configured unit and name. They are overlays and take no room, so they never move the half-moons. A probe that is not `ok` or has not published shows `--°`, never its retained value, and, unlike the phone's Weather widget, the outdoor reading has no forecast fallback.
_Avoid_: Venus dial (that is the product it imitates, not its name), Cockpit row (the old three-dial layout, now `CockpitDial` in `start/cockpit/`, phone only)

**Half-moon**:
A side dial of the **Dial**: a 100° slice of a large circle (so "(" on the left, ")" on the right) under the cockpit's thin outer ring, cut into one stacked band of three segments per reading, each filling upward from the band's bottom. A reading is a **power source** and a **full band**: the wattage that fills it. A reading whose source has not published shows a dash and an empty band, never 0 W; one whose source the van has but is not reporting (**Silent**, or its **Driver** offline) shows its state in place of the dash (a solar controller `Not reporting`, a charger `Off`, either `Driver offline`), with the same empty band.
The solar and load readings take a **power source**: the solar controller's `power_w`, or the battery's signed `power_w` split by direction (**Load** is negative, **Charging** positive, **Battery net** the magnitude). The left-bottom reading is not chosen: it follows the van's non-solar charger (the hub's `charger` entity, `renewvan/entity/charger/<id>/*`) by its `source`: **Alternator** (`alternator`, Engine icon) or **Shore** (`ac`, a Victron Blue Smart IP22, PlugZap icon). With one charger above the idle floor (5 W) it is that charger, named; with both above it, their sum as **Chargers** (Zap icon), so neither is hidden behind the other; with neither (both idle, or no watts published) the alternator is named, so an alternator idling at 0 A never hides a charging shore charger and the name does not change in a quiet van. A charger with no watts published counts as inactive and adds nothing to the sum. While no charger reports but the van has a **Silent** or unknown one, the reading is named for it (the alternator first) and shows its state, `Off` or `Driver offline`, with an empty band, never 0 W. The reading is absent (the left half-moon is just solar) while the van has neither, or while a charger has not yet published its `source`. driver-venus publishes no charger `power_w`, so the watts are voltage × current when `power_w` is missing (`@renewvan/core/power`). There are no inverter or AC-load topics. The solar and load sources, and all three full bands, are edited at Settings → General → Home page (`useStartPowerSources`, `localStorage`, defaults solar 400 W / charger 1000 W / load 1000 W). A stored value that is missing or malformed falls back to the default for that slot alone; an older save's charging `source` is ignored and only its scale kept.
_Avoid_: Side dial (the phone's dials are also side dials), gauge

**Ring**:
One of the **Dial**'s three concentric 270° bands, outermost first, cut at the cockpit dial's five angles. Each is the battery or one kind of tank (fresh, grey, black, fuel, LPG), chosen at Settings → General → Home page, defaulting to battery, fresh, grey. Colour is severity and nothing else, and there are only three: blue is fine, amber-500 (`#f59e0b`, not the theme's paler `--warning`) is an alert, and the theme's red (`--danger`) is wrong or bad. A tank ring follows the same tank alarm zones as its Tanks-page card (via `tankView`) and is also red at the wrong extreme with or without an alarm configured: empty for fresh water, fuel and LPG, full for grey and black water, a fault always. The battery ring is blue, amber from 40% state of charge down and red from 20% down (the Energy page already paints it red from 20%). The colours live in `start/cockpit/dialView.ts`. The battery ring also carries a soft white band (`BatteryPulse`) that always travels along its fill, from where the fill starts to where it ends, at the Energy page battery's pace and pause, whatever the battery is doing (not under reduced motion). The two outer ends of each ring (its start and its open end, not the cuts between segments) are rounded by the theme's `--radius` (`src/global.css`, 0.25rem = 4px, as `cornerRadius` in `arcs.ts`), and so is the end of the fill wherever the level stops, so they are as round as a card or a button (a fill shorter than its two corners is drawn square). Two rings may show the same source.
_Avoid_: Dial (a ring has no readout of its own; the readout is shared in the middle)

**Cockpit dial**:
A 270° arc gauge on the phone's Home page (`CockpitDial`, `start/cockpit/`; the Kiosk layout uses the **Dial**): a thin continuous outer ring, a value band and a wide track, the band and the track cut at the same five angles. Colour is the **Ring**'s: blue, amber-500 or red by severity and nothing else, so a tank dial follows the same tank alarm zones as its Tanks-page card (via `tankView`) and they cannot disagree; the battery dial is coloured by its charge as the Ring is, and carries the same travelling band as the **Ring**. All dials share one geometry, so the arc ends sit a fixed share of the dial's height above its bottom edge, and each dial is offset by that share to put every arc end on one baseline whatever its size.
_Avoid_: Gauge, speedometer, radial gauge (`RadialGauge` was the old Tanks-page component, since removed)

**Solar readout**:
The phone Home page's compact view of the van's `solar` entity (`renewvan/entity/solar/<id>/*`, hub schema `solar.schema.json`, published by `driver-venus` from Venus OS): a rising ramp of power bars with the live watts beside it, over the day's yield in kWh. Shown from the first controller whose `power_w` and `battery_voltage_v` have both arrived. The hub publishes no array nameplate, so there is no fixed 100%: the bars scale against the **session peak**, the highest `power_w` seen since the page loaded, held to at least 100 W so a dawn trickle cannot fill them. The reference therefore resets on reload, and the bars read full on the first reading of a session. A controller `charge_state` of `fault` shows the word "Fault" and lights nothing. It is a `meter` for assistive tech, never an `img`, so it is not mistaken for a cockpit dial. The accent colour is the same as the battery dial's; colour is not severity here.
_Avoid_: MPPT, PV (hardware jargon, not the entity name), solar dial (it is not a cockpit dial)
