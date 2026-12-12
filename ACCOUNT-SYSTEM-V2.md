# Hartopia account system v2

This branch introduces a staged account center while retaining Supabase Auth and all existing account IDs.

## What changes
- `cont.html`: dedicated account center for sign-in, sign-up, password recovery, password changes, email-change requests, local sign-out and global sign-out.
- `cont-v2.js`: compatibility helpers for private settings and a minimal account activity journal.
- Migration v8 (now inside `supabase-complet.sql`): additive migration for the non-privileged account type, private settings and user-scoped activity log.
- `index.html`: account entry points open the new center; account type is read from the database profile instead of browser storage.

## Data preservation
The migration does not delete or recreate users, change passwords, alter user UUIDs, or reset profile/progress fields. Existing `profiles` rows, XP, badges, best records, streaks and extras remain in place. The activity/settings tables start empty.

## Status (4 decembrie 2026)
- Migrarea v8 a fost rulată și verificată în Supabase (tabele, coloană, RLS, funcții, trigger). Toate migrările sunt acum în `supabase-complet.sql`.
- `cont.html` este centrul de securitate și setări (parolă, email, tipul contului, activitate, deconectare, ștergere cont). Intrarea/înregistrarea rămâne disponibilă și direct din site, iar jurnalul și progresul rămân în ecranul „Contul și jurnalul meu” din pagina principală.
- Progresul local aparține unui singur cont (`hm-owner`): la deconectare se salvează în cloud și apoi se curăță din browser; un alt cont nu moștenește progresul.
- Pentru „Șterge contul” e nevoie de funcția `delete_my_account` (partea v6 din `supabase-complet.sql`).

## Important boundaries
- The browser uses only the Supabase publishable key. Never put a service-role key in client code.
- The activity journal is informational telemetry, not proof of identity or authorization.
- `account_type` (elev/profesor) is a product preference only. It must not grant administrative powers. Administrative checks continue to rely on the database-backed `profiles.is_admin` and RLS.
- Supabase Auth controls password storage, email confirmation, recovery and session tokens.
- Global sign-out revokes refresh sessions; already-issued access tokens can remain valid until expiry.
- Supabase Auth does not expose a complete per-device session inventory through this browser client. The UI therefore does not pretend to show a verified list of every active device.

## Confidențialitate (v9, 12 decembrie 2026)
- `supabase-v9-confidentialitate.sql` trebuie rulat o dată în Supabase (e inclus și în `supabase-complet.sql`).
- `account_type` nu mai poate fi citit de alți vizitatori; în browser, tipul contului se ia din `user_metadata.role`.
- Profilurile noi de elev sunt private implicit (cele existente nu se schimbă).
- Codul derivat din IP de la clasamente folosește o sare secretă (schema `private`) și se șterge după 24 de ore.
- Progresul local se șterge doar la ieșirea cerută de utilizator, nu la o deconectare involuntară.

## Rămas de făcut
Conflictele reale de progres (același cont, două dispozitive cu valori diferite) folosesc în continuare regula „maximul”, nu o rezolvare per câmp.
