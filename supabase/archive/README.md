# Archived draft migration

`20261214150000_phase1_core_foundation.sql` is the earlier organization-scoped Phase 1 draft. It was **never applied to any database**.

It was moved out of `migrations/` because it creates the same tables as `migrations/0001_foundation.sql` (`profiles`, `approvals`, `activity_logs`) with a different design (organization-scoped, UUID `requested_by`). The application code, tests and later migrations (0002 to 0009) are built on the owner-scoped design in `0001`. Running both would fail.

To restore it: `git mv supabase/archive/20261214150000_phase1_core_foundation.sql supabase/migrations/` and adapt the app to it. Ideas worth keeping from it: `organizations` for multi-user teams later, approval `expires_at` and `cancelled`/`expired` states, and `risk_level`.