// Token / cost accounting. Prices are user-supplied ($ per 1M tokens) because list prices change.
export const emptyUsage = () => ({ inTokens: 0, outTokens: 0, cost: null });

export function costOf(model, u, prices = {}) {
  const p = prices[model];
  if (!p || (p.in == null && p.out == null)) return null;
  return ((u.inTokens * (p.in || 0)) + (u.outTokens * (p.out || 0))) / 1e6;
}

export function addUsage(total, add, model, prices) {
  total.inTokens += add.inTokens || 0;
  total.outTokens += add.outTokens || 0;
  total.cost = costOf(model, total, prices);
  return total;
}

/** @returns {string} reason when a hard cap is hit, else "" */
export function overBudget(u, { maxTokens = 0, maxCost = 0 } = {}) {
  if (maxTokens && u.inTokens + u.outTokens >= maxTokens) return `Token cap reached (${maxTokens.toLocaleString()}).`;
  if (maxCost && u.cost != null && u.cost >= maxCost) return `Spend cap reached ($${maxCost}).`;
  return "";
}
