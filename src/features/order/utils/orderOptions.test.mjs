import test from "node:test";
import assert from "node:assert/strict";
import { getOrderOptions } from "./orderOptions.js";

test("renders dish replacements from arrays and JSON strings", () => {
  const change = { type: "INCLUDED_DISH_REPLACEMENT", removed_dish: "Salad", replacement_dish: "Bread", replacement_menu_name: "Tapas", quantity: 1 };
  for (const input of [[change], JSON.stringify([change]), { 0: change }]) {
    assert.deepEqual(getOrderOptions(input).replacements, [{ removed: "Salad", replacement: "Bread", menu: "Tapas", quantity: 1 }]);
  }
});

test("preserves simple options without exposing unknown structured data", () => {
  assert.deepEqual(getOrderOptions({ Size: "Large", data: { id: 123 }, 0: "technical" }), { replacements: [], options: [{ label: "Size", value: "Large" }] });
  assert.deepEqual(getOrderOptions(null), { replacements: [], options: [] });
});
