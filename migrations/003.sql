-- Extend still-valid links for confirmed visits without reviving expired links.
UPDATE bookings SET expires=end+86400000
WHERE status='Confirmed' AND digest IS NOT NULL
  AND expires>unixepoch('now')*1000 AND expires<end+86400000;
