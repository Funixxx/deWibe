#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
