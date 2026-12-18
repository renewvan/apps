import { tabBarHeight } from './tabBarHeight'

describe('tabBarHeight', () => {
  it('is what the tabs root has below a tab page', () => {
    expect(tabBarHeight(915, 811)).toBe(104)
  })

  it('reads 0 until both heights are known, and when the bar floats over the page (iOS)', () => {
    expect(tabBarHeight(0, 811)).toBe(0)
    expect(tabBarHeight(915, 0)).toBe(0)
    expect(tabBarHeight(915, 915)).toBe(0)
  })
})
