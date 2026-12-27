export type SevenSide = 'under' | 'seven' | 'over'
export const SEVEN_SIDES: SevenSide[] = ['under', 'seven', 'over']
export const SEVEN_COMBOS: Record<SevenSide, number> = { under: 15, seven: 6, over: 15 }
