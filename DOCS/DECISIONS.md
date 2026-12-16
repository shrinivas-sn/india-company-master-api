# Architecture Decisions

- **Database:** Turso (libSQL) free tier in Mumbai (`aws-ap-south-1`), fallback `file:./local.db` locally.
- **Schema:** `companies` table (`WITHOUT ROWID`, `cin` primary key) plus one index on `name_key` (upper-cased, collapsed spaces) so first load (~7.5M row writes) stays under Turso's 10M monthly write limit.
- **No personal data:** Director names, DINs, and email addresses from MCA21 are never collected, stored, or exposed.
