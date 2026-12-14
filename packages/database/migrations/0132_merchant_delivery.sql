-- Independent of platform courier onboarding. Branches explicitly opt in.
ALTER TABLE business_branches ADD COLUMN merchant_delivery boolean NOT NULL DEFAULT false;
ALTER TABLE business_orders ADD COLUMN delivery_address varchar(300)
 CHECK(delivery_address IS NULL OR length(trim(delivery_address)) BETWEEN 8 AND 300);
