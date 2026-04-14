# Quick Start: City Boundaries for UHI Mapping

## Installation

```bash
# Install dependencies
pip install shapely requests

# Or install all requirements
pip install -r requirements.txt
```

## Quick Test

```bash
# Test the implementation
python test_boundaries.py

# Should output:
# ✓ All tests passed!
```

## Basic Usage

### Python API

```python
from backend.city_boundaries import CityBoundaryManager

# Initialize
manager = CityBoundaryManager('./data/boundaries')

# Get boundary
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# Use the data
print(f"Area: {boundary.area_km2:.2f} km²")
print(f"Center: {boundary.center}")

# Get coordinates
coords = manager.get_boundary_coordinates(boundary)

# Create grid
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)
```

### REST API

```bash
# Start server
python backend/api.py

# Get boundary (in another terminal)
curl "http://localhost:5000/api/boundary/Chennai?lat=13.0827&lng=80.2707"

# Geocode city
curl "http://localhost:5000/api/geocode?city=Chennai"
```

### Command Line

```bash
# Visualize boundary
python visualize_boundaries.py Chennai

# Complete example
python example_boundary_uhi.py
```

## Common Tasks

### Task 1: Get City Boundary

```python
manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)
```

### Task 2: Create Analysis Grid

```python
# 1 km resolution
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)

# 100 m resolution
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.001)
```

### Task 3: Clip Raster to City

```python
import rasterio
from rasterio.mask import mask

with rasterio.open('lst.tif') as src:
    clipped, transform = mask(src, [boundary.geometry], crop=True)
```

### Task 4: Check if Point is in City

```python
from shapely.geometry import Point

poly = manager.get_boundary_polygon(boundary)
point = Point(80.2707, 13.0827)  # (lon, lat)
is_inside = poly.contains(point)
```

### Task 5: Get Boundary Info

```python
print(f"Name: {boundary.name}")
print(f"Area: {boundary.area_km2:.2f} km²")
print(f"Center: {boundary.center[0]:.4f}°N, {boundary.center[1]:.4f}°E")
print(f"Bbox: {boundary.bbox}")
```

## Supported Cities

Works with any city in OpenStreetMap:

```python
# India
manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)
manager.get_city_boundary('Mumbai', lat=19.0760, lng=72.8777)
manager.get_city_boundary('Delhi', lat=28.6139, lng=77.2090)

# USA
manager.get_city_boundary('New York', lat=40.7128, lng=-74.0060)
manager.get_city_boundary('Los Angeles', lat=34.0522, lng=-118.2437)

# Europe
manager.get_city_boundary('London', lat=51.5074, lng=-0.1278)
manager.get_city_boundary('Paris', lat=48.8566, lng=2.3522)

# Asia
manager.get_city_boundary('Tokyo', lat=35.6762, lng=139.6503)
manager.get_city_boundary('Singapore', lat=1.3521, lng=103.8198)
```

## Troubleshooting

### Problem: "No boundary found"

**Solution**: Provide coordinate hints
```python
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)
```

### Problem: Slow first fetch

**Solution**: This is normal (5-30 seconds). Subsequent fetches use cache (<0.1s)

### Problem: "Timeout error"

**Solution**: Wait and retry, or use cached boundary

### Problem: Need to refresh boundary

**Solution**: Force refresh from OSM
```python
boundary = manager.get_city_boundary('Chennai', force_refresh=True)
```

## File Locations

```
data/boundaries/
├── chennai_boundary.geojson      # Cached boundary
├── chennai_visualization.png     # Visualization
└── ...
```

## API Endpoints

| Endpoint | Example |
|----------|---------|
| Get boundary | `GET /api/boundary/Chennai?lat=13.0827&lng=80.2707` |
| Geocode | `GET /api/geocode?city=Chennai` |

## Examples

### Example 1: Simple Boundary

```python
from backend.city_boundaries import CityBoundaryManager

manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

print(f"{boundary.name}: {boundary.area_km2:.2f} km²")
```

### Example 2: With UHI Analysis

```python
from backend.city_boundaries import CityBoundaryManager
from backend.uhs_detector import UHSDector

# Get boundary
manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# Create grid
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)

# Analyze (with your LST data)
detector = UHSDector()
result = detector.detect_hotspots(lst_data)

print(f"Hotspots in {boundary.name}: {result.num_hotspots}")
```

### Example 3: Visualize

```bash
python visualize_boundaries.py Chennai
```

### Example 4: Complete Workflow

```bash
python example_boundary_uhi.py
```

## Next Steps

1. ✅ Test: `python test_boundaries.py`
2. ✅ Visualize: `python visualize_boundaries.py Chennai`
3. ✅ Example: `python example_boundary_uhi.py`
4. ✅ Integrate: Use in your UHI analysis
5. ✅ Read: [CITY_BOUNDARIES_GUIDE.md](CITY_BOUNDARIES_GUIDE.md)

## Key Functions

| Function | Purpose |
|----------|---------|
| `get_city_boundary()` | Fetch/load city boundary |
| `get_boundary_coordinates()` | Get coordinate list |
| `get_boundary_polygon()` | Get Shapely polygon |
| `create_grid_within_boundary()` | Generate analysis grid |
| `geocode_city()` | City name → coordinates |

## Performance

- First fetch: 5-30 seconds
- Cached fetch: <0.1 seconds
- Grid generation: 1-10 seconds
- Cache size: 10-500 KB per city

## Resources

- Full Guide: [CITY_BOUNDARIES_GUIDE.md](CITY_BOUNDARIES_GUIDE.md)
- Summary: [BOUNDARY_IMPLEMENTATION_SUMMARY.md](BOUNDARY_IMPLEMENTATION_SUMMARY.md)
- Code: `backend/city_boundaries.py`
- Tests: `test_boundaries.py`
- Examples: `example_boundary_uhi.py`

---

**Ready to use!** Start with `python test_boundaries.py` to verify everything works.
