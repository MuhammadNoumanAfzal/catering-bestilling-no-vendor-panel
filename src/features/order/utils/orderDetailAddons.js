// Group identical display entries without changing quantities or financial totals.
export function groupOrderDetailAddons(addons) {
 const groups = new Map();
 for (const addon of Array.isArray(addons) ? addons : []) {
  const row = typeof addon === 'string' ? {name:addon} : addon;
  const name = String(row?.name || '').trim();
  if (!name) continue;
  const key = JSON.stringify([name, row.quantity ?? null, row.unitPrice ?? null, row.totalPrice ?? null]);
  const group = groups.get(key);
  if (group) group.entries += 1;
  else groups.set(key, {key, name, quantity:row.quantity, unitPrice:row.unitPrice, totalPrice:row.totalPrice, entries:1});
 }
 return [...groups.values()];
}
