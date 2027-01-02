-- A transaction that rolls back sends no signal. PostgreSQL folds identical
-- notifications within a transaction. No customer or payment data is sent.
CREATE FUNCTION faji_branch_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('faji_branch_changed',NEW.branch_id::text);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION faji_branch_changed() FROM PUBLIC;
CREATE TRIGGER order_branch_changed AFTER INSERT OR UPDATE OF status,pickup_verified_at ON business_orders
 FOR EACH ROW EXECUTE FUNCTION faji_branch_changed();
CREATE TRIGGER booking_branch_changed AFTER INSERT OR UPDATE OF status,availability_id,guests ON business_reservations
 FOR EACH ROW EXECUTE FUNCTION faji_branch_changed();
