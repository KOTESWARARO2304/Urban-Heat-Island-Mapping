#!/bin/bash

# Urban Heat Island Mapping - Virtual Environment Setup Script
# Run this script to set up an isolated Python environment

echo "🌡️ Setting up Urban Heat Island Mapping Environment..."
echo "================================================"

# Navigate to project directory
cd "$(dirname "$0")"
echo "📁 Working directory: $(pwd)"

# Create virtual environment
echo ""
echo "1️⃣ Creating virtual environment 'uhi_env'..."
python3 -m venv uhi_env

# Activate virtual environment
echo ""
echo "2️⃣ Activating virtual environment..."
source uhi_env/bin/activate

# Upgrade pip
echo ""
echo "3️⃣ Upgrading pip..."
pip install --upgrade pip

# Install core dependencies (compatible versions for TensorFlow)
echo ""
echo "4️⃣ Installing core dependencies..."

# Install numpy first with specific version
pip install "numpy<1.24.3"

# Install TensorFlow (CPU version for macOS)
echo "   Installing TensorFlow (this may take a few minutes)..."
pip install tensorflow

# Install other dependencies
pip install rasterio
pip install scikit-image
pip install scipy
pip install pandas
pip install matplotlib
pip install flask
pip install flask-cors
pip install pillow
pip install scikit-learn
pip install opencv-python-headless

echo ""
echo "✅ Installation complete!"
echo ""
echo "================================================"
echo "🎯 USAGE INSTRUCTIONS:"
echo ""
echo "Every time you want to run the project:"
echo ""
echo "1. Activate the virtual environment:"
echo "   source uhi_env/bin/activate"
echo ""
echo "2. Start the API server:"
echo "   python backend/api.py"
echo ""
echo "3. Open the web interface:"
echo "   Open index.html in your browser"
echo ""
echo "4. When done, deactivate:"
echo "   deactivate"
echo ""
echo "📝 Note: Keep the terminal running for the API server!"
echo "================================================"

