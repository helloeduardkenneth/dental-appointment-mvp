-- Service prices in integer PHP centavos
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "price_centavos" INTEGER;
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP';

UPDATE "services"
SET "price_centavos" = CASE "code"
  WHEN 'CHECKUP' THEN 80000
  WHEN 'CLEANING' THEN 150000
  WHEN 'FILLING' THEN 180000
  WHEN 'EXTRACTION' THEN 200000
  ELSE COALESCE("price_centavos", 80000)
END
WHERE "price_centavos" IS NULL;

ALTER TABLE "services" ALTER COLUMN "price_centavos" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'services_price_centavos_chk'
  ) THEN
    ALTER TABLE "services"
      ADD CONSTRAINT "services_price_centavos_chk" CHECK ("price_centavos" > 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'services_currency_chk'
  ) THEN
    ALTER TABLE "services"
      ADD CONSTRAINT "services_currency_chk" CHECK ("currency" = 'PHP');
  END IF;
END $$;

-- Appointment quote snapshot
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quoted_price_centavos" INTEGER;

UPDATE "appointments" AS a
SET "quoted_price_centavos" = s."price_centavos"
FROM "services" AS s
WHERE a."service_id" = s."id"
  AND a."quoted_price_centavos" IS NULL;

ALTER TABLE "appointments" ALTER COLUMN "quoted_price_centavos" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'appointments_quoted_price_centavos_chk'
  ) THEN
    ALTER TABLE "appointments"
      ADD CONSTRAINT "appointments_quoted_price_centavos_chk" CHECK ("quoted_price_centavos" > 0);
  END IF;
END $$;

-- Invoices
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'InvoiceStatus') THEN
    CREATE TYPE "InvoiceStatus" AS ENUM ('UNPAID', 'PAID', 'VOID');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentMethod') THEN
    CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'GCASH', 'BANK_TRANSFER');
  END IF;
END $$;

CREATE SEQUENCE IF NOT EXISTS "invoice_number_seq";

CREATE TABLE IF NOT EXISTS "invoices" (
    "id" UUID NOT NULL,
    "invoice_number" VARCHAR(32) NOT NULL,
    "appointment_id" UUID NOT NULL,
    "amount_centavos" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'UNPAID',
    "payment_method" "PaymentMethod",
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),
    "voided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoices_amount_centavos_chk" CHECK ("amount_centavos" > 0),
    CONSTRAINT "invoices_currency_chk" CHECK ("currency" = 'PHP')
);

CREATE UNIQUE INDEX IF NOT EXISTS "invoices_invoice_number_key" ON "invoices"("invoice_number");
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_appointment_id_key" ON "invoices"("appointment_id");
CREATE INDEX IF NOT EXISTS "invoices_status_idx" ON "invoices"("status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_appointment_id_fkey'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_appointment_id_fkey"
      FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

INSERT INTO "invoices" (
  "id",
  "invoice_number",
  "appointment_id",
  "amount_centavos",
  "currency",
  "status",
  "payment_method",
  "issued_at",
  "paid_at",
  "voided_at",
  "created_at",
  "updated_at"
)
SELECT
  gen_random_uuid(),
  'INV-' || to_char(a."created_at" AT TIME ZONE 'Asia/Manila', 'YYYY') || '-' || lpad(nextval('invoice_number_seq')::text, 4, '0'),
  a."id",
  a."quoted_price_centavos",
  'PHP',
  CASE
    WHEN a."status" IN ('CANCELLED', 'NO_SHOW') THEN 'VOID'::"InvoiceStatus"
    ELSE 'UNPAID'::"InvoiceStatus"
  END,
  NULL,
  a."created_at",
  NULL,
  CASE
    WHEN a."status" IN ('CANCELLED', 'NO_SHOW') THEN COALESCE(a."cancelled_at", a."updated_at")
    ELSE NULL
  END,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "appointments" AS a
WHERE NOT EXISTS (
  SELECT 1 FROM "invoices" AS i WHERE i."appointment_id" = a."id"
)
ORDER BY a."created_at", a."id";
