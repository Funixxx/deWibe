#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $(uname -s) != Darwin ]]; then echo "Run on macOS with Xcode" >&2; exit 1; fi
if [[ ! -s public/wibe.mp3 ]]; then
  export VITE_RADIO_BASE=https://dewibe-pocket.gooddance128.chatgpt.site
fi
if [[ -x node_modules/.bin/cap ]]; then npm run ios:sync
else test -s ios/App/App/public/index.html || { echo 'Run npm ci first'; exit 1; }
fi
VERSION=$(node -p "require('./package.json').version" 2>/dev/null || /usr/libexec/PlistBuddy -c 'Print :version' package.json 2>/dev/null || echo 0.10.12)
out="$PWD/output"
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath "$tmp/build" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  COMPILER_INDEX_STORE_ENABLE=NO build
mkdir -p "$tmp/Payload"
app="$tmp/Payload/App.app"
ditto "$tmp/build/Build/Products/Release-iphoneos/App.app" "$app"
test -s "$app/App"
test -s "$app/public/index.html"
plutil -lint "$app/Info.plist"
xcrun lipo "$app/App" -verify_arch arm64
(cd "$tmp" && /usr/bin/zip -qry "deWibe.ipa" Payload)
unzip -tq "$tmp/deWibe.ipa"
mv "$tmp/deWibe.ipa" "$out/deWibe-$VERSION.ipa"
cd "$out"
shasum -a 256 "deWibe-$VERSION.ipa" > "deWibe-$VERSION.ipa.sha256"
if [[ -z "${CI:-}" ]]; then open -R "$PWD/deWibe-$VERSION.ipa" 2>/dev/null || true; fi
