# Northwind Architecture Decisions (ADRs)

## ADR-001: Standard Backend & Database Stack
* **Approved Backends:** Python (FastAPI) or TypeScript (Node.js).
* **Primary Database:** PostgreSQL for all transactional and product data.
* **Rule:** Do **not** introduce new databases (e.g., MongoDB, DynamoDB, Cassandra) or new message brokers without an approved RFC signed off by the CTO and Tech Leads.

## ADR-002: Zero-Downtime Database Migrations
* Never run destructive schema changes (`DROP COLUMN`, `ALTER TYPE`, `TRUNCATE`) in the same PR as application code changes.
* Use the **expand-and-contract** pattern: add nullable columns first, backfill, switch reads/writes, and clean up in a later release.

## ADR-003: Security & Secrets Hygiene
* Never hardcode API keys, database passwords, or JWT secrets in source code or prompt examples.
* All customer billing endpoints must enforce tenant scoping (`org_id` check) and idempotency keys.
