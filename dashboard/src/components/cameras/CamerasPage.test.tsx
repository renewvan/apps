import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { CommandsContext } from '@/hooks/useCommands'
import type { Commands } from '@/types'
import { stubMatchMedia, type MatchMediaStub } from '@/test/matchMedia'
import { testLiveVan } from '@/test/liveVan'
import { LiveVanContext } from '@/hooks/useLiveVan'
import { CamerasPage } from './CamerasPage'

const kiosk = vi.hoisted(() => ({ isKiosk: false }))
vi.mock('@/lib/kiosk', () => kiosk)

type Player = HTMLElement & { mseCodecs: string; video: HTMLVideoElement }

/** The open stream starts playing over MSE with go2rtc's FLAC, as WS01 and the GP5 do. */
function playWithSound(container: HTMLElement): Player {
  const player = container.querySelector('renewvan-camera-stream') as Player
  player.mseCodecs = 'avc1.640029,flac'
  act(() => {
    player.video.dispatchEvent(new Event('playing'))
  })
  return player
}

const camera = (name: string, reachable: boolean) => ({
  driver: 'camera',
  name,
  reachable,
  stream_main: `${name.toLowerCase()}_main`,
  stream_sub: `${name.toLowerCase()}_sub`,
})

let media: MatchMediaStub | undefined
afterEach(() => {
  media?.restore()
  kiosk.isKiosk = false
  // The open camera lives in `?camera=`.
  window.history.replaceState(null, '', '/')
})

function renderAt(width: number) {
  media = stubMatchMedia(width)
  const van = testLiveVan({ cameras: { a: camera('Front', true), b: camera('Rear', false) } })
  return render(
    <LiveVanContext.Provider value={van}>
      <CamerasPage />
    </LiveVanContext.Provider>,
  )
}

describe('CamerasPage', () => {
  it('plays a live tile per camera on the kiosk and opens its main stream on a tap', async () => {
    const { container } = renderAt(1280)
    expect(container.querySelectorAll('renewvan-camera-stream')).toHaveLength(2)
    expect(
      within(screen.getByRole('button', { name: 'Open Rear' })).getByText('Not reachable'),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Open Front' }))

    expect(screen.getByRole('region', { name: 'Front' })).toBeInTheDocument()
    expect(container.querySelectorAll('renewvan-camera-stream')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close Front' }))
    expect(screen.getByRole('button', { name: 'Open Rear' })).toBeInTheDocument()
  })

  it('lists stills on a phone, playing nothing until a camera is opened', () => {
    const { container } = renderAt(390)
    expect(container.querySelectorAll('renewvan-camera-stream')).toHaveLength(0)
    const still = within(screen.getByRole('button', { name: 'Open Front' })).getByRole(
      'presentation',
    )
    expect(still.getAttribute('src')).toMatch(/^\/go2rtc\/api\/frame\.jpeg\?src=front_sub&t=\d+$/)
  })

  it('moves a pan/tilt camera from its open view by one step from the read-back position', async () => {
    media = stubMatchMedia(1280)
    const gp5 = {
      ...camera('Front', true),
      pan_deg: 119,
      tilt_deg: 85,
      pan_max_deg: 355,
      tilt_max_deg: 85,
    }
    const commands = { setCameraPan: vi.fn(), setCameraTilt: vi.fn(), homeCamera: vi.fn() }
    render(
      <CommandsContext.Provider value={commands as unknown as Commands}>
        <LiveVanContext.Provider value={testLiveVan({ cameras: { gp5, b: camera('Rear', true) } })}>
          <CamerasPage />
        </LiveVanContext.Provider>
      </CommandsContext.Provider>,
    )
    expect(screen.queryByRole('group', { name: /^Move/ })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Open Front' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pan right' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tilt down' }))
    await userEvent.click(screen.getByRole('button', { name: 'Home' }))

    expect(commands.setCameraPan).toHaveBeenCalledWith('gp5', 134)
    expect(commands.setCameraTilt).toHaveBeenCalledWith('gp5', 70)
    expect(commands.homeCamera).toHaveBeenCalledWith('gp5')
    // Already at the top of the tilt range.
    expect(screen.getByRole('button', { name: 'Tilt up' })).toBeDisabled()
  })

  it('opens muted and offers sound once the stream turns out to have it', async () => {
    const { container } = renderAt(1280)
    await userEvent.click(screen.getByRole('button', { name: 'Open Front' }))
    expect(screen.queryByRole('button', { name: 'Unmute Front' })).not.toBeInTheDocument()

    const player = playWithSound(container)
    expect(player.video.muted).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Unmute Front' }))
    expect(player.video.muted).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Mute Front' }))
    expect(player.video.muted).toBe(true)
  })

  it('offers no sound for a stream without audio, or on the kiosk', async () => {
    const { container, unmount } = renderAt(1280)
    await userEvent.click(screen.getByRole('button', { name: 'Open Front' }))
    const player = container.querySelector('renewvan-camera-stream') as Player
    act(() => {
      player.video.dispatchEvent(new Event('playing'))
    })
    expect(screen.queryByRole('button', { name: 'Unmute Front' })).not.toBeInTheDocument()
    unmount()
    media?.restore()
    window.history.replaceState(null, '', '/')

    kiosk.isKiosk = true
    const kioskView = renderAt(1280)
    await userEvent.click(screen.getByRole('button', { name: 'Open Front' }))
    playWithSound(kioskView.container)
    expect(screen.queryByRole('button', { name: 'Unmute Front' })).not.toBeInTheDocument()
  })

  it('shows no pad for a camera that cannot be moved', async () => {
    renderAt(1280)
    await userEvent.click(screen.getByRole('button', { name: 'Open Front' }))
    expect(screen.queryByRole('group', { name: 'Move Front' })).not.toBeInTheDocument()
  })

  it("opens the camera named in ?camera=, as a device page's Live view row asks", () => {
    window.history.replaceState(null, '', '/?page=cameras&camera=a')
    renderAt(1280)
    expect(screen.queryByRole('button', { name: 'Open Front' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Front' })).toBeTruthy()
  })
})
