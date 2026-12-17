#!/usr/bin/env sh
# PROTOTYPE (spike branch, never merged). Builds the Lambda package for arm64 Linux without Docker.
set -eu
cd "$(dirname "$0")"
rm -rf build
mkdir -p build/package
uv export --no-dev --no-hashes --no-emit-project --format requirements.txt > build/requirements.txt
uv pip install --quiet --target build/package --python-version 3.13 \
  --python-platform aarch64-manylinux_2_28 --only-binary :all: -r build/requirements.txt
cp -r src/spike_etl build/package/
find build/package -name "__pycache__" -type d -prune -exec rm -rf {} +
