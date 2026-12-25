function parseJson(value) {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return value; }
}

// API options can be a JSON string, an array of changes, or a simple map.
export function getOrderOptions(value) {
  const parsed = parseJson(value);
  const entries = Array.isArray(parsed) ? parsed.map((entry) => ["", entry]) :
    parsed && typeof parsed === "object" ? Object.entries(parsed) : [];
  const replacements = [];
  const options = [];
  for (const [key, raw] of entries) {
    const entry = parseJson(raw);
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      if (entry.type === "INCLUDED_DISH_REPLACEMENT") {
        const removed = entry.removed_dish ?? entry.removedDish;
        const replacement = entry.replacement_dish ?? entry.replacementDish;
        if (typeof removed === "string" && typeof replacement === "string") {
          replacements.push({ removed, replacement, menu: entry.replacement_menu_name ?? entry.replacementMenuName, quantity: entry.quantity });
        }
      }
      continue;
    }
    if (key && !/^\d+$/.test(key) && ["string", "number", "boolean"].includes(typeof entry) && String(entry).trim()) {
      options.push({ label: key, value: String(entry) });
    }
  }
  return { replacements, options };
}
