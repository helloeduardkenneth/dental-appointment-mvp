# v1.1 Service pricing and pay-at-clinic invoices

Status: frozen  
Owner: System Architect and UI / UX Designer  
Applies to: `/`, `/book`, `/book/confirmed/[id]`, `/appointments`, `/invoices/[id]`, `/dentist`

This spec is the acceptance contract for fixed PHP service prices and pay-at-clinic invoices. Existing `/api/v1/*` behavior, `BRIGHTSHINE_STAFF_ACCESS`, and `BRIGHTSHINE_DEMO_PATIENT_ACCESS` stay intact. New fields are additive.

## Currency and pricing

- Currency is Philippine peso. Amounts are integer centavos. Floating-point money is forbidden.
- `services.price_centavos` is a positive integer. `services.currency` is `"PHP"`.
- Seeded clinic rates:
  - Dental Checkup: `80000` (`₱800`)
  - Oral Prophylaxis / Cleaning: `150000` (`₱1,500`)
  - Tooth Filling: `180000` (`₱1,800`)
  - Tooth Extraction: `200000` (`₱2,000`)
- The migration backfills every existing service row before the columns become required. Production upgrades keep existing rows.
- `GET /api/v1/services` returns `priceCentavos` and `currency` on each service.
- Display format uses tabular numerals and a peso sign with thousands separators: `80000` renders as `₱800`, `150000` renders as `₱1,500`.

## Appointment price snapshot

- `appointments.quoted_price_centavos` stores the service price at booking time.
- Later edits to `services.price_centavos` do not change an existing appointment or its invoice.
- The migration backfills existing appointments from their service’s current `price_centavos`.

## Invoices

One invoice belongs to one appointment.

| Column | Rule |
| --- | --- |
| `id` | UUID |
| `invoice_number` | Unique, `INV-YYYY-NNNN`, generated from PostgreSQL sequence `invoice_number_seq` |
| `appointment_id` | Unique foreign key |
| `amount_centavos` | Integer snapshot of the appointment quote |
| `currency` | `"PHP"` |
| `status` | `UNPAID`, `PAID`, or `VOID` |
| `payment_method` | Null until paid: `CASH`, `CARD`, `GCASH`, or `BANK_TRANSFER` |
| `issued_at` | Issue timestamp |
| `paid_at` | Set when marked paid |
| `voided_at` | Set when voided |

- Invoice numbers use the clinic year in Asia/Manila and a zero-padded sequence value of at least four digits. `nextval('invoice_number_seq')` makes concurrent inserts race-free.
- `POST /api/v1/appointments` creates the appointment and an `UNPAID` invoice in the same transaction.
- The migration and seed backfill an invoice for every existing appointment. Cancelled and no-show appointments receive a `VOID` invoice. Other existing appointments receive an `UNPAID` invoice.
- When an appointment becomes `CANCELLED` or `NO_SHOW`, its `UNPAID` invoice becomes `VOID` in the same transaction. `PAID` invoices stay `PAID`.
- Payment is pay-at-clinic only. There is no online payment gateway.

## Invoice API

- `GET /api/v1/invoices/:id` requires authentication. Unauthenticated requests return `401`.
- Ownership is enforced in the Prisma `where` clause:
  - A `PATIENT` can read an invoice only when the appointment’s `patientId` is the signed-in user.
  - A `DENTIST` can read an invoice only when the appointment’s `dentistId` is that dentist’s profile.
- A cross-patient or cross-dentist read returns `404`, matching the appointment IDOR behavior.
- `GET /api/v1/appointments` and `GET /api/v1/appointments/:id` include a compact `invoice` summary: `id`, `invoiceNumber`, `status`, `amountCentavos`, `currency`, and `paymentMethod`. The summary is loaded with the appointment query, not with a per-row follow-up query.
- `PATCH /api/v1/invoices/:id/mark-paid` is dentist-only and accepts `{ "paymentMethod": "CASH" | "CARD" | "GCASH" | "BANK_TRANSFER" }`.
- Mark-paid transitions `UNPAID` to `PAID` only when the appointment is `CONFIRMED` or `COMPLETED`.
- A `PAID` or `VOID` invoice is immutable. Mark-paid on either returns `409` with code `INVALID_INVOICE_TRANSITION`.
- A patient calling mark-paid receives `403`. An unauthenticated call receives `401`.

## UI

- `/` and `/book` Step 1 show the formatted PHP price beside the duration pill. Service cards stay borderless, keep the selectable radio indicator, and do not overflow at `320px`.
- `/book` Step 4 review and `/book/confirmed/[id]` show the itemized service, the fixed peso price, a compact borderless `Unpaid · Pay at clinic` pill, and a `View Invoice` action.
- `/invoices/[id]` is the printable receipt: Brightshine logo and clinic name, invoice number, issue date, patient and dentist names, itemized service and peso total, and a borderless status pill (`Unpaid` amber, `Paid` emerald, `Void` slate). A paid invoice also shows the payment method. An unpaid invoice shows `Pay at clinic`.
- The receipt card uses `print:shadow-none`. `Print / Save PDF` calls `window.print()`. Print CSS hides the app header, navigation, and print button.
- Patient `/appointments` cards show the invoice status pill and an `Invoice` link.
- Dentist `/dentist` visits show the invoice status pill and an `Invoice` link. `CONFIRMED` or `COMPLETED` visits with an `UNPAID` invoice also show `Mark as Paid` with a Cash / Card / GCash / Bank Transfer picker.

## Test and CI gate

Order of work: this spec, then failing tests, then the fix, then CI.

- Vitest covers the peso formatter, price snapshotting, dentist-only `UNPAID` to `PAID`, immutability, `CANCELLED` / `NO_SHOW` auto-void, and invoice ownership (`401` / `404`).
- Playwright plus `@axe-core/playwright` checks prices on `/` and `/book`, that booking creates an unpaid invoice the patient can open and print, that a dentist can mark a confirmed visit paid, zero horizontal overflow at `320×568`, `390×844`, and `1280×800`, and zero WCAG 2.1 AA violations including `/invoices/[id]`.
- GitHub Actions still runs lint, typecheck, Vitest, Playwright including axe-core, and the production build.
