export const RECEIPT_PAYMENT_MODES = ['simulated','test','live'] as const;
export type ReceiptPaymentMode = typeof RECEIPT_PAYMENT_MODES[number];
export type CapturedReceiptRow = {
 id:string;
 amount_minor:string;
 currency:string;
 verified_at:Date;
 evidence_source:'simulation'|'webhook'|'provider_recheck';
 environment:'test'|'live';
};

/** Only format captured, owned receipts returned by the receipt/ledger query. */
export function formatCapturedReceipt(row:CapturedReceiptRow) {
 const {id,amount_minor,currency,verified_at,evidence_source,environment}=row;
 const payment_mode:ReceiptPaymentMode=evidence_source==='simulation'?'simulated':environment;
 const simulated=payment_mode==='simulated';
 // Preserve the existing text export byte-for-byte for older clients.
 return {id,amount_minor,currency,verified_at,payment_mode,
  filename:`fajify-receipt-${id}.txt`,
  contentType:'text/plain',
  content:`FAJIFY PAYMENT RECEIPT\nPayment ${id}\nAmount (minor units): ${amount_minor} ${currency}\n${simulated?'Simulated at':'Verified at'}: ${new Date(verified_at).toISOString()}\n${simulated?'This receipt records a simulated payment outcome; no money was moved.':'This receipt records a verified payment, not settlement or delivery.'}\n`,
 };
}
