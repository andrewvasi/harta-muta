#!/usr/bin/env bash
# Rulează teste/baza-de-date.sql pe o bază temporară dintr-un PostgreSQL local (16+). Nu atinge producția.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="hartopia_test_$$"
if [ "$(id -u)" = 0 ]; then as() { su postgres -s /bin/bash -c "$(printf '%q ' "$@")"; }; else as() { "$@"; }; fi
as createdb "$DB"
trap 'as dropdb --if-exists "$DB"' EXIT
as psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$PWD/teste/baza-de-date.sql"
