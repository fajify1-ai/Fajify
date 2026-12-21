// SQL projections used only with the canonical order alias o.
export const customerOrderOrigin = `EXISTS(
 SELECT 1 FROM customer_request_keys k WHERE k.resource_id=o.id
 AND k.customer_subject=o.customer_subject AND k.operation='order')`;

export const currentOrderPayment = `
 LEFT JOIN payment_order_links initial ON initial.order_id=o.id
 LEFT JOIN payment_order_current latest ON latest.order_id=o.id
 LEFT JOIN payment_intents payment ON payment.id=coalesce(latest.intent_id,initial.intent_id)
  AND payment.customer_subject=o.customer_subject AND payment.business_id=o.business_id
 LEFT JOIN payment_terms terms ON terms.intent_id=payment.id`;

export const orderRequiresPayment = `(o.online_payment_required OR initial.order_id IS NOT NULL OR latest.order_id IS NOT NULL)`;
export const orderPaymentConfirmed = `((payment.status='succeeded' AND terms.resolution='confirmed') IS TRUE)`;
