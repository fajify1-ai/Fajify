/** A checkout acknowledgement or status alone never proves paid completion. */
type Verification = { paymentIntentId?: unknown; status?: unknown; verifiedAt?: unknown };

export function isVerifiedPayment(value: Verification | null | undefined, expectedId: string): boolean {
  return value?.paymentIntentId === expectedId &&
    value.status === 'succeeded' &&
    typeof value.verifiedAt === 'string' &&
    /(?:Z|[+-]\d{2}:\d{2})$/.test(value.verifiedAt) &&
    Number.isFinite(Date.parse(value.verifiedAt));
}

/** An inconsistent success response remains pending; never permit another charge on this hint. */
export function visiblePaymentStatus(value: Verification, expectedId: string): string {
  if (value.status === 'succeeded' && !isVerifiedPayment(value, expectedId)) return 'pending';
  return typeof value.status === 'string' ? value.status : 'pending';
}
