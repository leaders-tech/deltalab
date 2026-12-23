#!/usr/bin/env bash
# This file puts the landing page from before the redesign of 23.12.2026 back into the frontend folder.
# Edit this file only if the files of the old copy move. Run it from anywhere: bash old-landing/restore.sh
# It only changes files; commit and push are done by hand (see README.md next to it).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "$root/frontend/src/landing"
cp -R "$root/old-landing/landing" "$root/frontend/src/landing"
cp "$root/old-landing/index.html" "$root/frontend/index.html"
cp "$root/old-landing/tests/lab.spec.ts" "$root/frontend/tests/e2e/lab.spec.ts"
echo "Old landing page is back in frontend/. Now commit and push (see old-landing/README.md)."
