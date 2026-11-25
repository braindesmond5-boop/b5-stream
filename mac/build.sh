#!/bin/bash
# Builds B5 Stream.app into ~/Applications using macOS Command Line Tools (swiftc).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$HOME/Applications/B5 Stream.app}"
VERSION="$(APP_DIR="$APP_DIR" node -p "require(process.env.APP_DIR + '/package.json').version")"
NODE_BIN="$(command -v node)"
STREAM_PORT="${B5_STREAM_PORT:-4355}"
# Prefer a stable local code-signing certificate so macOS remembers Camera/Mic/Screen permissions across rebuilds
if [ -n "${SIGN_IDENTITY:-}" ]; then
  SIGN_ID="$SIGN_IDENTITY"
elif security find-identity -v -p codesigning 2>/dev/null | grep -q '"B5 Stream Local Dev"'; then
  SIGN_ID="B5 Stream Local Dev"
else
  SIGN_ID="-"
fi
ARCH="$(uname -m)"
TARGET="${ARCH}-apple-macos12.0"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TMP/B5Stream.app/Contents/MacOS" "$TMP/B5Stream.app/Contents/Resources"

swiftc -O -target "$TARGET" \
  -framework Cocoa -framework WebKit -framework AVFoundation -framework CoreMedia -framework CoreMediaIO -framework CoreImage -framework CoreGraphics -framework CoreAudio -framework ImageIO -framework UniformTypeIdentifiers \
  "$APP_DIR/mac/main.swift" -o "$TMP/B5Stream.app/Contents/MacOS/B5Stream"
if [ -f "$APP_DIR/mac/B5Stream.icns" ]; then
  cp "$APP_DIR/mac/B5Stream.icns" "$TMP/B5Stream.app/Contents/Resources/B5Stream.icns"
fi

PLIST="$TMP/B5Stream.app/Contents/Info.plist"
cat > "$PLIST" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>B5 Stream</string>
  <key>CFBundleDisplayName</key><string>B5 Stream</string>
  <key>CFBundleIdentifier</key><string>local.b5stream.app</string>
  <key>CFBundleExecutable</key><string>B5Stream</string>
  <key>CFBundleIconFile</key><string>B5Stream</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSCameraUsageDescription</key><string>B5 Stream uses your camera for live church streaming.</string>
  <key>NSMicrophoneUsageDescription</key><string>B5 Stream uses your microphone or soundboard for live church audio.</string>
  <key>NSScreenCaptureUsageDescription</key><string>B5 Stream captures displays and windows for live presentations and scripture slides.</string>
  <key>NSLocalNetworkUsageDescription</key><string>B5 Stream connects to volunteer remotes, wireless phone cameras, and IP/PTZ cameras on your local Wi-Fi.</string>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict>
</plist>
EOF

# Safely write dynamic paths/versions using PlistBuddy so special XML characters never break Info.plist
/usr/libexec/PlistBuddy -c "Add :CFBundleShortVersionString string $VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleVersion string $VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :StreamDir string $APP_DIR" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :StreamPort string $STREAM_PORT" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :NodeBin string $NODE_BIN" "$PLIST"

codesign --force --sign "$SIGN_ID" "$TMP/B5Stream.app" >/dev/null
rm -rf "$OUT"
mkdir -p "$(dirname "$OUT")"
mv "$TMP/B5Stream.app" "$OUT"
touch "$OUT"
echo "Built $OUT"
