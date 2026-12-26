export function trackShares(splits, {id, expenseId, label, people, payer}) {
  if (splits.some(split => split.id === id || (expenseId && split.expenseId === expenseId))) return splits;
  if (!Number.isInteger(payer) || payer < 0 || payer >= people.length) return splits;
  const shares = people.flatMap((person, index) => index === payer || person.amount_paise <= 0 ? [] : [{
    id: String(index), name: person.name, amount_paise: person.amount_paise,
    upiUri: person.upi?.uri || null, settledAt: null,
  }]);
  return shares.length ? [{id, expenseId, label, shares}, ...splits] : splits;
}

export function changeSettlement(splits, splitId, shareId, expected, settledAt) {
  const split = splits.find(item => item.id === splitId);
  const share = split?.shares.find(item => item.id === shareId);
  if (!share || share.settledAt !== expected || settledAt === expected) return splits;
  return splits.map(item => item === split ? {
    ...item, shares: item.shares.map(row => row === share ? {...row, settledAt} : row),
  } : item);
}
