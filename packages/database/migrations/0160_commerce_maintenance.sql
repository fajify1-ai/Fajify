-- One shared clock for simulated commerce timers across API replicas.
CREATE TABLE commerce_maintenance (
 singleton boolean PRIMARY KEY CHECK(singleton),
 next_at timestamptz NOT NULL,
 lease_id uuid,
 lease_until timestamptz
);
INSERT INTO commerce_maintenance(singleton,next_at) VALUES(true,now());

-- Seed planner statistics even when the payment link tables are small.
ANALYZE payment_order_links;
ANALYZE payment_order_current;
