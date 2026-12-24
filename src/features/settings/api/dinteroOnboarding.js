import { executeProtectedGraphqlRequest } from "../../../app/api/protectedGraphqlClient";
export { safeDinteroUrl } from "./payoutDestination.js";

export const DINTERO_FIELDS = `id vendorId bankDetailsVerified verificationStatus dinteroAccountId dinteroOnboardingStatus dinteroOnboardingStatusLabel dinteroOnboardingStatusLabelEn dinteroOnboardingUrl dinteroApprovalCaseId dinteroOnboardingError dinteroApprovedAt dinteroLastSyncedAt dinteroFormEmailSentAt dinteroIsApproved`;
export const GET_DINTERO_PROFILE = `query DinteroPayoutProfile { myVendorPayoutProfile { ${DINTERO_FIELDS} } }`;
export const INITIATE_DINTERO = `mutation InitiateDinteroOnboarding($vendorId: ID, $resendEmail: Boolean = true, $force: Boolean = false) { initiateDinteroOnboarding(vendorId: $vendorId, resendEmail: $resendEmail, force: $force) { success message status contractUrl emailSent payoutProfile { ${DINTERO_FIELDS} } } }`;
export const REFRESH_DINTERO = `mutation RefreshDinteroOnboardingStatus($vendorId: ID) { refreshDinteroOnboardingStatus(vendorId: $vendorId) { success message status contractUrl payoutProfile { ${DINTERO_FIELDS} } } }`;
export async function loadDinteroProfile() {
  const data = await executeProtectedGraphqlRequest(GET_DINTERO_PROFILE, {});
  return data.myVendorPayoutProfile || null;
}
export async function updateDintero(action, variables = {}) {
  const data = await executeProtectedGraphqlRequest(action === "refresh" ? REFRESH_DINTERO : INITIATE_DINTERO, variables);
  const result = action === "refresh" ? data.refreshDinteroOnboardingStatus : data.initiateDinteroOnboarding;
  if (!result?.success || !result.payoutProfile) throw new Error(result?.message || "Unable to update Dintero verification.");
  return result;
}
