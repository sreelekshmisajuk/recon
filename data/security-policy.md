# Northwind Security Policy

**Owner:** Security & Platform Engineering
**Category:** Security
**Version:** 1.0

## 1. Secrets & Credentials
* Secrets, API keys, private tokens, and database passwords must never be exposed in code, logs, or AI prompts.
* Never hardcode credentials in configuration files or example snippets.

## 2. Sensitive Data Handling
* Sensitive customer, billing, or internal authentication data must not be sent to unapproved external services.
* All customer-facing endpoints must enforce tenant isolation (`org_id`) and explicit authorization checks.
