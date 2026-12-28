export const OFFER_VALIDITY_DAYS = [3, 5, 7];
export const MAX_OFFER_VALIDITY_DAYS = 7;
export function validOfferDuration(days) {
 return OFFER_VALIDITY_DAYS.includes(Number(days)) && /^(?:3|5|7)$/.test(String(days).trim());
}
export function quoteExpiresAt(days = 5, now = Date.now()) {
 if (!validOfferDuration(days) || !Number.isFinite(now)) throw new Error('Invalid offer validity');
 return new Date(now + Number(days) * 86400000).toISOString();
}
