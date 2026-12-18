import { capabilitiesOf } from '@renewvan/core/drivers'
import { emptyRenewvanBusState, type RenewvanBusState } from '@/types'
import { availableLevelsPages, resolveLevelsPage } from './pages'

function capabilities(partial: Partial<RenewvanBusState>) {
  return capabilitiesOf({ ...emptyRenewvanBusState, ...partial })
}

describe('availableLevelsPages', () => {
  it('shows only the pills whose capability is present', () => {
    const pages = availableLevelsPages(capabilities({ temperatures: { outside: {} as never } }))
    expect(pages.map((page) => page.id)).toEqual(['temperature'])
    expect(availableLevelsPages(capabilities({ solar: { roof: {} as never } }))).toEqual([])
  })

  it('keeps every present page in the fixed order', () => {
    const pages = availableLevelsPages(
      capabilities({
        temperatures: { outside: {} as never },
        tanks: { fresh: {} as never },
      }),
    )
    expect(pages.map((page) => page.id)).toEqual(['tanks', 'temperature'])
  })

  it('keeps an offline capability present', () => {
    const pages = availableLevelsPages(
      capabilities({
        drivers: {
          tank: {
            health: 'offline',
            info: {
              driver: 'tank',
              product: 'Tank',
              source: 'test',
              version: 'v1',
              publishes: ['tank'],
            },
          },
        },
      }),
    )
    expect(pages.map((page) => page.id)).toEqual(['tanks'])
  })
})

describe('resolveLevelsPage', () => {
  const pages = availableLevelsPages(capabilities({ temperatures: { outside: {} as never } }))

  it('keeps the chosen page when it is present', () => {
    expect(resolveLevelsPage(pages, 'temperature')).toBe('temperature')
  })

  it('falls back to the first present page when the chosen one is absent', () => {
    expect(resolveLevelsPage(pages, 'tanks')).toBe('temperature')
  })

  it('is undefined when no page is present', () => {
    expect(resolveLevelsPage([], 'tanks')).toBeUndefined()
  })
})
