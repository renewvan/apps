import { act, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { renderSettings } from '@/test/renderSettings'

async function openDashboard(
  overrides: Parameters<typeof renderSettings>[0] = {},
  options: Parameters<typeof renderSettings>[1] = {},
) {
  const rendered = renderSettings(overrides, options)
  await rendered.user.click(screen.getByRole('button', { name: /^Dashboard/ }))
  return rendered
}

describe('Settings › Hub › Dashboard', () => {
  it('is reached from a Hub row described as Screen power, brightness, auto-sleep', async () => {
    const { user } = renderSettings()

    expect(screen.getByRole('button', { name: /^Dashboard/ })).toHaveTextContent(
      'Screen power, brightness, auto-sleep',
    )

    await user.click(screen.getByRole('button', { name: /^Dashboard/ }))

    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('shows the live brightness readout and slider', async () => {
    await openDashboard({ brightness: 42 })

    expect(screen.getByText('42%')).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Brightness' })).toHaveValue('42')
  })

  describe('groups', () => {
    it("holds Screen then Auto-sleep, as the mobile app's Dashboard screen", async () => {
      await openDashboard({ autoSleepEnabled: false })

      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
        'Screen',
        'Auto-sleep',
      ])
      const screenGroup = within(screen.getByRole('region', { name: 'Screen' }))
      expect(screenGroup.getByRole('switch', { name: /^Screen on/ })).toBeInTheDocument()
      expect(screenGroup.getByRole('slider', { name: 'Brightness' })).toBeInTheDocument()
      const autoSleep = within(screen.getByRole('region', { name: 'Auto-sleep' }))
      expect(autoSleep.getByRole('switch', { name: 'Auto-sleep' })).toBeInTheDocument()
      expect(screen.queryByRole('radiogroup', { name: 'Theme' })).not.toBeInTheDocument()
    })

    it('adds Navigation with the navbar pin in a dev kiosk', async () => {
      await openDashboard({ navPinned: false, setNavPinned: () => {} })

      const navigation = within(screen.getByRole('region', { name: 'Navigation' }))
      expect(navigation.getByRole('switch', { name: /^Pin navbar/ })).toBeInTheDocument()
    })
  })

  describe('screen on', () => {
    it('reads the kiosk display power, and sleeps the screen when switched off', async () => {
      const { user, value } = await openDashboard({ displayPower: 'on' })

      const row = screen.getByRole('switch', { name: /^Screen on/ })
      expect(row).toBeChecked()
      expect(row).toHaveAccessibleName(/Awake/)

      await user.click(row)

      expect(value.setKioskDisplayPower).toHaveBeenCalledExactlyOnceWith(false)
    })

    it('wakes an asleep screen', async () => {
      const { user, value } = await openDashboard({ displayPower: 'off' })

      await user.click(screen.getByRole('switch', { name: /^Screen on/ }))

      expect(value.setKioskDisplayPower).toHaveBeenCalledExactlyOnceWith(true)
    })

    it('is disabled until the kiosk has reported its screen', async () => {
      await openDashboard({ displayPower: null })

      expect(screen.getByRole('switch', { name: /^Screen on/ })).toBeDisabled()
    })
  })

  describe('brightness', () => {
    it('sends exactly one command per keyboard step', async () => {
      const { user, value } = await openDashboard({ brightness: 70 })

      act(() => screen.getByRole('slider', { name: 'Brightness' }).focus())
      await user.keyboard('{ArrowRight}')

      // A key press fires both `onChange` and `onChangeEnd`; only one may publish.
      expect(value.setKioskBrightness).toHaveBeenCalledExactlyOnceWith(71)
    })

    it('sends one command for every further step', async () => {
      const { user, value } = await openDashboard({ brightness: 70 })

      act(() => screen.getByRole('slider', { name: 'Brightness' }).focus())
      await user.keyboard('{ArrowLeft}{PageUp}')

      expect(value.setKioskBrightness).toHaveBeenCalledTimes(2)
      expect(value.setKioskBrightness).toHaveBeenNthCalledWith(1, 69)
      expect(value.setKioskBrightness).toHaveBeenNthCalledWith(2, 80)
    })
  })

  describe('auto-sleep', () => {
    it('toggles from the whole row, including its label, and sends the new value', async () => {
      const { user, value } = await openDashboard({ autoSleepEnabled: false })

      const group = within(screen.getByRole('region', { name: 'Auto-sleep' }))
      await user.click(group.getByText('Auto-sleep', { selector: ':not(h2)' }))

      expect(value.setKioskAutoSleepEnabled).toHaveBeenCalledExactlyOnceWith(true)
    })

    it('sends false when turned off', async () => {
      const { user, value } = await openDashboard({ autoSleepEnabled: true })

      await user.click(screen.getByRole('switch', { name: /^Auto-sleep/ }))

      expect(value.setKioskAutoSleepEnabled).toHaveBeenCalledExactlyOnceWith(false)
    })
  })

  describe('sleep after', () => {
    it('is hidden while auto-sleep is off', async () => {
      await openDashboard({ autoSleepEnabled: false })

      expect(screen.queryByRole('radiogroup', { name: 'Sleep after' })).not.toBeInTheDocument()
    })

    it('offers 1m 5m 15m 30m with the retained value selected while auto-sleep is on', async () => {
      await openDashboard({ autoSleepEnabled: true, autoSleepTimeoutMinutes: 15 })

      const group = screen.getByRole('radiogroup', { name: 'Sleep after' })
      expect(group).toBeInTheDocument()
      expect(
        within(group)
          .getAllByRole('radio')
          .map((radio) => radio.textContent),
      ).toEqual(['1m', '5m', '15m', '30m'])
      expect(screen.getByRole('radio', { name: '15m' })).toBeChecked()
      expect(screen.getByRole('radio', { name: '5m' })).not.toBeChecked()
    })

    it('sends the new timeout when another value is picked', async () => {
      const { user, value } = await openDashboard({
        autoSleepEnabled: true,
        autoSleepTimeoutMinutes: 5,
      })

      await user.click(screen.getByRole('radio', { name: '30m' }))

      expect(value.setKioskAutoSleepTimeoutMinutes).toHaveBeenCalledExactlyOnceWith(30)
    })

    it('sends nothing when the selected value is tapped again', async () => {
      const { user, value } = await openDashboard({
        autoSleepEnabled: true,
        autoSleepTimeoutMinutes: 5,
      })

      await user.click(screen.getByRole('radio', { name: '5m' }))

      expect(value.setKioskAutoSleepTimeoutMinutes).not.toHaveBeenCalled()
    })
  })

  describe('before the hub has published', () => {
    it('shows a dash and disables the slider and switch', async () => {
      await openDashboard({
        brightness: null,
        autoSleepEnabled: null,
        autoSleepTimeoutMinutes: null,
      })

      expect(screen.getByText('—')).toBeInTheDocument()
      expect(screen.getByRole('slider', { name: 'Brightness' })).toBeDisabled()
      expect(screen.getByRole('switch', { name: 'Auto-sleep' })).toBeDisabled()
      expect(screen.queryByRole('radiogroup', { name: 'Sleep after' })).not.toBeInTheDocument()
    })

    it('disables the timeout picker when auto-sleep is on but its timeout is unknown', async () => {
      await openDashboard({ autoSleepEnabled: true, autoSleepTimeoutMinutes: null })

      for (const radio of within(
        screen.getByRole('radiogroup', { name: 'Sleep after' }),
      ).getAllByRole('radio')) {
        expect(radio).toBeDisabled()
        expect(radio).not.toBeChecked()
      }
    })
  })
})
