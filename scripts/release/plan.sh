#!/usr/bin/env bash
set -euo pipefail

tag_ref="refs/tags/$RELEASE_TAG"
if [[ -z "$RELEASE_TAG" || "$RELEASE_TAG" == -* ]] || ! git check-ref-format "$tag_ref"; then
  echo 'La etiqueta no es válida. Usa una versión como v2.0.3.' >&2
  exit 1
fi

# Check both lightweight and annotated tags before starting either build.
refs=$(git ls-remote --tags "$GITHUB_SERVER_URL/$GH_REPO.git" "$tag_ref" "$tag_ref^{}")
sha=$(awk 'NF { sha = $1 } END { print sha }' <<< "$refs")
if [[ -z "$sha" ]]; then
  echo 'mode=create' >> "$GITHUB_OUTPUT"
  exit 0
fi

# A release can already be public if a previous run failed during association.
# Never sign a new debug APK or replace the published installers on a retry.
if release=$(gh release view "$RELEASE_TAG" --json isDraft,assets,url); then
  if ! jq -e '(.isDraft == false) and
      ([.assets[] | select(.state == "uploaded" and .size > 0) | .name] |
       contains(["AndroidHaveABite.apk", "iOSHaveABite.ipa"]))' <<< "$release" >/dev/null; then
    echo 'La release existente está incompleta. Revisa sus archivos antes de continuar.' >&2
    exit 1
  fi
  gh release download "$RELEASE_TAG" --pattern AndroidHaveABite.apk --dir "$RUNNER_TEMP"
  fingerprint=$(scripts/release/apk-fingerprint.sh "$RUNNER_TEMP/AndroidHaveABite.apk")
  if [[ "$sha" != "$GITHUB_SHA" ]] && ! jq -e --arg fp "$fingerprint" 'index($fp) != null' config/android-fingerprints.json >/dev/null; then
    echo 'La etiqueta apunta a otro commit y el certificado del APK no está registrado.' >&2
    exit 1
  fi
  echo 'mode=existing' >> "$GITHUB_OUTPUT"
  echo "fingerprint=$fingerprint" >> "$GITHUB_OUTPUT"
  echo '::notice::La release ya existe. Se ha verificado el APK publicado. Usa otra versión para publicar cambios.'
  printf '[Release existente](%s) · Se conservan ambos instaladores. Usa otra versión para publicar cambios.\n' \
    "$(jq -r '.url' <<< "$release")" >> "$GITHUB_STEP_SUMMARY"
elif [[ "$sha" == "$GITHUB_SHA" ]]; then
  # The tag was created manually and has no release yet.
  echo 'mode=create' >> "$GITHUB_OUTPUT"
else
  echo 'La etiqueta ya apunta a otro commit. Usa una versión nueva.' >&2
  exit 1
fi
