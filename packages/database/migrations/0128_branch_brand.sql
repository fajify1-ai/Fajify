ALTER TABLE business_public_profiles
 ADD COLUMN established_year smallint CHECK(established_year BETWEEN 1000 AND 9999),
 ADD COLUMN instagram varchar(30),
 ADD COLUMN public_email varchar(254),
 ADD COLUMN brand_images jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(brand_images)='object' AND length(brand_images::text)<=450000);
