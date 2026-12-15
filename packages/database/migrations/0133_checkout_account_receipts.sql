-- A signed-in customer always owns the in-app receipt. Email is optional.
ALTER TABLE checkout_sessions ALTER COLUMN email DROP NOT NULL;
