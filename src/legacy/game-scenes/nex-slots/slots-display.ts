export const SLOT_SYMBOLS = ['J','Q','K','A','GEM','BELL','SEVEN','WILD','SCATTER'] as const
export type SlotSymbol = typeof SLOT_SYMBOLS[number]
export type PayingSlotSymbol = Exclude<SlotSymbol, 'WILD' | 'SCATTER'>
export type SlotsGrid = [SlotSymbol[], SlotSymbol[], SlotSymbol[], SlotSymbol[], SlotSymbol[]]
export type SlotsLineWin = { line: number; symbol: PayingSlotSymbol; count: 3 | 4 | 5; payout: number }
export const NEX_SLOTS_PAYLINES = [
  [0,0,0,0,0], [1,1,1,1,1], [2,2,2,2,2], [0,1,2,1,0], [0,2,2,2,0],
  [2,1,0,1,2], [2,0,0,0,2], [0,1,0,1,0], [2,1,2,1,2], [1,0,2,0,1],
] as const
export const NEX_SLOTS_PAYTABLE = {
  J: { 3: 4.33, 4: 13.99, 5: 45.1 }, Q: { 3: 4.33, 4: 13.99, 5: 45.1 },
  K: { 3: 7.55, 4: 22.55, 5: 73.1 }, A: { 3: 7.55, 4: 22.55, 5: 73.1 },
  GEM: { 3: 14, 4: 45.1, 5: 137.5 }, BELL: { 3: 22.55, 4: 73.1, 5: 225.6 },
  SEVEN: { 3: 36.55, 4: 137.5, 5: 456.5 },
} as const
