/** One credit the basemap's data owes: who, under what licence, and where its terms are read. */
export interface MapCredit {
  name: string
  licence: string
  url?: string
}

/**
 * The basemap's data credits, shown by each app's Settings › About and the mobile map's credits
 * dialog. The ODbL asks OpenStreetMap's to link to its copyright page.
 */
export const MAP_CREDITS: readonly MapCredit[] = [
  {
    name: '© OpenStreetMap contributors',
    licence: 'ODbL',
    url: 'https://www.openstreetmap.org/copyright',
  },
  { name: 'Protomaps', licence: 'BSD-3-Clause, CC0', url: 'https://protomaps.com' },
  { name: 'Natural Earth', licence: 'Public domain' },
  { name: 'ESA WorldCover', licence: 'CC BY 4.0' },
]

/** A credit's link as shown: `openstreetmap.org/copyright`, `protomaps.com`. */
export function creditLinkLabel(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '')
}
