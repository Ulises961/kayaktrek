#!/usr/bin/env bash
# Builds the Skia libraries that @shopify/react-native-skia links, from source, and prints
# the folder to pass to Gradle:
#
#   SKIA_LIBS_DIR="$(mobile/scripts/build-skia.sh)" ./gradlew assembleRelease
#
# Only the folder goes to stdout; everything else goes to stderr. arm64 only, like the app.
#
# Needs: git, python3, gn (Debian: generate-ninja), ninja (ninja-build), the Android NDK
# below (ANDROID_NDK or ANDROID_HOME set), and about 10 GB of disk.
#
# SKIA_BUILD_DIR moves the sources and output (default ~/.cache/kayaktrek-skia).
#
# Upgrading @shopify/react-native-skia: update the three pins below. RN_SKIA_COMMIT is the
# upstream tag of the new version. CONFIG_SHA256 is the checksum of its
# packages/skia/scripts/skia-configuration.ts: compare that file with the previous one and
# carry any change into the gn arguments here before updating the checksum.
set -euo pipefail

RN_SKIA_VERSION=2.14.0
RN_SKIA_COMMIT=55607125aeedf89f443436c96c516eb70217f09e
CONFIG_SHA256=a8b201ccb828f63202c650ff3e7e101e0450dc660d747a6d6f380b2d1063d787

NDK_VERSION=27.1.12297006
ABI=arm64-v8a
LIBS=(skia skshaper svg skottie sksg jsonreader skparagraph skunicode_core skunicode_icu)

log() { echo "build-skia: $*" >&2; }
die() {
  log "$*"
  exit 1
}

mobile_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
build_dir="${SKIA_BUILD_DIR:-$HOME/.cache/kayaktrek-skia}"

for tool in git python3 gn ninja sha256sum; do
  command -v "$tool" >/dev/null || die "$tool is not installed"
done

installed_json="$mobile_dir/node_modules/@shopify/react-native-skia/package.json"
[[ -f $installed_json ]] || die "run pnpm install in $mobile_dir first"
installed=$(python3 -I -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$installed_json")
[[ $installed == "$RN_SKIA_VERSION" ]] ||
  die "react-native-skia $installed is installed, this script builds $RN_SKIA_VERSION; update the pins"

ndk="${ANDROID_NDK:-${ANDROID_HOME:+$ANDROID_HOME/ndk/$NDK_VERSION}}"
[[ -f $ndk/source.properties ]] || die "NDK not found; set ANDROID_NDK or ANDROID_HOME"
grep -q "Pkg.Revision = $NDK_VERSION" "$ndk/source.properties" ||
  die "$ndk is not NDK $NDK_VERSION"

# The script itself is part of the key, so changed arguments rebuild.
key=$(sha256sum "${BASH_SOURCE[0]}" | cut -c1-12)
libs_dir="$build_dir/libs/$RN_SKIA_VERSION-ndk$NDK_VERSION-$key"

if [[ -f $libs_dir/.complete ]]; then
  log "using the cached build"
  echo "$libs_dir"
  exit 0
fi

source_dir="$build_dir/react-native-skia"
skia_dir="$source_dir/externals/skia"

log "fetching react-native-skia $RN_SKIA_VERSION and Skia into $source_dir"
[[ -d $source_dir/.git ]] || git init -q "$source_dir"
git -C "$source_dir" fetch -q --depth 1 https://github.com/Shopify/react-native-skia.git "$RN_SKIA_COMMIT" >&2
git -C "$source_dir" checkout -q --force "$RN_SKIA_COMMIT" >&2
git -C "$source_dir" submodule update --init --depth 1 externals/skia >&2

echo "$CONFIG_SHA256  $source_dir/packages/skia/scripts/skia-configuration.ts" |
  sha256sum --check --status ||
  die "skia-configuration.ts differs from the pinned one; review the gn arguments"

# Only the git dependencies. Running tools/git-sync-deps as a program also downloads a
# prebuilt gn and the Emscripten toolchain.
log "fetching Skia's dependencies"
cd "$skia_dir"
python3 -c '
import runpy
sync = runpy.run_path("tools/git-sync-deps", run_name="sync")
sync["git_sync_deps"]("DEPS", [], True, True)
' >&2

out="out/android/arm64"
gn_args=$(
  cat <<EOF
target_os="android"
target_cpu="arm64"
ndk="$ndk"
cc="clang"
cxx="clang++"
extra_cflags=["-DSKIA_C_DLL","-DHAVE_SYSCALL_GETRANDOM","-DXML_DEV_URANDOM"]
is_official_build=true
is_debug=false
is_component_build=false
skia_use_gl=true
skia_use_piex=true
skia_use_system_expat=false
skia_use_system_freetype2=false
skia_use_system_libjpeg_turbo=false
skia_use_system_libpng=false
skia_use_system_libwebp=false
skia_use_system_zlib=false
skia_enable_tools=false
skia_enable_skottie=true
skia_enable_pdf=false
paragraph_tests_enabled=false
skia_enable_graphite=false
skia_use_dawn=false
skia_use_partition_alloc=false
skia_enable_skparagraph=true
skia_use_system_icu=false
skia_use_harfbuzz=true
skia_use_system_harfbuzz=false
skia_use_icu=true
skia_use_runtime_icu=true
EOF
)

log "building (about 10 minutes on 8 cores)"
gn gen "$out" --args="$gn_args" >&2
ninja -C "$out" "${LIBS[@]}" >&2

mkdir -p "$libs_dir/$ABI"
for lib in "${LIBS[@]}"; do
  cp "$out/lib$lib.a" "$libs_dir/$ABI/"
done
touch "$libs_dir/.complete"

echo "$libs_dir"
