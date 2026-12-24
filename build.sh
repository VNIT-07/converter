#!/bin/sh
set -eu

cd "$(dirname "$0")"
mkdir -p dist
cp index.html studio.css ascii-video.js settings.js shaders.js snow.js dist/
