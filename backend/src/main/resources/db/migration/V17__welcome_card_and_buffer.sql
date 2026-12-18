-- Persist member-confirmed welcome card PNG for Buffer auto-publishing via unguessable token URL

ALTER TABLE member
    ADD COLUMN welcome_card_token UUID UNIQUE,
    ADD COLUMN welcome_card_png   BYTEA,
    ADD COLUMN buffer_post_ids    TEXT;
