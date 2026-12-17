import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vite-plus/test'
import { storedPreference } from '@/test/preferences'
import { useAlertsEnabled } from '@/hooks/useAlertsEnabled'
import { dashboardVersion } from '@/version'
import type { UserEvent } from '@testing-library/user-event'
import {
  renderSettings,
  settingsRows,
  type RenderSettingsOptions,
  type SettingsOverrides,
} from '@/test/renderSettings'
import type { Tank } from '@/types'

const completeTank: Tank = {
  fluid_type: 'fresh_water',
  capacity_l: 100,
  level_pct: 62,
  status: 'ok',
  volume_since_full_l: 0,
  volume_since_empty_l: 0,
}

function rowNames() {
  return settingsRows().map((row) => row.textContent)
}

describe('SettingsPage top list', () => {
  it("lists Devices, General, Dashboard, Alerts, Connectivity, About and Van, the mobile app's order, with live descriptions", () => {
    renderSettings({}, { bus: { tanks: { fresh: completeTank }, batteries: { '1': {} as never } } })

    expect(rowNames()).toEqual([
      'Devices2 drivers',
      'GeneralPreferences, this device, firmware, demo mode',
      'DashboardScreen power, brightness, auto-sleep',
      'AlertsNotifications on',
      'ConnectivityRouter, Hub, Tailscale',
      'AboutVersion, licence, data credits',
      'VanVehicle information',
    ])
  })

  it('describes Devices as empty before any driver has published', () => {
    renderSettings()

    expect(screen.getByRole('button', { name: /^Devices/ })).toHaveTextContent(
      'No drivers connected',
    )
  })

  it('opens on the top list, titled Settings, with no back button', () => {
    renderSettings()

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(rowNames()).toHaveLength(7)
  })

  it('groups Dashboard, Alerts and Connectivity under Hub, then Van under Profile', () => {
    renderSettings()

    const rowsIn = (group: string) =>
      within(screen.getByRole('region', { name: group }))
        .getAllByRole('button')
        .map((row) => row.textContent)
    expect(rowsIn('Hub')).toEqual([
      'DashboardScreen power, brightness, auto-sleep',
      'AlertsNotifications on',
      expect.stringMatching(/^Connectivity/),
    ])
    // The kiosk's Advanced holds About alone: the Map row is the phone's.
    expect(rowsIn('Advanced')).toEqual(['AboutVersion, licence, data credits'])
    expect(rowsIn('Profile')).toEqual(['VanVehicle information'])
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['Hub', 'Advanced', 'Profile'])
  })
})

describe('SettingsPage Detections', () => {
  it("opens Frigate's UI in a new tab from Advanced when the hub serves it", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('0.18.4-e078001')),
    )
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    onTestFinished(() => open.mockRestore())
    const { user } = renderSettings()

    const advanced = screen.getByRole('region', { name: 'Advanced' })
    const row = await within(advanced).findByRole('button', { name: /^Detections/ })
    expect(within(advanced).getAllByRole('button')[0]).toBe(row)
    await user.click(row)
    expect(open).toHaveBeenCalledWith('/frigate/', '_blank', 'noopener')
  })

  it('has no Detections row where /frigate is not Frigate', async () => {
    const fetchMock = vi.fn(async () => new Response('<!doctype html>'))
    vi.stubGlobal('fetch', fetchMock)
    renderSettings()

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /^Detections/ })).not.toBeInTheDocument()
  })
})

