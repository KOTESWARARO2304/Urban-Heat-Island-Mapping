# 🛰️ Urban Heat Island Mapping Project

A comprehensive solution for mapping and analyzing urban heat islands using Landsat satellite data and deep learning.

![Urban Heat Island Mapping](https://img.shields.io/badge/Urban%20Heat%20Island-Mapping-blue)
![Python](https://img.shields.io/badge/Python-3.8+-green)
![TensorFlow](https://img.shields.io/badge/TensorFlow-2.8+-red)
![Flask](https://img.shields.io/badge/Flask-API-yellow)

## 🌡️ Overview

This project implements a complete Urban Heat Island (UHI) analysis workflow using NASA Landsat satellite data and a CNN-based deep learning model for hotspot prediction.

### Key Components

1. **Data Processing Pipeline** - Landsat band extraction and preprocessing
2. **Index Calculations** - NDVI and NDBI computation
3. **LST Calculation** - Land Surface Temperature from thermal bands
4. **Hotspot Detection** - Statistical UHI identification
5. **CNN Model** - Deep learning for heat prediction
6. **Web Interface** - Interactive visualization

## 📁 Project Structure

```
urban-heat-island-mapping/
├── index.html              # Main web interface
├── styles.css              # Styling
├── app.js                  # Frontend logic with API integration
├── README.md               # This file
├── requirements.txt        # Python dependencies
├── TODO.md                 # Implementation progress tracker
├── CITY_BOUNDARIES_GUIDE.md # City boundary documentation
├── visualize_boundaries.py  # Boundary visualization tool
├── test_boundaries.py       # Boundary testing script
├── backend/
│   ├── __init__.py         # Package initialization
│   ├── landsat_processor.py  # Landsat data processing (Steps 1-2)
│   ├── indices.py            # NDVI/NDBI calculations (Step 2)
│   ├── lst_calculator.py     # LST computation (Step 3)
│   ├── uhs_detector.py       # Hotspot detection (Step 4)
│   ├── cnn_model.py          # TensorFlow/Keras CNN (Step 5)
│   ├── dataset.py            # Dataset preparation
│   ├── city_boundaries.py    # City boundary management
│   └── api.py                # Flask API server
└── data/                    # Data storage directory
    ├── boundaries/          # Cached city boundaries
    └── chennai/             # Chennai-specific data
```

## 🚀 Steps to Run the Project

Follow these steps to run the Urban Heat Island Mapping app on your machine.

### Step 1: Open the project folder

```bash
cd urban-heat-island-mapping
```

*(Replace with your actual path if the project is elsewhere.)*

### Step 2: (Optional) Create and activate a virtual environment

**macOS / Linux:**

```bash
python3 -m venv uhi_env
source uhi_env/bin/activate
```

**Windows:**

```bash
python -m venv uhi_env
uhi_env\Scripts\activate
```

### Step 3: Install Python dependencies

```bash
pip install -r requirements.txt
```

### Step 4: Start the server

```bash
python3 backend/api.py
```

*(On Windows you may use `python` instead of `python3`.)*

You should see:

```
Starting UHI Analysis API Server...
==================================================
Open http://localhost:5000 in your browser

 * Running on http://127.0.0.1:5000
```

**If port 5000 is already in use** (e.g. AirPlay Receiver on macOS), use another port:

```bash
PORT=5001 python3 backend/api.py
```

Then use **http://localhost:5001** in the steps below.

### Step 5: Open the app in your browser

1. Open a browser (Chrome, Firefox, Safari, or Edge).
2. Go to **http://localhost:5000** (or **http://localhost:5001** if you used `PORT=5001`).
3. The Urban Heat Island Mapping page should load.

### Step 6: Use the app

1. **Choose a city** – Type a city name and click 🔍, or pick one from the dropdown.
2. **Set date range** – Use the default “last 7 days” or change the start/end dates.
3. Click **🔍 Analyze Temperature Data**.
4. View the map (heat 🔥 and cool ❄️ markers), statistics, and the 7‑day trend chart.

---

**Quick reference (no virtual environment):**

```bash
cd urban-heat-island-mapping
pip install -r requirements.txt
python3 backend/api.py
```

Then open **http://localhost:5000** in your browser.

## 📊 Workflow

### Step 1: Data Collection

```python
from backend.landsat_processor import LandsatProcessor
from datetime import datetime

# Initialize processor
processor = LandsatProcessor('./data')

# Search for Landsat scenes
scenes = processor.search_scenes(
    lat=40.7128,  # New York
    lng=-74.0060,
    start_date=datetime(2024, 1, 1),
    end_date=datetime(2024, 12, 31),
    max_cloud_cover=10.0
)

# Download and preprocess
scene_dir = processor.download_scene(scenes[0].scene_id)
processed = processor.preprocess_bands(scene_dir)
```

### Step 2: Index Calculation

```python
from backend.indices import calculate_ndvi, calculate_ndbi

# Calculate NDVI = (NIR - RED) / (NIR + RED)
ndvi_result = calculate_ndvi(nir, red)
print(f"NDVI: {ndvi_result.mean_value:.4f}")

# Calculate NDBI = (SWIR - NIR) / (SWIR + NIR)
ndbi_result = calculate_ndbi(swir, nir)
print(f"NDBI: {ndbi_result.mean_value:.4f}")
```

### Step 3: LST Calculation

```python
from backend.lst_calculator import LSTCalculator

# Initialize calculator
lst_calc = LSTCalculator(satellite='Landsat 8')

# Calculate LST with emissivity correction
result = lst_calc.calculate_lst(
    thermal_dn=thermal_band,
    ndvi=ndvi_data,
    ndbi=ndbi_data
)

print(f"LST: {result.mean_temp:.2f}°C")
print(f"Range: {result.min_temp:.2f} - {result.max_temp:.2f}°C")
```

### Step 4: UHS Detection

```python
from backend.uhs_detector import UHSDector

# Initialize detector (threshold = mean + 2σ)
detector = UHSDector(threshold_std=2.0)

# Detect hotspots
result = detector.detect_hotspots(lst_data)

print(f"Hotspots detected: {result.num_hotspots}")
print(f"Coverage: {result.statistics['coverage_percentage']:.2f}%")
print(f"UHI Intensity: +{result.statistics.get('uhi_intensity', 0):.2f}°C")
```

### Step 5: CNN Model

```python
from backend.cnn_model import UHIConvNet, ModelConfig, TrainingConfig

# Configure model
config = ModelConfig(
    input_shape=(64, 64, 3),  # LST, NDVI, NDBI
    conv_filters=[32, 64, 128],
    dropout_rate=0.3,
    dense_units=[128, 64]
)

# Build and train
cnn = UHIConvNet(config)
cnn.build_model()
cnn.compile_model()

# Train on data
train_config = TrainingConfig(epochs=100, batch_size=32)
result = cnn.train(X_train, y_train, train_config)

print(f"Accuracy: {result.test_accuracy:.2%}")
print(f"F1 Score: {result.test_f1:.4f}")
```

## 🌐 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/status` | GET | Check API status |
| `/api/cities` | GET | List supported cities |
| `/api/boundary/<city>` | GET | Get city boundary polygon |
| `/api/geocode` | GET | Geocode city name to coordinates |
| `/api/analyze` | POST | Full UHI analysis |
| `/api/indices` | POST | Calculate NDVI/NDBI |
| `/api/lst` | POST | Calculate LST |
| `/api/uhs` | POST | Detect hotspots |
| `/api/train` | POST | Train CNN model |
| `/api/predict` | POST | Make predictions |

### Example API Usage

```bash
# Check status
curl http://localhost:5000/api/status

# Get city boundary
curl http://localhost:5000/api/boundary/Chennai?lat=13.0827&lng=80.2707

# Geocode city
curl http://localhost:5000/api/geocode?city=Chennai

# Analyze city
curl -X POST http://localhost:5000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"lat": 40.7128, "lng": -74.0060, "city": "New York"}'
```

## 🗺️ City Boundaries for UHI Mapping

The system automatically fetches and caches city administrative boundaries from OpenStreetMap for precise UHI analysis.

### Features

- **Automatic Boundary Detection**: Fetches city boundaries using coordinates
- **Polygon Formation**: Converts boundaries to GeoJSON polygons
- **Grid Generation**: Creates analysis grids within city limits
- **Multi-City Support**: Works with any city worldwide
- **Local Caching**: Stores boundaries for fast reuse

### Usage

```python
from backend.city_boundaries import CityBoundaryManager

# Initialize manager
manager = CityBoundaryManager('./data/boundaries')

# Get city boundary
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# Get polygon coordinates
coords = manager.get_boundary_coordinates(boundary)

# Create grid for UHI mapping
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)
```

### Command Line Tool

```bash
# Visualize city boundary and grid
python visualize_boundaries.py Chennai

# Test boundary functionality
python test_boundaries.py
```

See [CITY_BOUNDARIES_GUIDE.md](CITY_BOUNDARIES_GUIDE.md) for detailed documentation.

## 📈 Results

The system generates:

1. **LST Map** - Land Surface Temperature visualization
2. **NDVI Map** - Vegetation index map
3. **NDBI Map** - Built-up index map
4. **UHS Map** - Hotspot binary classification
5. **CNN Prediction** - ML-based heat prediction

### Expected Performance

| Metric | Target | Typical Range |
|--------|--------|---------------|
| LST Accuracy | ±1°C | ±0.5-1.5°C |
| CNN Accuracy | ≥85% | 85-95% |
| Processing Time | <5 min | 1-3 min |

## 🛠️ Technologies

### Frontend
- HTML5/CSS3
- JavaScript (ES6+)
- jQuery (Select2 dependency)
- Leaflet.js (Maps)
- Chart.js (Visualization)
- Select2 (UI Controls)

### Backend
- Python 3.8+
- Flask (API, serves the web app at `/` and static files)
- NumPy (Array processing)
- SciPy (Image processing)
- TensorFlow/Keras (optional; required only for `/api/train` and `/api/predict`)

### Data Sources
- NASA Landsat 8/9
- USGS EarthExplorer
- USGS Earth Data API

## 📅 Timeline (Aug-Dec 2025)

- **Aug-Sep**: ✅ Data Processing Pipeline
- **Oct**: ✅ CNN Model Development
- **Nov**: 🔄 API Integration + Frontend
- **Dec**: 📋 Final Testing + Report

## 🔬 Scientific Background

### NDVI (Normalized Difference Vegetation Index)
```
NDVI = (NIR - RED) / (NIR + RED)
```
- Range: -1 to 1
- Higher values indicate healthier vegetation
- Used to identify green spaces in urban areas

### NDBI (Normalized Difference Built-up Index)
```
NDBI = (SWIR - NIR) / (SWIR + NIR)
```
- Range: -1 to 1
- Higher values indicate built-up/urban areas
- Used to identify urban land use

### LST (Land Surface Temperature)
Derived from thermal infrared bands:
1. DN → Radiance conversion
2. Radiance → Brightness Temperature
3. Emissivity correction
4. Final LST in Celsius

### UHI Detection
```
UHS = LST > (Mean LST + 2 × Std Dev)
```
Hotspots are pixels significantly warmer than the average.

## 🎯 Usage for Your Project

This implementation follows your specified workflow:

### For Report & Viva:
1. Show the complete processing pipeline
2. Demonstrate LST calculation formulas
3. Explain CNN architecture choices
4. Present accuracy metrics (≥85%)

### Maps to Generate:
1. 🌡️ **LST Map** - Temperature gradient
2. 🌿 **NDVI Map** - Vegetation coverage  
3. 🏗️ **NDBI Map** - Built-up areas
4. 🔥 **UHS Map** - Hotspot detection
5. 🤖 **CNN Prediction** - ML classification

## 🤝 Contributing

Contributions welcome! Areas for improvement:
- Real API integration (USGS, GEE)
- Additional city datasets
- Model optimization
- Performance improvements

## 📄 License

MIT License - See LICENSE file for details

## 🙏 Acknowledgments

- NASA Landsat Program
- USGS EROS Center
- OpenStreetMap Contributors
- TensorFlow/Keras Teams

---

**🌡️ Together, let's understand and mitigate urban heat islands for cooler, sustainable cities!**

