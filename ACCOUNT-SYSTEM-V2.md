# Hartopia account system v2

This branch introduces a staged account center while retaining Supabase Auth and all existing account IDs.

## What changes
- `cont.html`: dedicated account center for sign-in, sign-up, password recovery, password changes, email-change requests, local sign-out and global sign-out.
- `cont-v2.js`: compatibility helpers for private settings and a minimal account activity journal.
- `supabase-v8-account-system.sql`: additive migration for the non-privileged account type, private settings and user-scoped activity log.
- `index.html`: account entry points open the new center; account type is read from the database profile instead of browser storage.

## Data preservation
The migration does not delete or recreate users, change passwords, alter user UUIDs, or reset profile/progress fields. Existing `profiles` rows, XP, badges, best records, streaks and extras remain in place. The activity/settings tables start empty.

## Deployment order (important)
1. Review and run `supabase-v8-account-system.sql` in the Hartopia Supabase project's SQL Editor.
2. Verify the migration completed successfully. Check that `account_settings` and `account_activity` exist and RLS is enabled.
3. Deploy this branch to a preview/staging environment first. Do not merge to production before the test checklist passes.
4. Test with a disposable account: sign up, email confirmation, sign in, reset password, set new password, change password, request email change, activity log, local sign-out and global sign-out.
5. Test at least one existing account and confirm its UUID, profile, XP, badges, records, streak and extras are unchanged.
6. Only then merge/deploy.

## Important boundaries
- The browser uses only the Supabase publishable key. Never put a service-role key in client code.
- The activity journal is informational telemetry, not proof of identity or authorization.
- `account_type` (elev/profesor) is a product preference only. It must not grant administrative powers. Administrative checks continue to rely on the database-backed `profiles.is_admin` and RLS.
- Supabase Auth controls password storage, email confirmation, recovery and session tokens.
- Global sign-out revokes refresh sessions; already-issued access tokens can remain valid until expiry.
- Supabase Auth does not expose a complete per-device session inventory through this browser client. The UI therefore does not pretend to show a verified list of every active device.

## Known follow-up before production
The legacy progress sync in `cont.js` still uses a local-first merge. This migration deliberately does not change it because a safe ownership migration needs a per-account local snapshot and a conflict-resolution strategy. Do not claim cross-device progress isolation is complete until that work is implemented and tested.
