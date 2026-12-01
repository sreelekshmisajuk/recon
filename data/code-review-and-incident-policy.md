# Northwind Code Review & Incident Response Policy

**Owner:** Engineering Leadership
**Category:** Engineering & Operations
**Version:** 1.0

## 1. Code Review Policy
* All production changes require at least one peer review approval before merging to `main`.
* Changes touching critical services (`billing`, `auth`, `checkout`) require additional review from a service owner and staging verification.

## 2. Incident Response Policy
* Critical incidents (P1/P2) must follow the documented escalation procedure in `#ops-releases` and page the primary on-call engineer immediately.
* Hotfixes during an active incident require a documented rollback plan and post-incident review.
