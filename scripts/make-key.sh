#!/usr/bin/env bash
# Makes one permanent signing key and stores it in this repository's secrets.
# Run it once, on your own computer. New APK files then install over old ones.
set -euo pipefail
command -v keytool >/dev/null || { echo "Install Java first."; exit 1; }
command -v gh >/dev/null || { echo "Install the GitHub command line tool first, then run: gh auth login"; exit 1; }
file="$HOME/bokku-signing-key.jks"
[ -e "$file" ] && { echo "$file already exists. Move it first if you really want a new key."; exit 1; }
read -rsp "Choose a password of 12 or more characters: " pass; echo
[ "${#pass}" -ge 12 ] || { echo "Too short."; exit 1; }
export pass
keytool -genkeypair -keystore "$file" -storepass:env pass -keypass:env pass -alias bokku -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Bokku Mart concept"
base64 < "$file" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64
printf %s "$pass" | gh secret set ANDROID_KEYSTORE_PASSWORD
echo "Done. Back up $file and the password somewhere safe. Never put them in the repository."
