export async function requireVendorPaymentEligibility(request, id) {
  const capabilities = await request('query VendorPaymentGateCapability { paymentCapabilities { apiVersion supportsVendorOrderPaymentGate } }');
  if (capabilities?.paymentCapabilities?.supportsVendorOrderPaymentGate !== true) throw new Error('Payment eligibility is unavailable. Refresh or contact support before accepting this order.');
  const data = await request('query VendorOrderPaymentGate($id: ID!) { vendorOrder(id: $id) { id canVendorAccept vendorAcceptIneligibilityReason } }', { id });
  if (data?.vendorOrder?.canVendorAccept !== true) throw new Error(data?.vendorOrder?.vendorAcceptIneligibilityReason || 'This order is not currently eligible for acceptance. Refresh or contact support.');
}
