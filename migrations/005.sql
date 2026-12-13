UPDATE clinic SET settings=json_set(settings,'$.name','General Clinic')
WHERE json_extract(settings,'$.name')='Dental Clinic';
UPDATE services SET active=0 WHERE name IN ('Dental check-up','Cleaning & polishing','Tooth filling','Braces consultation');
UPDATE services SET active=1, description=CASE WHEN description<>'' THEN description ELSE CASE name
  WHEN 'General consultation' THEN 'Discuss a new health concern with a doctor.'
  WHEN 'Follow-up visit' THEN 'Review your progress after an earlier visit.'
  WHEN 'Routine health check' THEN 'Book a routine check of your general health.'
  WHEN 'Preventive care consultation' THEN 'Discuss preventive care and screening with a doctor.' END END
WHERE name IN ('General consultation','Follow-up visit','Routine health check','Preventive care consultation');
