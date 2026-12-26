/** Whole percentages that always add up to 100 (all zero if nobody voted). */
export function toShares(picks: number[]) {
  const total = picks.reduce((sum, count) => sum + count, 0)
  if (total === 0) return picks.map(() => 0)

  const exact = picks.map((count) => (count * 100) / total)
  const shares = exact.map(Math.floor)
  const spare = 100 - shares.reduce((sum, share) => sum + share, 0)
  // The points lost to rounding down go to the largest remainders.
  exact
    .map((value, index) => ({ index, rest: value - shares[index] }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, spare)
    .forEach(({ index }) => (shares[index] += 1))
  return shares
}
