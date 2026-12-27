export const zones = ['player-a','pp-a','pp-b','player-b'] as const
export type TpZone = typeof zones[number]
export type TpBets = Record<TpZone, number>
export const empty = (): TpBets => ({ 'player-a': 0, 'pp-a': 0, 'pp-b': 0, 'player-b': 0 })
