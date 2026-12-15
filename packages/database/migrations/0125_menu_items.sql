ALTER TABLE business_catalogue
  ADD COLUMN menu_category varchar(50),
  ADD COLUMN menu_photo text CHECK (length(menu_photo)<=56000 AND menu_photo LIKE 'data:image/jpeg;base64,/9j/%'),
  ADD COLUMN menu_request uuid;
CREATE UNIQUE INDEX menu_submission ON business_catalogue(branch_id,menu_request) WHERE menu_request IS NOT NULL;
