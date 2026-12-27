#!/usr/bin/env bash
# Optional runner-only fallback for minimal Linux Chrome images.
# Unpack the distro's Hindi font into scratch. No system install or app CSS changes.
set -euo pipefail
folder=$(mktemp -d)
trap 'rm -rf -- "$folder"' EXIT
if [[ -z "$(fc-list :lang=hi)" ]]; then
  if (
    cd "$folder"
    apt-get download fonts-noto-core || exit 1
    dpkg-deb -x fonts-noto-core*.deb data
    mkdir -p fonts
    cp data/usr/share/fonts/truetype/noto/NotoSansDevanagari*.ttf fonts/ || exit 1
    echo "<fontconfig><include>/etc/fonts/fonts.conf</include><dir>$folder/fonts</dir></fontconfig>" > config.xml
  ); then
    export FONTCONFIG_FILE="$folder/config.xml"
  else
    echo 'QA05 BLOCKED no Hindi fallback available'
  fi
fi
if [[ -z "$(fc-list :lang=hi)" ]]; then
  echo 'Missing Hindi glyph coverage'
  exit 1
fi
fc-match ':lang=hi'
bash qa05/browser.sh
