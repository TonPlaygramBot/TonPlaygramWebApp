#!/bin/bash
# For the extracted, prebuilt TonPlayGram iPhone test kit. No store upload.
set -euo pipefail
cd "$(dirname "$0")/.."
for tool in xcodebuild pod node npm; do
  command -v "$tool" >/dev/null || { echo "Install $tool on this Mac first."; exit 1; }
done
node -e 'if (Number(process.versions.node.split(".")[0]) < 20) throw Error("Use Node.js 20 or newer")'
test -s dist/pwa/game-packs/android-media.txt || { echo "Extract the complete iOS test kit first."; exit 1; }
unset ANDROID_LAUNCHER
export APP_BUILD="$(node -p 'require("./dist/version.json").build')"
node scripts/restore-ios-media.mjs
npm ci --ignore-scripts --no-audit --no-fund
node node_modules/@capacitor/cli/bin/capacitor sync ios
open ios/App/App.xcworkspace
