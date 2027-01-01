import type {PoolClient} from 'pg';

export const MERCHANT_ACTIVITY_ACTIONS=[
 'branch.created','branch.updated','branch.archived','branch.restored','branch.hours.updated','branch.services.updated','branch.profile.updated','branch.media.updated',
 'catalogue.created','catalogue.updated','catalogue.media.updated','availability.created','availability.updated','reservation.calendar.updated',
 'reservation.confirmed','reservation.checked_in','reservation.completed','reservation.cancelled','reservation.missed_order',
 'order.placed','order.accepted','order.preparing','order.ready','order.fulfilled','order.cancelled',
 'event.updated','package.updated','ticket.inventory.updated','ticket.class.updated','ticket.redeemed','ticket.promo.created','ticket.promo.enabled','ticket.promo.disabled',
 'staff.access.granted','staff.access.revoked','staff.role.created','staff.role.updated','staff.role.archived','staff.door.granted','staff.door.revoked',
 'payout.account.updated','payout.account.verified','payout.withdrawal.requested','payout.withdrawal.updated',
] as const;
export type MerchantActivityAction=typeof MERCHANT_ACTIVITY_ACTIONS[number];

/** Only call after an authorized merchant mutation, in that same transaction.
 * No request payloads, customer data, financial amounts or identity secrets. */
export async function recordMerchantActivity(c:PoolClient,actor:string,business:string,branch:string|null,action:MerchantActivityAction):Promise<void>{
 await c.query(`INSERT INTO merchant_activity(business_id,branch_id,branch_name,actor_subject,actor_name,action)
  VALUES($1::uuid,$2::uuid,(SELECT name FROM business_branches WHERE id=$2::uuid AND business_id=$1::uuid),$3::text,
   (SELECT CASE WHEN position('@' in name)=0 AND name !~ '^[ +()0-9.-]+$' THEN NULLIF(left(btrim(name),120),'') END FROM auth_user WHERE id=$3::text),$4)`,
  [business,branch,actor,action]);
}
