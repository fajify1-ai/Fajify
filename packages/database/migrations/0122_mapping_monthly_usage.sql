CREATE TABLE mapping_monthly_usage (
 month_start date NOT NULL,
 operation text NOT NULL CHECK (operation IN ('web_map', 'text_search', 'reverse_geocode')),
 used integer NOT NULL CHECK (used > 0),
 PRIMARY KEY (month_start, operation)
);
REVOKE ALL ON mapping_monthly_usage FROM PUBLIC;
