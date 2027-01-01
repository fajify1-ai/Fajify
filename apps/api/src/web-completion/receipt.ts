export const RECEIPT_PAYMENT_MODES = ['simulated','test','live'] as const;
export type ReceiptPaymentMode = typeof RECEIPT_PAYMENT_MODES[number];
export type CapturedReceiptRow = {
 id:string;
 amount_minor:string;
 currency:string;
 verified_at:Date;
 evidence_source:'simulation'|'webhook'|'provider_recheck';
 environment:'test'|'live';
 ticket_class_name?:string|null;
 ticket_promo_code?:string|null;
 ticket_subtotal_minor?:string|null;
 ticket_discount_minor?:string|null;
};

/** Only format captured, owned receipts returned by the receipt/ledger query. */
export function formatCapturedReceipt(row:CapturedReceiptRow) {
 const {id,amount_minor,currency,verified_at,evidence_source,environment}=row;
 const payment_mode:ReceiptPaymentMode=evidence_source==='simulation'?'simulated':environment;
 const simulated=payment_mode==='simulated';
 const extra=row.ticket_class_name||row.ticket_promo_code?{
  ticketClassName:row.ticket_class_name??undefined,
  promoCode:row.ticket_promo_code??undefined,
  subtotalMinor:row.ticket_subtotal_minor??undefined,
  discountMinor:row.ticket_discount_minor??undefined,
 }:{};
 // Preserve unchanged exports for pre-existing receipts. Ticket metadata is optional.
 return {id,amount_minor,currency,verified_at,payment_mode,...extra,
  filename:`fajify-receipt-${id}.txt`,
  contentType:'text/plain',
  content:`FAJIFY PAYMENT RECEIPT\nPayment ${id}\nAmount (minor units): ${amount_minor} ${currency}\n${row.ticket_class_name?'Ticket category: '+row.ticket_class_name.replace(/[\r\n]/g,' ')+'\n':''}${row.ticket_promo_code?'Promo code: '+row.ticket_promo_code+'\nSubtotal (minor units): '+row.ticket_subtotal_minor+' '+currency+'\nDiscount (minor units): '+row.ticket_discount_minor+' '+currency+'\n':''}${simulated?'Simulated at':'Verified at'}: ${new Date(verified_at).toISOString()}\n${simulated?'This receipt records a simulated payment outcome; no money was moved.':'This receipt records a verified payment, not settlement or delivery.'}\n`,
 };
}
