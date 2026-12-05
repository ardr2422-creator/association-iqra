-- Nouveau nom affiché : « Ikra » (au lieu de « Iqra »).
ALTER TABLE "settings" ALTER COLUMN "association_name" SET DEFAULT 'Association Ikra';
UPDATE "settings" SET "association_name" = 'Association Ikra' WHERE "association_name" = 'Association Iqra';
