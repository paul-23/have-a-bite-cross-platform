#!/usr/bin/env bash
set -euo pipefail

apk=${1:?Indica la ruta del APK}
tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)
package_info=$("$tools/aapt" dump badging "$apk")
if [[ ${package_info%%$'\n'*} != "package: name='com.haveabite.games' "* ]]; then
  echo 'El APK no corresponde a com.haveabite.games.' >&2
  exit 1
fi

# Use the same verifier as apksigner. Never trust a certificate extracted
# from an unverified ZIP or a public-key hash in place of a certificate hash.
fingerprint=$(java -cp "$tools/lib/apksigner.jar" "$(dirname "$0")/ApkFingerprint.java" "$apk")
if [[ ! $fingerprint =~ ^([A-F0-9]{2}:){31}[A-F0-9]{2}$ ]]; then
  echo 'Huella del certificado no válida.' >&2
  exit 1
fi
printf '%s\n' "$fingerprint"
