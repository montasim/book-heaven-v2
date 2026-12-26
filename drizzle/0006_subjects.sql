-- New names for the subjects; which book is a thriller or about prayer only the owner can say.
UPDATE "book" SET "genre" = CASE "genre"
  WHEN 'Fiction' THEN 'Novels & Stories'
  WHEN 'Mind' THEN 'Self-Help'
  WHEN 'History' THEN 'History & Lives'
  WHEN 'Work' THEN 'Career & Business'
  WHEN 'Craft' THEN 'Arts & Hobbies'
  ELSE "genre" END
WHERE "genre" IN ('Fiction', 'Mind', 'History', 'Work', 'Craft');
