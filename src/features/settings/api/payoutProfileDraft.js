export function mergePayoutDraft(server, draft) {
  const editable = Object.fromEntries(Object.entries(draft || {}).filter(([key]) => !key.startsWith("dintero") && !["id", "vendorId", "bankDetailsVerified", "verificationStatus", "verificationNote"].includes(key)));
  return { ...server, ...editable };
}
