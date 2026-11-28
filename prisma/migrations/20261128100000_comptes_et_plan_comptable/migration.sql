-- Refonte d'après le retour de la trésorière : comptes (Banque Postale, Crédit
-- Mutuel, Caisse), virements entre comptes, remises de chèques par bordereau et
-- catégories rattachées au plan comptable associatif.

ALTER TYPE "payment_method" ADD VALUE IF NOT EXISTS 'DIRECT_DEBIT';

CREATE TYPE "account_kind" AS ENUM ('BANK', 'CASH');

CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "account_kind" NOT NULL DEFAULT 'BANK',
    "position" INTEGER NOT NULL DEFAULT 0,
    "opening_balance_cents" INTEGER NOT NULL DEFAULT 0,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;

INSERT INTO "accounts" ("id", "name", "kind", "position", "updated_at") VALUES
  ('acc_banque_postale', 'Banque Postale', 'BANK', 1, CURRENT_TIMESTAMP),
  ('acc_credit_mutuel',  'Crédit Mutuel',  'BANK', 2, CURRENT_TIMESTAMP),
  ('acc_caisse',         'Caisse',         'CASH', 3, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

-- Les mouvements déjà saisis sont rattachés à la Banque Postale.
ALTER TABLE "transactions" ADD COLUMN "account_id" TEXT;
UPDATE "transactions" SET "account_id" = 'acc_banque_postale' WHERE "account_id" IS NULL;
ALTER TABLE "transactions" ALTER COLUMN "account_id" SET NOT NULL;
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "transactions_account_id_idx" ON "transactions"("account_id");

ALTER TABLE "transactions" ADD COLUMN "cheque_count" INTEGER;
ALTER TABLE "transactions" ADD COLUMN "slip_number" TEXT;
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_cheque_count_range"
  CHECK ("cheque_count" IS NULL OR "cheque_count" BETWEEN 1 AND 500);

CREATE TABLE "transfers" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "from_account_id" TEXT NOT NULL,
    "to_account_id" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "status" "transaction_status" NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "transfers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "transfers_amount_positive" CHECK ("amount_cents" > 0),
    CONSTRAINT "transfers_distinct_accounts" CHECK ("from_account_id" <> "to_account_id")
);
ALTER TABLE "transfers" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "transfers_date_idx" ON "transfers"("date");
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_account_id_fkey"
  FOREIGN KEY ("from_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_to_account_id_fkey"
  FOREIGN KEY ("to_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Catégories : ligne du compte de résultat.
ALTER TABLE "categories" ADD COLUMN "account_line" TEXT NOT NULL DEFAULT '';
UPDATE "categories" SET "account_line" = CASE "id"
  WHEN 'cat_defaut_dons'             THEN '7500'
  WHEN 'cat_defaut_adhesions'        THEN '7500'
  WHEN 'cat_defaut_cours_anglais'    THEN '7000'
  WHEN 'cat_defaut_cours_arabe'      THEN '7000'
  WHEN 'cat_defaut_soutien_scolaire' THEN '7000'
  WHEN 'cat_defaut_sorties'          THEN '7000'
  WHEN 'cat_defaut_fournitures'      THEN '6010'
  WHEN 'cat_defaut_loyer'            THEN '6130'
  WHEN 'cat_defaut_sorties_depenses' THEN '6040'
  WHEN 'cat_defaut_intervenants'     THEN '6211'
  WHEN 'cat_defaut_frais_divers'     THEN '6110'
  ELSE CASE "type" WHEN 'INCOME' THEN '7000' ELSE '6110' END
END;

-- Nouvelles catégories par défaut (celles demandées par la trésorière).
INSERT INTO "categories" ("id", "name", "type", "color", "account_line", "position", "updated_at") VALUES
  ('cat_defaut_subvention_mairie', 'Subvention de la mairie',      'INCOME',  'vert',     '7443', 7,  CURRENT_TIMESTAMP),
  ('cat_defaut_exceptionnel',      'Versements exceptionnels',     'INCOME',  'gris',     '7700', 8,  CURRENT_TIMESTAMP),
  ('cat_defaut_assurance',         'Assurance',                    'EXPENSE', 'violet',   '6160', 6,  CURRENT_TIMESTAMP),
  ('cat_defaut_transports',        'Transports (SNCF, bus)',       'EXPENSE', 'ambre',    '6251', 7,  CURRENT_TIMESTAMP),
  ('cat_defaut_telephone',         'Téléphone et internet',        'EXPENSE', 'gris',     '6110', 8,  CURRENT_TIMESTAMP),
  ('cat_defaut_frais_bancaires',   'Frais bancaires',              'EXPENSE', 'gris',     '6260', 9,  CURRENT_TIMESTAMP),
  ('cat_defaut_bureau',            'Fournitures de bureau',        'EXPENSE', 'rose',     '6064', 10, CURRENT_TIMESTAMP),
  ('cat_defaut_voyages',           'Voyages et séjours',           'EXPENSE', 'sable',    '6700', 11, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
