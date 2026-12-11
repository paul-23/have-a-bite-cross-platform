export function codiciaPayout(amount, quota, bust) {
  const excess = Math.max(0, amount - quota);
  const penalty = Math.ceil(excess / 2) + 3 * Math.max(0, amount - 2 * quota) + (bust ? excess : 0);
  const paid = bust && excess > 0 ? 0 : amount;
  return { paid, penalty, net: paid - penalty };
}
