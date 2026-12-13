UPDATE services SET active=CASE WHEN id BETWEEN 1 AND 4 THEN 1 ELSE 0 END
WHERE EXISTS(SELECT 1 FROM clinic WHERE json_extract(settings,'$.name')='General Clinic')
AND ((id BETWEEN 1 AND 4 AND name IN ('Dental check-up','Cleaning & polishing','Tooth filling','Braces consultation')) OR
(id BETWEEN 5 AND 8 AND name IN ('General consultation','Follow-up visit','Routine health check','Preventive care consultation')));
UPDATE clinic SET settings=json_set(settings,'$.name','Dental Clinic') WHERE json_extract(settings,'$.name')='General Clinic';
ALTER TABLE services ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN source TEXT NOT NULL DEFAULT 'Unspecified';
ALTER TABLE bookings ADD COLUMN request_hash TEXT;
CREATE UNIQUE INDEX booking_request ON bookings(request_hash);
ALTER TABLE bookings ADD COLUMN reminder_notice TEXT NOT NULL DEFAULT 'Pending';
CREATE TABLE profiles(doctor TEXT PRIMARY KEY REFERENCES users(id), qualifications TEXT NOT NULL, practice TEXT NOT NULL, photo TEXT NOT NULL, published INTEGER NOT NULL, restricted INTEGER NOT NULL);
CREATE TABLE eligibility(doctor TEXT REFERENCES users(id), service INTEGER REFERENCES services(id), PRIMARY KEY(doctor,service));
CREATE TABLE recurring(doctor TEXT REFERENCES users(id), weekday INTEGER NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY(doctor,weekday));
CREATE TABLE weekly_breaks(id INTEGER PRIMARY KEY,doctor TEXT REFERENCES users(id),weekday INTEGER NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL);
UPDATE services SET description=CASE name WHEN 'Dental check-up' THEN 'Review your teeth, gums and any concerns.' WHEN 'Cleaning & polishing' THEN 'A professional clean for your teeth.' WHEN 'Tooth filling' THEN 'An appointment to assess and repair a damaged tooth.' WHEN 'Braces consultation' THEN 'Discuss tooth alignment and orthodontic options.' ELSE '' END;
