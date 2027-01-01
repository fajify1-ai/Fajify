-- Merchant-visible activity is a curated append-only projection, not raw security logs.
CREATE TABLE merchant_activity (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES business_onboarding(id),
 branch_id uuid,
 branch_name varchar(120),
 actor_subject varchar(255) NOT NULL CHECK(length(actor_subject)>0),
 actor_name varchar(120),
 action varchar(64) NOT NULL CHECK(action IN (
 'branch.created','branch.updated','branch.archived','branch.restored','branch.hours.updated','branch.services.updated','branch.profile.updated','branch.media.updated',
 'catalogue.created','catalogue.updated','catalogue.media.updated','availability.created','availability.updated','reservation.calendar.updated',
 'reservation.confirmed','reservation.checked_in','reservation.completed','reservation.cancelled','reservation.missed_order',
 'order.placed','order.accepted','order.preparing','order.ready','order.fulfilled','order.cancelled',
 'event.updated','package.updated','ticket.inventory.updated','ticket.class.updated','ticket.redeemed','ticket.promo.created','ticket.promo.enabled','ticket.promo.disabled',
 'staff.access.granted','staff.access.revoked','staff.role.created','staff.role.updated','staff.role.archived','staff.door.granted','staff.door.revoked',
 'payout.account.updated','payout.account.verified','payout.withdrawal.requested','payout.withdrawal.updated')),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(branch_id,business_id) REFERENCES business_branches(id,business_id),
 CHECK((branch_id IS NULL)=(branch_name IS NULL))
);
CREATE INDEX merchant_activity_business_time ON merchant_activity(business_id,occurred_at DESC,id DESC);
CREATE INDEX merchant_activity_branch_time ON merchant_activity(business_id,branch_id,occurred_at DESC,id DESC);
REVOKE ALL ON merchant_activity FROM PUBLIC;
-- Preserve only historical records with exact stable resource attribution and recorded actor.
-- These are current branch/account display names, not reconstructed historical names.
WITH recorded AS (
 SELECT e.id,e.actor_subject,e.occurred_at,b.business_id,b.id AS branch_id,b.name AS branch_name,
 CASE e.event_type WHEN 'merchant_branch_updated' THEN 'branch.updated' WHEN 'merchant_hours_updated' THEN 'branch.hours.updated' ELSE 'branch.profile.updated' END AS action
 FROM identity_security_events e JOIN business_branches b ON e.details=b.id::text
 WHERE e.event_type IN ('merchant_branch_updated','merchant_hours_updated','merchant_public_profile_updated')
 UNION ALL
 SELECT e.id,e.actor_subject,e.occurred_at,i.business_id,i.branch_id,b.name,
 CASE e.event_type WHEN 'merchant_catalogue_updated' THEN 'catalogue.updated' WHEN 'merchant_event_updated' THEN 'event.updated' ELSE 'package.updated' END
 FROM identity_security_events e JOIN business_catalogue i ON e.details=i.id::text JOIN business_branches b ON b.id=i.branch_id AND b.business_id=i.business_id
 WHERE e.event_type IN ('merchant_catalogue_updated','merchant_event_updated','merchant_package_updated','merchant_public_package_updated')
 UNION ALL
 SELECT e.id,e.actor_subject,e.occurred_at,a.business_id,a.branch_id,b.name,'availability.updated'
 FROM identity_security_events e JOIN business_availability a ON e.details=a.id::text JOIN business_branches b ON b.id=a.branch_id AND b.business_id=a.business_id
 WHERE e.event_type='merchant_slot_updated'
 UNION ALL
 SELECT e.id,e.actor_subject,e.occurred_at,i.business_id,i.branch_id,b.name,'reservation.calendar.updated'
 FROM audit_events e JOIN business_catalogue i ON e.resource_id=i.id JOIN business_branches b ON b.id=i.branch_id AND b.business_id=i.business_id
 WHERE e.action='reservation.calendar.saved' AND e.resource_type='catalogue'
)
INSERT INTO merchant_activity(business_id,branch_id,branch_name,actor_subject,actor_name,action,occurred_at)
 SELECT r.business_id,r.branch_id,r.branch_name,r.actor_subject,
 CASE WHEN position('@' in u.name)=0 AND u.name !~ '^[ +()0-9.-]+$' THEN NULLIF(left(btrim(u.name),120),'') END,r.action,r.occurred_at
 FROM recorded r LEFT JOIN auth_user u ON u.id=r.actor_subject
 WHERE r.actor_subject IS NOT NULL AND length(r.actor_subject)>0;
