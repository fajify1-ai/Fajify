-- Permanent slug reservations. Changing a canonical slug preserves old invitations and prevents takeover.
CREATE TABLE ticket_event_slugs (
 slug varchar(64) PRIMARY KEY,
 catalogue_id uuid NOT NULL REFERENCES business_event_config(catalogue_id),
 is_current boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (length(slug) BETWEEN 3 AND 64 AND slug COLLATE "C" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 CHECK (slug NOT IN (
 'account','admin','api','apple','assets','auth','availability','business','by-slug','callback','cancel','checkout','confirmation',
 'contact','customer','error','events','favicon','forgot-password','google','health','help','home','index',
 'login','logout','manifest','my-tickets','not-found','notfound','oauth','offline','offerings','pay','payment','payments','privacy',
 'public','receipt','receipts','register','register-business','reset-password','robots','scan','scanner',
 'search','sign-in','sign-up','signin','signup','sitemap','static','status','success','support','terms',
 'ticket','ticket-classes','tickets','venues','verify','welcome'))
);
CREATE UNIQUE INDEX ticket_event_slug_current_idx ON ticket_event_slugs(catalogue_id) WHERE is_current;
CREATE INDEX ticket_event_slug_history_idx ON ticket_event_slugs(catalogue_id);
REVOKE ALL ON ticket_event_slugs FROM PUBLIC;
