import { describe, expect, it } from 'vite-plus/test'
import {
  EMPTY_VAN_DETAILS,
  localVanDetailsToShare,
  readVanDetails,
  vanDetailValue,
} from './vanDetails'

describe('readVanDetails', () => {
  it('reads nothing usable as every field empty', () => {
    for (const stored of [undefined, null, 'x', 4]) {
      expect(readVanDetails(stored)).toEqual(EMPTY_VAN_DETAILS)
    }
  })

  it('keeps each text field and the valid ones when another has the wrong type', () => {
    expect(readVanDetails({ name: 'Bluey', plate: 7, kms: '12 000 km' })).toEqual({
      ...EMPTY_VAN_DETAILS,
      name: 'Bluey',
      kms: '12 000 km',
    })
  })

  it('keeps a #rrggbb colour (any case) and drops anything else', () => {
    expect(readVanDetails({ color: '#ef4444' }).color).toBe('#ef4444')
    expect(readVanDetails({ color: '#EF4444' }).color).toBe('#EF4444')
    for (const color of ['red; x', '#fff', 'ef4444', 3]) {
      expect(readVanDetails({ color }).color).toBe('')
    }
  })
})

describe('vanDetailValue', () => {
  it('sends what was typed trimmed, and an empty field as null to clear it', () => {
    expect(vanDetailValue('  Bluey ')).toBe('Bluey')
    expect(vanDetailValue('   ')).toBeNull()
    expect(vanDetailValue('')).toBeNull()
  })

  it("cuts a detail to the hub's 64 characters, with no trailing space left by the cut", () => {
    expect(vanDetailValue('x'.repeat(70))).toBe('x'.repeat(64))
    expect(vanDetailValue(`${'x'.repeat(63)} y`)).toBe('x'.repeat(63))
  })

  it('counts characters as the hub does, so the cut never splits an emoji in half', () => {
    // 🚐 is two UTF-16 units but one character: 63 letters and the van fit the hub's 64.
    expect(vanDetailValue(`${'x'.repeat(63)}🚐`)).toBe(`${'x'.repeat(63)}🚐`)
    // One letter more and the cut falls on the van: it drops whole, leaving no lone surrogate.
    expect(vanDetailValue(`${'x'.repeat(64)}🚐`)).toBe('x'.repeat(64))
  })
})

describe('localVanDetailsToShare', () => {
  const local = { ...EMPTY_VAN_DETAILS, name: ' Bluey ', plate: '1234 ABC', color: '#ef4444' }

  it("shares a client's own details, filled-in ones only, while the hub has none", () => {
    expect(localVanDetailsToShare(local, EMPTY_VAN_DETAILS)).toEqual([
      ['name', 'Bluey'],
      ['plate', '1234 ABC'],
      ['color', '#ef4444'],
    ])
  })

  it('shares nothing until the hub has published its details', () => {
    expect(localVanDetailsToShare(local, null)).toEqual([])
  })

  it('shares nothing once the hub has any detail: the van the others see wins', () => {
    expect(localVanDetailsToShare(local, { ...EMPTY_VAN_DETAILS, model: 'Crafter' })).toEqual([])
  })

  it('shares only the filled-in details of a partly filled copy, each as it would be sent', () => {
    const partly = { ...EMPTY_VAN_DETAILS, name: '   ', plate: ' AB-123 ', model: 'y'.repeat(70) }

    // A blank detail is never sent: a send of nothing is a null, which clears it on the hub.
    expect(localVanDetailsToShare(partly, EMPTY_VAN_DETAILS)).toEqual([
      ['model', 'y'.repeat(64)],
      ['plate', 'AB-123'],
    ])
  })

  it('shares nothing when the client kept nothing', () => {
    expect(localVanDetailsToShare(EMPTY_VAN_DETAILS, EMPTY_VAN_DETAILS)).toEqual([])
  })
})
