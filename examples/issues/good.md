# Add CSV export for the orders table
labels: feature

## Problem
Support agents copy order rows by hand into spreadsheets when finance asks for monthly reconciliations,
which takes about two hours a month and causes copy errors. They need a one-click export.

## Scope
Add an "Export CSV" button to the Orders page and a `GET /api/orders/export` endpoint that streams the
currently filtered orders as CSV.

## Out of scope
- Excel (.xlsx) format
- Scheduled or emailed exports

## Acceptance criteria
- [ ] The Orders page shows an "Export CSV" button to users with the `support` or `admin` role only
- [ ] `GET /api/orders/export?status=paid&from=2026-11-01&to=2026-11-30` returns `text/csv` with a header row
      `order_id,created_at,customer_email,total_cents,status` and one row per matching order
- [ ] Exports of up to 50,000 rows finish in under 10 seconds on the staging dataset
- [ ] Users without the role get HTTP 403 from the endpoint

## How to verify
- Unit tests for the CSV serializer (quoting of commas and newlines in emails)
- API test for the 403 case
- Run `make load-test SCENARIO=orders_export` on staging and confirm p95 < 10 s
