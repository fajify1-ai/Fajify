export function parseWithdrawalAmount(value: string) {
  if (value.trim()!==value || !/^[0-9]{1,13}(\.[0-9]{1,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split('.');
  return (BigInt(whole) * BigInt(100) + BigInt(decimal.padEnd(2, '0'))).toString();
}

// Keep unreported/malformed amounts distinct from a backend-confirmed zero.
export function readPayoutMinor(value: unknown, signed = false): bigint | null {
  if (typeof value !== 'string' || value.trim() !== value || !(signed ? /^-?[0-9]+$/ : /^[0-9]+$/).test(value)) return null;
  return BigInt(value);
}
const naira = new Intl.NumberFormat('en-NG', {style:'currency', currency:'NGN'});
export function formatPayoutMinor(value: bigint) {
  const hundred = BigInt(100), zero = BigInt(0);
  const whole = value / hundred, remainder = value % hundred;
  const fraction = (remainder < zero ? -remainder : remainder).toString().padStart(2, '0');
  return naira.formatToParts(whole === zero && value < zero ? -0 : whole)
    .map(part => part.type === 'fraction' ? fraction : part.value).join('');
}
