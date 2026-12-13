ALTER TABLE bookings ADD COLUMN reminder_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN next_reminder INTEGER NOT NULL DEFAULT 0;

UPDATE clinic SET settings=json_set(settings,'$.name','General Clinic')
WHERE json_extract(settings,'$.name')='Dental Clinic';
-- Keep old service IDs and labels attached to patient histories.
UPDATE services SET active=0 WHERE name IN
('Dental check-up','Cleaning & polishing','Tooth filling','Braces consultation');
INSERT OR IGNORE INTO services(name,duration) VALUES
('General consultation',30),('Follow-up visit',15),
('Routine health check',45),('Preventive care consultation',30);
