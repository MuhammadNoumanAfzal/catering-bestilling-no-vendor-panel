// The API may return either a list or a GraphQL connection.
// Suppress repeated records by ID as well as identical dish name + description pairs.
export function uniqueMenuItems(value) {
  const items = Array.isArray(value)
    ? value
    : (value?.edges || []).map((edge) => edge?.node);
  const seenIds = new Set();
  const seenSignatures = new Set();

  return items.filter((item) => {
    if (!item || typeof item !== "object") return false;

    if (item.id != null && item.id !== "") {
      const id = String(item.id);
      if (seenIds.has(id)) return false;
      seenIds.add(id);
    }

    const title = String(item.title || item.name || "")
      .trim()
      .toLowerCase();
    const desc = String(item.description || "")
      .trim()
      .toLowerCase();
    if (title) {
      const sig = `${title}||${desc}`;
      if (seenSignatures.has(sig)) return false;
      seenSignatures.add(sig);
    }

    return true;
  });
}
