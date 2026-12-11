import { test } from "node:test";
import assert from "node:assert/strict";
import { agreementDocumentLanguage } from "./agreementDocumentLanguage.js";

test("sets language for ordinary URLs and preserves other query parameters", () => {
  assert.equal(agreementDocumentLanguage("https://example.com/agreement?version=1", "en-US"), "https://example.com/agreement?version=1&lang=en");
  assert.equal(agreementDocumentLanguage("https://example.com/agreement?lang=en", "nb"), "https://example.com/agreement?lang=nb");
});
test("does not change presigned document URLs", () => {
  for (const url of ["https://example.com/a?X-Amz-Signature=abc", "https://example.com/a?Signature=abc", "https://example.com/a?token=abc"]) {
    assert.equal(agreementDocumentLanguage(url, "en"), url);
  }
});
