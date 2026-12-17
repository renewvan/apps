import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { stubMatchMedia, type MatchMediaStub } from '@/test/matchMedia'
import { testLiveVan } from '@/test/liveVan'
import { LiveVanContext } from '@/hooks/useLiveVan'
import { CamerasPage } from './CamerasPage'

const camera = (name: string, reachable: boolean) => ({
  driver: 'camera',
  name,
  reachable,
  stream_main: `${name.toLowerCase()}_main`,
  stream_sub: `${name.toLowerCase()}_sub`,
})

let media: MatchMediaStub | undefined
afterEach(() => media?.restore())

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
})
