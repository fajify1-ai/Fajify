ALTER TABLE business_onboarding ADD COLUMN review_revision integer NOT NULL DEFAULT 0 CHECK(review_revision>=0);

-- Preserve each rejected review when its applicant submits a correction.
CREATE TABLE web_business_review_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 application_id uuid NOT NULL REFERENCES business_onboarding(id),
 display_name varchar(120) NOT NULL,
 snapshot jsonb,
 submitted_at timestamptz,
 reviewer_subject varchar(255),
 reviewed_at timestamptz NOT NULL,
 review_reason text NOT NULL,
 resubmitted_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON web_business_review_history FROM PUBLIC;
