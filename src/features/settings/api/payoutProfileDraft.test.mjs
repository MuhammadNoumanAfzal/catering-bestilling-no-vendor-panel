import test from "node:test";
import assert from "node:assert/strict";
import { mergePayoutDraft } from "./payoutProfileDraft.js";
test("a saved draft cannot overwrite the server's Dintero approval or link", () => {
  const server = { accountNumber: "123", dinteroIsApproved: false, dinteroOnboardingUrl: "https://example.com/current", bankDetailsVerified: false };
  const result = mergePayoutDraft(server, { accountNumber: "456", dinteroIsApproved: true, dinteroOnboardingUrl: "https://example.com/old", bankDetailsVerified: true });
  assert.equal(result.accountNumber, "456");
  assert.equal(result.dinteroIsApproved, false);
  assert.equal(result.dinteroOnboardingUrl, server.dinteroOnboardingUrl);
  assert.equal(result.bankDetailsVerified, false);
});
