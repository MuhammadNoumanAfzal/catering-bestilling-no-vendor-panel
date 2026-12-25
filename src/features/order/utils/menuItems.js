// The API may return either a list or a GraphQL connection. Keep separate
// dishes with the same name, while suppressing repeated records for the same ID.
export function uniqueMenuItems(value) {
  const items = Array.isArray(value) ? value : (value?.edges || []).map((edge) => edge?.node);
  const seen = new Set();
  return items.filter((item) => {
    if (!item || typeof item !== "object") return false;
    if (item.id == null || item.id === "") return true;
    const id = String(item.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
