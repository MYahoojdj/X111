// Cosmetic spectator deals only. Money rounds always display the server receipt.
type Card = { rank: number; suit: number }
const value = (rank: number) => rank === 0 ? 14 : rank + 1
function score(hand: Card[]): number[] {
  const [hi, mid, lo] = hand.map(c => value(c.rank)).sort((a, b) => b - a)
  const flush = hand.every(c => c.suit === hand[0].suit)
  const sequence = hi === 14 && mid === 3 && lo === 2 ? 13.5 : hi - 1 === mid && mid - 1 === lo ? hi : 0
  if (hi === lo) return [5, hi, 0, 0]
  if (sequence) return [flush ? 4 : 3, sequence, 0, 0]
  if (flush) return [2, hi, mid, lo]
  if (hi === mid) return [1, hi, lo, 0]
  if (mid === lo) return [1, mid, hi, 0]
  return [0, hi, mid, lo]
}
export function spectatorDeal() {
  const deck = Array.from({ length: 52 }, (_, i) => ({ rank: i % 13, suit: Math.floor(i / 13) }))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  const handA = [deck[0], deck[2], deck[4]], handB = [deck[1], deck[3], deck[5]]
  const a = score(handA), b = score(handB)
  const difference = a.map((v, i) => v - b[i]).find(v => v !== 0) ?? 0
  if (!difference) return spectatorDeal()
  return { handA, handB, catA: a[0], catB: b[0], winner: difference > 0 ? 'player-a' : 'player-b' }
}
