#!/usr/bin/env bash
# Fail if a migration added on this branch sorts before the newest migration
# already on the base branch. Migrations run in file-name order, so such a file
# would run at a different point on fresh and on upgraded databases.
#
# Usage: scripts/check-migration-order.sh <base-ref>   (e.g. origin/main)
set -euo pipefail
base="${1:?usage: $0 <base-ref>}"
pattern='^backend/src/(migrations|modules/[^/]+/migrations)/[0-9][^/]*\.ts$'

newest=$(git ls-tree -r --name-only "$base" -- backend/src | grep -E "$pattern" | xargs -rn1 basename | sort | tail -1)
[ -z "$newest" ] && { echo "No migrations on $base."; exit 0; }

bad=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  name=$(basename "$f")
  if [[ "$name" < "$newest" ]]; then
    echo "::error file=$f::$name sorts before $newest, the newest migration on $base. Rename it so it sorts after."
    bad=1
  fi
done < <(git diff --name-only --diff-filter=A "$base"...HEAD | grep -E "$pattern" || true)

[ "$bad" -eq 0 ] && echo "Migration order OK (newest on $base: $newest)."
exit "$bad"
