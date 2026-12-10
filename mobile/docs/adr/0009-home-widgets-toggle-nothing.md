# Home widgets toggle nothing

Home (the app's Home tab and the dashboard's phone Start page, [0005](0005-home-shows-the-dashboards-phone-widgets.md)) is glanced at and scrolled with a thumb, so a stray tap there must not turn a feature on or off. A Home widget never enables, disables or chooses anything: the setting lives on the widget's own page and in Settings, and the widget only shows it.

- **Energy:** the Primary battery is chosen on the Energy page (its source button) or in Settings › Energy, never from the Energy widget's source label.
- **Heater:** the heater's commands switch (`commands_enabled`) is on the Climate tab / Heater page and in Settings › Devices, not on the Heater widget. The widget's info line still says when commands are off.

A widget may still operate what is already enabled (the heater's Start/Stop, dial and modes), and may open the page or the device in Settings.

## Considered options

- **Keep the toggles on Home behind a confirmation.** Rejected: a dialog on Home is still one tap from a change, and the same choice in three places is three things to keep in step.

## Consequences

- A new Home widget draws a setting read-only, with at most a link to where it is changed.
- The rule holds in both apps: a widget shared between them drops the same controls in each.
