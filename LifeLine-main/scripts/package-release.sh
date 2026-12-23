#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
output_dir="$(mkdir -p "${1:-artifacts}" && cd "${1:-artifacts}" && pwd)"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT

# Build from the committed tree so the archive matches the release tag.
git archive --format=tar --prefix=LifeLine/ HEAD | tar -xf - -C "$stage"
project="$stage/LifeLine"
version="$(node -p 'require(process.argv[1]).version' "$project/client/package.json")"
server_version="$(node -p 'require(process.argv[1]).version' "$project/server/package.json")"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ || "$version" != "$server_version" ]]; then
  echo "Expected matching frontend and backend release versions." >&2
  exit 1
fi

npm --prefix "$project/client" ci
npm --prefix "$project/client" run build
rm -rf "$project/client/node_modules"
archive="LifeLine-v$version.zip"
(cd "$stage" && zip -qr "$archive" LifeLine)
unzip -tq "$stage/$archive"
mv "$stage/$archive" "$output_dir/$archive"
printf '%s\n' "$output_dir/$archive"
