#!/bin/bash
# Prints the release notes for a version: its section of CHANGELOG.md, then how to install it.
#   scripts/release-notes.sh 1.5.4
set -euo pipefail
cd "$(dirname "$0")/.."

version="${1:?Usage: scripts/release-notes.sh <version>}"
changes=$(awk -v heading="## $version" '$0 == heading { found = 1; next } /^## / { found = 0 } found' CHANGELOG.md)
if [ -z "${changes//[[:space:]]/}" ]; then
  echo "CHANGELOG.md has no section for $version" >&2
  exit 1
fi

cat <<NOTES
$changes

## Installing

Needs macOS 15 and Safari 18 or later, on a Mac with Apple silicon.

**The attached app is not signed by a registered Apple developer**, so macOS and Safari treat it with suspicion:

1. Unzip it and move Ultrawide Experience to Applications.
2. Open it. macOS will block it the first time. Go to System Settings > Privacy & Security and choose Open Anyway.
3. In Safari > Settings > Advanced, turn on "Show features for web developers". Then, in the Developer tab, turn on
   "Allow unsigned extensions". Safari turns this off again each time it quits.
4. In Safari > Settings > Extensions, turn on Ultrawide Experience and allow it on youtube.com and netflix.com.

To avoid step 3, [build it yourself](https://github.com/patakhfung/ultrawide-experience#install) with your own Apple ID in Xcode.
NOTES