describe('SettingsPage Van', () => {
  const field = (name: string) => screen.getByRole('textbox', { name })

  async function openVan(overrides: SettingsOverrides = {}) {
    const rendered = renderSettings(overrides)
    await rendered.user.click(screen.getByRole('button', { name: /^Van/ }))
    return rendered
  }

  it('opens with Name, Brand, Model, Kms. and Plate, in that order, under a Back button to Settings', async () => {
    await openVan()

    expect(screen.getByRole('heading', { name: 'Van' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    const labels = ['Name', 'Brand', 'Model', 'Kms.', 'Plate']
    const boxes = screen.getAllByRole('textbox')
    expect(boxes).toHaveLength(labels.length)
    expect(boxes).toEqual(labels.map(field))
  })

  it('shows the stored details', async () => {
    await openVan({
      van: {
        name: 'Bluey',
        brand: 'Fiat',
        model: 'Ducato',
        kms: '120000',
        plate: '1234 ABC',
        color: '',
      },
    })

    expect(field('Name')).toHaveValue('Bluey')
    expect(field('Plate')).toHaveValue('1234 ABC')
  })

  it('sends the van colour from a swatch, and the default blue clears it', async () => {
    const { user, value } = await openVan()

    await user.click(screen.getByRole('radio', { name: '#ef4444' }))
    expect(value.setVanDetail).toHaveBeenLastCalledWith('color', '#ef4444')

    await user.click(screen.getByRole('radio', { name: 'Default blue' }))
    expect(value.setVanDetail).toHaveBeenLastCalledWith('color', null)
  })

  it('sends a custom colour once, when the picker closes, not on every step of a drag', async () => {
    const { value } = await openVan()
    const picker = screen.getByLabelText('Custom colour')

    // Dragging in the system picker fires `input` on every step: the swatch follows, the hub hears nothing.
    fireEvent.input(picker, { target: { value: '#123456' } })
    fireEvent.input(picker, { target: { value: '#345678' } })
    expect(value.setVanDetail).not.toHaveBeenCalled()
    expect(screen.getByText('· #345678')).toBeInTheDocument()

    // Closing it fires the native `change`: the last colour is sent, once.
    fireEvent.change(picker, { target: { value: '#345678' } })
    expect(value.setVanDetail).toHaveBeenCalledExactlyOnceWith('color', '#345678')
  })

  it('sends a field once, on Enter, not on every keystroke', async () => {
    const { user, value } = await openVan()

    await user.type(field('Model'), 'Ducato')
    expect(value.setVanDetail).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    expect(value.setVanDetail).toHaveBeenCalledExactlyOnceWith('model', 'Ducato')
  })

  it('sends on leaving the field, trimmed', async () => {
    const { user, value } = await openVan()

    await user.type(field('Brand'), '  Fiat ')
    await user.tab()

    expect(value.setVanDetail).toHaveBeenCalledExactlyOnceWith('brand', 'Fiat')
  })

  it('clears a detail emptied by the owner', async () => {
    const { user, value } = await openVan({
      van: { name: 'Bluey', brand: '', model: '', kms: '', plate: '', color: '' },
    })

    await user.clear(field('Name'))
    await user.tab()

    expect(value.setVanDetail).toHaveBeenCalledExactlyOnceWith('name', null)
  })

  it('drops the edit on Escape', async () => {
    const { user, value } = await openVan()

    await user.type(field('Name'), 'Oops')
    await user.keyboard('{Escape}')

    expect(value.setVanDetail).not.toHaveBeenCalled()
  })

  it('does not send a field that was not changed', async () => {
    const { user, value } = await openVan({
      van: { name: 'Bluey', brand: '', model: '', kms: '', plate: '', color: '' },
    })

    await user.click(field('Name'))
    await user.tab()

    expect(value.setVanDetail).not.toHaveBeenCalled()
  })

  it("shows the details the hub shares, and another client's change as it arrives", async () => {
    const { rerenderSettings } = await openVan({
      van: { name: 'Bluey', brand: '', model: '', kms: '', plate: '', color: '' },
    })
    expect(field('Name')).toHaveValue('Bluey')

    rerenderSettings({
      van: { name: 'Bluey', brand: '', model: '', kms: '', plate: '1234 ABC', color: '' },
    })

    expect(field('Plate')).toHaveValue('1234 ABC')
  })
})

describe('SettingsPage drill-down', () => {
  it.each(['General', 'Connectivity', 'Devices'])(
    'opens %s with a Back button named Settings in place of the Settings title',
    async (label) => {
      const { user } = renderSettings({}, { bus: { tanks: { fresh: completeTank } } })

      await user.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }))

      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument()
    },
  )

  it('shows no placeholder or "not available" pages in the groups', async () => {
    const { user } = renderSettings()

    await user.click(screen.getByRole('button', { name: /^General/ }))
    expect(screen.queryByText(/not available/i)).not.toBeInTheDocument()
    expect(rowNames()).toEqual([
      'HomeHome view: Cockpit',
      'EnergyBatteries, power layout',
      'Controls5 groups',
      expect.stringMatching(/^Temperature/),
      expect.stringMatching(/^Map/),
      'AppearanceTheme: Dark',
      'FirmwareHub and dashboard versions',
    ])

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(screen.getByRole('button', { name: /^Connectivity/ }))
    expect(screen.queryByText(/not available/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/nothing to configure/i)).not.toBeInTheDocument()
    expect(settingsRows().map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Router/),
      expect.stringMatching(/^Hub/),
      expect.stringMatching(/^Tailscale/),
    ])
  })
})

