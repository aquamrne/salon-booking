-- 0004: a customer picks a hair colour when they book a dye service.
-- Test data only, like 0002. Existing rows keep working: both columns have a default.
ALTER TABLE services ADD COLUMN colour_choice INTEGER NOT NULL DEFAULT 0;
UPDATE services SET colour_choice = 1 WHERE name = 'Bleach';

ALTER TABLE appointments ADD COLUMN hair_colour TEXT NOT NULL DEFAULT '';
