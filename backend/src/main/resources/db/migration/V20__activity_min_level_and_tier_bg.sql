ALTER TABLE activity
    ADD COLUMN min_level INTEGER NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 4);

ALTER TABLE membership_tier
    ADD COLUMN card_bg_image TEXT;
