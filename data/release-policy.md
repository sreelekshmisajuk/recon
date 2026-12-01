# Northwind Release Policy

**Owner:** Platform & Reliability Team
**Applies to:** All 40 engineers at Northwind

## 1. Merging to `main` = Deploying to Production
Our CI/CD pipeline automatically deploys any merge to `main` straight to production within 5 minutes. Never merge to `main` unless you are ready for live customer traffic.

## 2. Friday Release Rule (Strict)
* **No Friday production deploys** (and no merges to `main`) after **12:00 PM local time** without explicit written sign-off from the current **Primary On-Call Engineer** in `#ops-releases`.
* If a fix is urgent on Friday afternoon, you must:
  1. Confirm why it cannot wait until Monday morning.
  2. Document a tested **rollback plan** (e.g., revert commit or feature flag toggle).
  3. Get explicit approval from the Primary On-Call Engineer before merging.

## 3. Critical Tier-1 Services (`billing`, `auth`, `checkout`)
* Changes to Tier-1 services require **at least 1 peer approval** from a service owner, **staging verification**, and **30 minutes of active metric watching** after deploy.
* Friday deploys to `billing` are **blocked by default** unless an active P1 customer outage is declared.
