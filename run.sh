#!/bin/bash
# Move to script directory
cd "$(dirname "$0")"

echo "=================================================="
echo "🚀 Starting BigQuery Release Notes Web App..."
echo "=================================================="

# Check if .venv exists
if [ ! -d ".venv" ]; then
    echo "Virtual environment not found. Setting it up..."
    uv venv
    source .venv/bin/activate
    uv pip install -r requirements.txt
else
    source .venv/bin/activate
fi

# Run the app
echo "Running server on http://localhost:8080..."
python3 app.py
