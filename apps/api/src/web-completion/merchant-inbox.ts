/**
 * One notification relation for listing, unread totals, and read authorization.
 * The subject comes only from the verified session, never from user input.
 * Location reviews and support replies are already durable and keep their legacy IDs.
 */
export const merchantInbox = `
 WITH accessible AS (
  SELECT DISTINCT b.id,b.display_name,b.applicant_subject
  FROM business_onboarding b
  JOIN resource_memberships m ON m.resource_type='business' AND m.resource_id=b.id
  JOIN account_access a ON a.identity_subject=m.identity_subject AND NOT a.suspended
  JOIN user_profiles p ON p.identity_subject=m.identity_subject AND NOT p.suspended
  WHERE m.identity_subject=$1 AND m.active AND m.role IN ('owner','manager')
    AND (b.status='approved' OR (m.role='owner' AND b.applicant_subject=$1 AND b.status IN ('pending','rejected')))
    AND ($2::uuid IS NULL OR b.id=$2)
 ), events AS (
  SELECT e.id,e.business_id,e.kind,e.title,e.description,e.created_at
  FROM merchant_notification_events e JOIN accessible b ON b.id=e.business_id
  WHERE e.kind<>'business_verification' OR b.applicant_subject=$1
  UNION ALL
  SELECT e.id,NULL::uuid,e.kind,e.title,e.description,e.created_at
  FROM merchant_notification_events e WHERE e.account_subject=$1 AND $2::uuid IS NULL
  UNION ALL
  SELECT 'support-'||m.id,w.business_id,'support','Support team replied',NULL::text,m.created_at
  FROM customer_support_messages m JOIN web_merchant_support w ON w.customer_case_id=m.case_id
  JOIN accessible b ON b.id=w.business_id WHERE m.author_kind='admin'
  UNION ALL
  SELECT 'location-'||r.id||'-submitted',r.business_id,'location','Branch location submitted for review',NULL::text,r.submitted_at
  FROM branch_location_reviews r JOIN accessible b ON b.id=r.business_id WHERE r.submitted_at IS NOT NULL
  UNION ALL
  SELECT 'location-'||r.id||'-'||r.status,r.business_id,'location','Branch location '||r.status||': '||r.reason,NULL::text,r.decided_at
  FROM branch_location_reviews r JOIN accessible b ON b.id=r.business_id WHERE r.decided_at IS NOT NULL
 ), inbox AS (
  SELECT e.id,e.business_id AS "businessId",b.display_name AS "businessName",e.kind,e.title,e.description,e.created_at,
   CASE WHEN e.business_id IS NULL THEN ar.notification_id IS NOT NULL ELSE br.notification_id IS NOT NULL END AS read
  FROM events e LEFT JOIN accessible b ON b.id=e.business_id
  LEFT JOIN web_merchant_notification_reads br ON br.business_id=e.business_id AND br.subject=$1 AND br.notification_id=e.id
  LEFT JOIN merchant_account_notification_reads ar ON ar.subject=$1 AND ar.notification_id=e.id
 )
`;
