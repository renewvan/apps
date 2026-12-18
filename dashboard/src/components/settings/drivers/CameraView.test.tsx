import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { renderSettings } from '@/test/renderSettings'
import type { RenewvanBusState } from '@/types'

const camera = { driver: 'camera', stream_main: 'gp5_main', stream_sub: 'gp5_sub' }

const bus: Partial<RenewvanBusState> = {
  drivers: {
    camera: {
      health: 'online',
      info: {
        driver: 'camera',
        product: 'Camera driver',
        source: 'https://github.com/renewvan/driver-camera',
        publishes: ['camera'],
        version: 'v0.4.0',
      },
    },
  },
  cameras: {
    gp5: {
      ...camera,
      name: 'Front camera',
      reachable: true,
      ip: '192.0.2.20',
      model: 'GP5',
      stream_main_format: { video: 'H264', width: 1920, height: 1080, fps: 20, audio: 'PCMA' },
      stream_sub_format: { video: 'H264', width: 640, height: 360, audio: null },
      detecting: true,
    },
    ws01: { ...camera, stream_main: 'ws01_main', stream_sub: 'ws01_sub', reachable: false },
  },
}

/** Settings › Devices › Camera driver › <camera>. */
async function openCamera(name: RegExp) {
  const rendered = renderSettings({}, { bus })
  await rendered.user.click(screen.getByRole('button', { name: /^Devices/ }))
  await rendered.user.click(screen.getByRole('button', { name: /^Camera/ }))
  await rendered.user.click(screen.getByRole('button', { name }))
  return rendered
}

const rows = () =>
  within(screen.getByLabelText('Camera details'))
    .getAllByRole('term')
    .map((term) => [term.textContent, term.nextElementSibling?.textContent])

describe('Settings › Devices › Camera', () => {
  it("lists one row per camera, each opening that camera's page", async () => {
    await openCamera(/^Front camera/)
    expect(rows()).toEqual([
      ['Status', 'Reachable'],
      ['IP address', '192.0.2.20'],
      ['Model', 'GP5'],
      ['Main stream', '1080p · 20 fps · H.264 · G.711 audio'],
      ['Sub stream', '360p · H.264 · no audio'],
      ['Person detection', 'On'],
      ['Last Detection', 'None yet'],
    ])
  })

  it('shows — for the streams of an unreachable camera', async () => {
    await openCamera(/^ws01/)
    expect(rows()).toContainEqual(['Status', 'Not reachable'])
    expect(rows()).toContainEqual(['Main stream', '—'])
  })

  it('opens the camera live from its Live view row', async () => {
    const { user, value } = await openCamera(/^Front camera/)
    await user.click(screen.getByRole('button', { name: 'Live view' }))
    expect(value.openCamera).toHaveBeenCalledWith('gp5')
  })
})
