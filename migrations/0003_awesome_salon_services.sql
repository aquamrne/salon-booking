-- 0003: Awesome Salon's services. Test data only, like 0002.
-- The demo nail services are switched off rather than deleted: a booking made before this change keeps
-- its service, duration and price, and the owner's Services page still shows them as Inactive.
UPDATE services SET active = 0
WHERE name IN ('Gel Manicure', 'Classic Manicure', 'Spa Pedicure', 'Polish Change', 'Nail Art Chat', 'Mani + Pedi Package');

INSERT INTO services (name, description, duration, price, color, category) VALUES
  ('Perm', '', 90, 70, '#a21caf', 'Hair'),
  ('Bleach', '', 80, 60, '#f59e0b', 'Hair'),
  ('Extensions', '', 70, 50, '#ec4899', 'Hair'),
  ('Haircut', '', 40, 30, '#0ea5e9', 'Hair');