describe('SettingsPage navigation bar', () => {
  it('walks back to the top list from a depth-1 page', async () => {
    const { user } = renderSettings()
    await user.click(screen.getByRole('button', { name: /^General/ }))

    await user.click(screen.getByRole('button', { name: 'Settings' }))

    expect(rowNames()).toHaveLength(7)
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('steps up exactly one level at a time, naming each parent', async () => {
    const { user } = renderSettings()
    await user.click(screen.getByRole('button', { name: /^General/ }))
    await user.click(screen.getByRole('button', { name: /^Home/ }))
    await user.click(screen.getByRole('radio', { name: 'Grid' }))
    await user.click(screen.getByRole('button', { name: /^Widgets/ }))
    expect(screen.getByRole('heading', { name: 'Widgets' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Home' }))
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'General' }))
    expect(screen.getByRole('heading', { name: 'General' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('puts the sleep button at the right of a subpage bar, and sleeps the display', async () => {
    const { user, value } = renderSettings()
    await user.click(screen.getByRole('button', { name: /^General/ }))

    const nav = screen.getByRole('navigation', { name: 'Settings navigation' })
    await user.click(within(nav).getByRole('button', { name: 'Sleep display' }))

    expect(value.setKioskDisplayPower).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('offers Wake while the display is off, and wakes it', async () => {
    const { user, value } = renderSettings({ displayPower: 'off' })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    const nav = screen.getByRole('navigation', { name: 'Settings navigation' })
    await user.click(within(nav).getByRole('button', { name: 'Wake display' }))

    expect(value.setKioskDisplayPower).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('puts the alert bell left of the sleep button, with the unseen count, and opens Alerts', async () => {
    const { user, value } = renderSettings({ unseenAlertCount: 3 })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    const nav = within(screen.getByRole('navigation', { name: 'Settings navigation' }))
    const bell = nav.getByRole('button', { name: 'Alerts, 3 active' })
    const sleep = nav.getByRole('button', { name: 'Sleep display' })
    expect(bell.compareDocumentPosition(sleep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await user.click(bell)
    expect(value.openAlerts).toHaveBeenCalledOnce()
  })
})

describe('SettingsPage Firmware', () => {
  const tankInfo = {
    driver: 'tank',
    product: 'Tank driver',
    source: 'ADS1115 (I2C)',
    publishes: ['tank'],
    version: 'v0.8.0',
  }

  async function openFirmware(
    options: RenderSettingsOptions = {},
    overrides: SettingsOverrides = {},
  ) {
    const rendered = renderSettings(overrides, options)
    await rendered.user.click(screen.getByRole('button', { name: /^General/ }))
    await rendered.user.click(screen.getByRole('button', { name: /^Firmware/ }))
    return rendered
  }

  const rows = () =>
    within(screen.getByLabelText('Firmware'))
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent])

  it('lists the hub first, then the dashboard, then one row per Driver', async () => {
    await openFirmware(
      {
        bus: {
          drivers: {
            tank: { info: tankInfo, health: 'online' },
            temperature: {
              info: {
                ...tankInfo,
                driver: 'temperature',
                product: 'Temperature driver',
                version: 'dev',
              },
              health: 'online',
            },
            router: {
              info: { ...tankInfo, driver: 'router', product: 'Router bridge', version: 'v0.1.0' },
              health: 'offline',
            },
            gps: { health: 'online' },
          },
        },
      },
      {
        hubStatus: { ip: '192.168.1.10', hostname: 'renewvan', version: 'v0.4.0-3-g6a77a25-dirty' },
      },
    )

    expect(rows()).toEqual([
      ['Hub', 'v0.4.0-3-g6a77a25-dirty'],
      ['Dashboard', `v${dashboardVersion}`],
      ['GPS', 'Unknown'],
      ['Router', 'offline, last seen v0.1.0'],
      ['Tank', 'v0.8.0'],
      ['Temperature', 'dev'],
    ])
  })

  it.each([
    ['the hub has not published yet', null],
    ['the hub plugin predates the version field', { ip: '192.168.1.10', hostname: 'renewvan' }],
  ])('reads the hub as Unknown while %s', async (_, hubStatus) => {
    await openFirmware({}, { hubStatus })

    expect(rows()).toEqual([
      ['Hub', 'Unknown'],
      ['Dashboard', `v${dashboardVersion}`],
    ])
  })

  it('has no drill-in: it is read-only', async () => {
    await openFirmware({ bus: { drivers: { tank: { info: tankInfo, health: 'online' } } } })

    expect(within(screen.getByLabelText('Firmware')).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('SettingsPage General groups', () => {
  async function openGeneral() {
    const rendered = renderSettings()
    await rendered.user.click(screen.getByRole('button', { name: /^General/ }))
    return rendered
  }

  it("groups the pages under Preferences, Appearance under This device, then Firmware under System, as the mobile app's", async () => {
    await openGeneral()

    const rowsIn = (name: string) =>
      within(screen.getByRole('region', { name }))
        .getAllByRole('button')
        .map((row) => row.textContent)
    expect(rowsIn('System')).toEqual(['FirmwareHub and dashboard versions'])
    expect(rowsIn('Preferences')).toHaveLength(5)
    expect(rowsIn('This device')).toEqual(['AppearanceTheme: Dark'])
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['Preferences', 'This device', 'System'])
  })

  it('opens Firmware under General with the dashboard version', async () => {
    const { user } = await openGeneral()

    await user.click(screen.getByRole('button', { name: /^Firmware/ }))

    expect(screen.getByRole('button', { name: 'General' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Firmware' })).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Firmware')).getByText(`v${dashboardVersion}`),
    ).toBeVisible()
  })
})

describe('SettingsPage About', () => {
  async function openAbout() {
    const rendered = renderSettings()
    await rendered.user.click(screen.getByRole('button', { name: /^About/ }))
    return rendered
  }

  it('sits under Advanced, and no longer under General', async () => {
    const { user } = renderSettings()

    expect(
      within(screen.getByRole('region', { name: 'Advanced' })).getByRole('button', {
        name: /^About/,
      }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^General/ }))
    expect(screen.queryByRole('button', { name: /^About/ })).not.toBeInTheDocument()
  })

  it('shows the app, its version, licence and source, with Back to Settings', async () => {
    await openAbout()

    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('About'))
        .getAllByRole('term')
        .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
    ).toEqual([
      ['App', 'Renewvan'],
      ['Version', `v${dashboardVersion}`],
      ['Licence', 'MIT'],
      ['Data credits', ''],
      ['Source', 'github.com/renewvan/apps'],
    ])
    expect(screen.queryByText('© OpenStreetMap contributors')).not.toBeInTheDocument()
    // No OTA: a new dashboard only comes with a hub deploy.
    expect(screen.queryByRole('button', { name: /update/i })).not.toBeInTheDocument()
  })

  it('opens Data credits on a page of its own, linking to the OpenStreetMap copyright page', async () => {
    const { user } = await openAbout()

    await user.click(screen.getByRole('button', { name: 'Data credits' }))

    expect(screen.getByRole('heading', { name: 'Data credits' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'About' })).toBeInTheDocument()
    expect(screen.getByText('© OpenStreetMap contributors')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /openstreetmap\.org\/copyright/ })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/copyright',
    )
    expect(screen.getByText('Protomaps')).toBeInTheDocument()
    expect(screen.getByText('Natural Earth')).toBeInTheDocument()
    expect(screen.getByText('ESA WorldCover')).toBeInTheDocument()
  })

  it('opens from a ?view=about link', () => {
    renderSettings({}, { url: '/?page=settings&view=about' })

    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument()
  })
})

describe('SettingsPage Alerts', () => {
  async function openAlerts(user: UserEvent) {
    await user.click(screen.getByRole('button', { name: /^AlertsNotifications/ }))
  }

  it.each([
    [true, 'Notifications on'],
    [false, 'Notifications off'],
  ])('describes the Alerts row from the preference (%s)', async (alertsEnabled, text) => {
    renderSettings({ alertsEnabled })

    expect(screen.getByRole('button', { name: /^AlertsNotifications/ })).toHaveTextContent(text)
  })

  it('shows a labelled switch that reflects the preference', async () => {
    const { user } = renderSettings({ alertsEnabled: true })

    await openAlerts(user)

    expect(screen.getByRole('heading', { name: 'Alerts' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Show alert notifications' })).toBeChecked()
  })

  it('shows the switch off when notifications are off', async () => {
    const { user } = renderSettings({ alertsEnabled: false })

    await openAlerts(user)

    expect(screen.getByRole('switch', { name: 'Show alert notifications' })).not.toBeChecked()
  })

  it('reports false when switched off', async () => {
    const { user } = renderSettings({ alertsEnabled: true })
    await openAlerts(user)

    await user.click(screen.getByRole('switch', { name: 'Show alert notifications' }))

    expect(storedPreference(useAlertsEnabled)).toBe(false)
  })

  it('reports true when switched on', async () => {
    const { user } = renderSettings({ alertsEnabled: false })
    await openAlerts(user)

    await user.click(screen.getByRole('switch', { name: 'Show alert notifications' }))

    expect(storedPreference(useAlertsEnabled)).toBe(true)
  })

  it('toggles when the label text is tapped, not only the control', async () => {
    const { user } = renderSettings({ alertsEnabled: true })
    await openAlerts(user)

    await user.click(screen.getByText('Show alert notifications'))

    expect(storedPreference(useAlertsEnabled)).toBe(false)
  })

  it('reads an unreported armed switch as armed, as the hub does, and disarms it', async () => {
    const setArmed = vi.fn()
    const { user } = renderSettings({ armed: null, setArmed })
    await openAlerts(user)

    await user.click(screen.getByRole('switch', { name: /^Person alerts/ }))

    expect(setArmed).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('arms a disarmed hub', async () => {
    const setArmed = vi.fn()
    const { user } = renderSettings({ armed: false, setArmed })
    await openAlerts(user)

    await user.click(screen.getByRole('switch', { name: /^Person alerts/ }))

    expect(setArmed).toHaveBeenCalledExactlyOnceWith(true)
  })
})

describe('SettingsPage Demo mode', () => {
  it.each([
    [false, true],
    [true, false],
  ])('reports %s -> %s when its whole row is tapped, inline in General', async (demoMode, next) => {
    const setDemoMode = vi.fn()
    const { user } = renderSettings({ demoMode, setDemoMode })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    const row = screen.getByRole('switch', { name: /^Demo mode/ })
    expect(row.matches(':checked')).toBe(demoMode)
    await user.click(screen.getByText('Demo mode'))

    expect(setDemoMode).toHaveBeenCalledExactlyOnceWith(next)
  })
})

describe('SettingsPage pin navbar', () => {
  /** Settings › Hub › Dashboard, where the Navigation group holds the pin. */
  async function openDashboard(overrides: Parameters<typeof renderSettings>[0] = {}) {
    const rendered = renderSettings(overrides)
    await rendered.user.click(screen.getByRole('button', { name: /^Dashboard/ }))
    return rendered
  }

  it('is hidden unless the shell offers a pin', async () => {
    await openDashboard()

    expect(screen.queryByRole('switch', { name: /Pin navbar/ })).not.toBeInTheDocument()
  })

  it('is in the Navigation group of Dashboard', async () => {
    await openDashboard({ navPinned: false, setNavPinned: vi.fn() })

    const navigation = screen.getByRole('region', { name: 'Navigation' })
    expect(within(navigation).getByRole('switch', { name: /Pin navbar/ })).toBeInTheDocument()
  })

  it('is no longer on General', async () => {
    const { user } = renderSettings({ navPinned: false, setNavPinned: vi.fn() })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    expect(screen.queryByText('Pin navbar')).not.toBeInTheDocument()
  })

  it('reports the pin it is switched to', async () => {
    const setNavPinned = vi.fn()
    const { user } = await openDashboard({ navPinned: false, setNavPinned })

    await user.click(screen.getByText('Pin navbar'))

    expect(setNavPinned).toHaveBeenCalledExactlyOnceWith(true)
  })
})

describe('SettingsPage Demo pill', () => {
  it.each([
    ['kiosk', undefined],
    ['phone', 390],
  ])('turns Demo mode off when the subpage bar pill is tapped on the %s', async (_name, width) => {
    const setDemoMode = vi.fn()
    const { user } = renderSettings({ demoMode: true, setDemoMode }, { width })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    await user.click(screen.getByRole('button', { name: /turn demo mode off/i }))

    expect(setDemoMode).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('shows no pill while Demo mode is off', async () => {
    const { user } = renderSettings({ demoMode: false })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    expect(screen.queryByRole('button', { name: /turn demo mode off/i })).not.toBeInTheDocument()
  })
})
