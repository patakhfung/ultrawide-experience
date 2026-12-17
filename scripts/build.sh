#!/bin/bash
# Builds and signs the Mac app, installs it in Applications, then removes the build copy.
# A leftover build copy would show up in Safari as a second, identical extension.
set -euo pipefail
cd "$(dirname "$0")/.."

BUILT="$PWD/build/Build/Products/Release/Ultrawide Experience.app"
INSTALLED="/Applications/Ultrawide Experience.app"
LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

# Runs even when the build fails.
remove_build_copy() {
  if [ -d "$BUILT" ]; then
    pluginkit -r "$BUILT/Contents/PlugIns/Ultrawide Experience Extension.appex" || true
    "$LSREGISTER" -u "$BUILT" || true
  fi
  rm -rf build
}
trap remove_build_copy EXIT

TEAM=$(security find-certificate -c "Apple Development" -p | openssl x509 -noout -subject \
  | sed -nE 's/.*OU ?= ?([A-Z0-9]{10}).*/\1/p' || true)
if [ -z "$TEAM" ]; then
  echo "No Apple Development certificate found. Add your Apple ID in Xcode > Settings > Accounts." >&2
  exit 1
fi

xcodebuild -quiet -project "Ultrawide Experience/Ultrawide Experience.xcodeproj" -scheme "Ultrawide Experience" \
  -configuration Release -derivedDataPath build \
  DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic build

codesign --verify --deep --strict "$BUILT"
rm -rf "$INSTALLED"
ditto "$BUILT" "$INSTALLED"
"$LSREGISTER" -f "$INSTALLED"
echo "Installed: $INSTALLED"
