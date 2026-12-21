type ReceiptPath = `/receipts/${string}`;
export type CustomerReturnTo = '/ride' | '/customer#home' | `/customer#inviteFriends/${string}` | ReceiptPath;

const receiptIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function customerReceiptPath(id: string): ReceiptPath | null {
 return id.length === 36 && receiptIdPattern.test(id) ? `/receipts/${id}` : null;
}

export function customerReceiptLoginPath(path: ReceiptPath): `/login?returnTo=%2Freceipts%2F${string}` {
 return `/login?returnTo=%2Freceipts%2F${path.slice('/receipts/'.length)}`;
}

/** Only explicitly allowlisted destinations may survive Customer sign-in. */
export function customerReturnTo(value: unknown): CustomerReturnTo {
 if (value === '/ride') return value;
 if (typeof value !== 'string') return '/customer#home';
 if (value.startsWith('/receipts/')) return customerReceiptPath(value.slice('/receipts/'.length)) ?? '/customer#home';
 return /^\/customer#inviteFriends\/[a-f0-9]{64}$/.test(value) ? value as CustomerReturnTo : '/customer#home';
}
