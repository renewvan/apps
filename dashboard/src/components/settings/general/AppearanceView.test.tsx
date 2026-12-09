import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { renderSettings } from '@/test/renderSettings'
import { storedPreference } from '@/test/preferences'
import { useTheme } from '@/hooks/useTheme'

async function openAppearance(overrides: Parameters<typeof renderSettings>[0] = {}) {
  const rendered = renderSettings(overrides)
  await rendered.user.click(screen.getByRole('button', { name: /^General/ }))
  await rendered.user.click(screen.getByRole('button', { name: /^Appearance/ }))
  return rendered
}

describe('Settings › General › This device › Appearance', () => {
  it('is a This device row in General that names the theme, under a Back button to General', async () => {
    const { user } = renderSettings({ theme: 'light' })
    await user.click(screen.getByRole('button', { name: /^General/ }))

    expect(screen.getByRole('button', { name: /^Appearance/ })).toHaveTextContent('Theme: Light')
    await user.click(screen.getByRole('button', { name: /^Appearance/ }))

    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'General' })).toBeInTheDocument()
  })

  describe('theme', () => {
    it.each([
      ['system', 'System'],
      ['dark', 'Dark'],
      ['light', 'Light'],
    ] as const)('shows the %s theme as the selected choice', async (theme, label) => {
      await openAppearance({ theme })

      expect(screen.getByRole('radio', { name: label })).toBeChecked()
    })

    it('sends System when it is picked', async () => {
      const { user } = await openAppearance({ theme: 'dark' })

      await user.click(screen.getByRole('radio', { name: 'System' }))

      expect(storedPreference(useTheme)).toBe('system')
    })

    it('sends the other theme when it is picked', async () => {
      const { user } = await openAppearance({ theme: 'dark' })

      await user.click(screen.getByRole('radio', { name: 'Light' }))

      expect(storedPreference(useTheme)).toBe('light')
    })

    it('sends nothing when the selected theme is tapped again', async () => {
      const { user } = await openAppearance({ theme: 'dark' })

      await user.click(screen.getByRole('radio', { name: 'Dark' }))

      expect(storedPreference(useTheme)).toBe('dark')
    })
  })
})
