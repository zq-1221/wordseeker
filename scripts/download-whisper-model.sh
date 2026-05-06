#!/bin/bash
# Downloads whisper.cpp base model for offline ASR
set -euo pipefail

MODEL=${1:-base}
MODELS_DIR="$(dirname "$0")/../models"
mkdir -p "$MODELS_DIR"

MODEL_PATH="$MODELS_DIR/ggml-${MODEL}.bin"

if [ -f "$MODEL_PATH" ]; then
  echo "Model already exists at $MODEL_PATH"
  exit 0
fi

case "$MODEL" in
  tiny)   SIZE="tiny" ;;
  base)   SIZE="base" ;;
  small)  SIZE="small" ;;
  medium) SIZE="medium" ;;
  *)      echo "Unknown model: $MODEL (use: tiny, base, small, medium)"; exit 1 ;;
esac

URL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${SIZE}.bin"

echo "Downloading whisper ${SIZE} model..."
curl -L --progress-bar "$URL" -o "$MODEL_PATH"
echo "Downloaded to $MODEL_PATH"
