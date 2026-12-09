import type { Capability, EntityType } from '@renewvan/core/drivers'

export type EnergyCard = 'power' | 'battery' | 'starter' | 'solar' | 'chargers'

export const ENERGY_CARD_LABELS: Record<EnergyCard, string> = {
  power: 'Power',
  battery: 'Battery',
  starter: 'Starter battery',
  solar: 'Solar production',
  chargers: 'Chargers',
}

/**
 * The Energy cards the van has, in their default order: a battery gives the flow and the dial, and
 * a reporting starter battery (`hasStarter`) its own card after them.
 */
export function energyCards(
  capabilities: Record<EntityType, Capability>,
  hasStarter = false,
): EnergyCard[] {
  const cards: [EnergyCard, EntityType][] = [
    ['power', 'battery'],
    ['battery', 'battery'],
    ['starter', 'battery'],
    ['solar', 'solar'],
    ['chargers', 'charger'],
  ]
  return cards
    .filter(([id, type]) =>
      id === 'starter' ? hasStarter : capabilities[type].state === 'present',
    )
    .map(([id]) => id)
}
