#!/usr/bin/env bash
# Plays the launcher's current profile with a mod folder linked in (dev mode, reload on save).
# usage: ./run.sh [mod folder] [mod run options, e.g. --eval] [-- game arguments]
# The mod folder defaults to this script's folder.
set -euo pipefail

launcher="${XDG_DATA_HOME:-$HOME/.local/share}/longshot/launcher"
profile="$launcher/profiles/$(jq -r .currentProfile "$launcher/launcher-settings.json")"
# the builder of the version the profile plays, so mod tools and game match
builder="$launcher/versions/$(jq -r .version "$profile/profile.json")/Longshot.x86_64"

mod_dir="$(dirname "$(realpath "$0")")"
if [[ $# -gt 0 && -d $1 ]]; then
  mod_dir="$(realpath "$1")"
  shift
fi

# --profile takes a folder: a bare id is read as a path from the current folder
"$builder" --profile "$profile" mod check --types "$mod_dir"
exec "$builder" --profile "$profile" mod run "$mod_dir" "$@"
