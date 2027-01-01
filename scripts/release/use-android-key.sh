#!/usr/bin/env bash
# Deja lista la firma estable para Gradle. Sin contraseña configurada sigue con la clave de un solo uso.
set -euo pipefail
file="$RUNNER_TEMP/android-key.json"
if ! git show FETCH_HEAD:config/android-key.json > "$file" 2>/dev/null; then
  echo '::warning::Sin el secreto ANDROID_APP_PASSWORD este APK se firma con una clave nueva y no se instala encima del anterior.'
  exit 0
fi
secret=$(ANDROID_KEY_FILE="$file" node "$(dirname "$0")/android-key.mjs" open "$RUNNER_TEMP/app.p12")
echo "::add-mask::$secret"
{
  echo "HAB_ANDROID_KEYSTORE=$RUNNER_TEMP/app.p12"
  echo "HAB_ANDROID_KEYSTORE_PASSWORD=$secret"
  echo "HAB_ANDROID_KEY_PASSWORD=$secret"
  echo 'HAB_ANDROID_KEY_ALIAS=haveabite'
} >> "$GITHUB_ENV"
