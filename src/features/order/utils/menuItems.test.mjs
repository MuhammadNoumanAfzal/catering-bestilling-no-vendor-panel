import test from "node:test";
import assert from "node:assert/strict";
import { uniqueMenuItems } from "./menuItems.js";

test("deduplicates identical dish IDs without merging distinct dishes", () => {
  const first = { id: "1", title: "Salad" };
  const other = { id: "2", title: "Salad" };
  assert.deepEqual(uniqueMenuItems([first, { ...first }, other]), [first, other]);
});

test("handles GraphQL connections and absent items", () => {
  const dish = { id: 3, title: "Soup" };
  assert.deepEqual(uniqueMenuItems({ edges: [{ node: dish }, { node: { ...dish } }, { node: null }] }), [dish]);
  assert.deepEqual(uniqueMenuItems(null), []);
});
