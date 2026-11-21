#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  printf '%s\n' 'Usage: build-preview10.sh STAGED_PREVIEW OUTPUT_DIRECTORY' >&2
  exit 2
fi

arch_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
staged="$(realpath -- "$1")"
mkdir -p -- "$2"
output="$(realpath -- "$2")"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
name=ArchVerse-Native-0.1.47-r31.alpha23.candidate19.windowpreview10

grep -qF '"version": "0.1.47-r31.alpha23.candidate19.windowpreview10"' "$staged/app/package.json"
cp -a -- "$staged" "$work/$name"
(
  cd -- "$work/$name"
  find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
  sha256sum --quiet -c SHA256SUMS
)
tar --sort=name --owner=0 --group=0 --numeric-owner -cf - -C "$work" "$name" |
  gzip -n > "$work/$name.tar.gz"
cp -- "$arch_dir/preview10/"* "$arch_dir/archverse-overlay.install" \
  "$arch_dir/../common/70-archverse-input.rules" "$work/"
ln -s -- "$name" "$work/payload"
(
  cd -- "$work"
  PKGDEST="$work" makepkg --nodeps --noconfirm
  sha256sum "$name.tar.gz" archverse-overlay-preview10-*.pkg.tar.zst > SHA256SUMS
  sha256sum -c SHA256SUMS
)
cp -- "$work/$name.tar.gz" "$work/"*.pkg.tar.zst "$work/SHA256SUMS" "$output/"
