# City Boundaries for UHI Mapping

## Overview

This guide explains how to find city boundaries using coordinates and form polygons for Urban Heat Island (UHI) mapping.

## Features

### 1. Automatic Boundary Fetching
- Fetches administrative boundaries from OpenStreetMap
- Supports any city worldwide
- Caches boundaries locally for fast reuse
- Handles multiple admin levels (municipality, district, county)

### 2. Polygon Formation
- Converts boundaries to GeoJSON polygons
- Supports both simple Polygons and MultiPolygons
- Calculates area, center, and bounding box
- Provides coordinate lists for visualization

### 3. Grid Generation
- Creates regular grids within city boundaries
- Configurable resolution for UHI analysis
- Filters points to stay within city limits
- Useful for spatial interpolation

## Usage

### Python API

#### Basic Usage

```python
from backend.city_boundaries import CityBoundaryManager

# Initialize manager
manager = CityBoundaryManager('./data/boundaries')

# Get city boundary
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# Print information
print(f"City: {boundary.name}")
print(f"Area: {boundary.area_km2:.2f} km²")
print(f"Center: {boundary.center}")
print(f"Bounding Box: {boundary.bbox}")

# Get polygon coordinates
coords = manager.get_boundary_coordinates(boundary)
print(f"Boundary has {len(coords)} points")

# Create grid for UHI mapping
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)
print(f"Grid has {len(grid)} points")
```

#### Advanced Usage

```python
# Force refresh from OpenStreetMap
boundary = manager.get_city_boundary('Chennai', force_refresh=True)

# Get Shapely polygon for spatial operations
poly = manager.get_boundary_polygon(boundary)

# Check if point is within city
from shapely.geometry import Point
point = Point(80.2707, 13.0827)  # (lon, lat)
is_inside = poly.contains(point)

# Geocode city name to coordinates
lat, lng = manager.geocode_city('Chennai')
```

### REST API

#### Get City Boundary

```bash
# Basic request
curl "http://localhost:5000/api/boundary/Chennai"

# With coordinate hints
curl "http://localhost:5000/api/boundary/Chennai?lat=13.0827&lng=80.2707"

# Force refresh from OSM
curl "http://localhost:5000/api/boundary/Chennai?refresh=true"
```

Response:
```json
{
  "success": true,
  "boundary": {
    "name": "Chennai",
    "admin_level": 8,
    "center": {
      "lat": 13.0827,
      "lng": 80.2707
    },
    "bbox": {
      "south": 12.8342,
      "west": 80.0988,
      "north": 13.2876,
      "east": 80.3456
    },
    "area_km2": 426.51,
    "geometry": {
      "type": "Polygon",
      "coordinates": [[...]]
    },
    "coordinates": [[80.0988, 12.8342], ...],
    "source": "OpenStreetMap"
  }
}
```

#### Geocode City

```bash
curl "http://localhost:5000/api/geocode?city=Chennai"
```

Response:
```json
{
  "success": true,
  "city": "Chennai",
  "coordinates": {
    "lat": 13.0827,
    "lng": 80.2707
  }
}
```

### Command Line Tool

```bash
# Visualize city boundary
python visualize_boundaries.py Chennai

# With coordinate hints
python visualize_boundaries.py "New York" --lat 40.7128 --lng -74.0060

# Other cities
python visualize_boundaries.py London
python visualize_boundaries.py Tokyo
python visualize_boundaries.py "Los Angeles"
```

This creates:
1. Console output with boundary statistics
2. PNG visualization showing boundary and grid
3. Cached GeoJSON file for future use

## How It Works

### 1. Boundary Fetching

The system uses OpenStreetMap's Overpass API to fetch administrative boundaries:

```
Query: Find relations with boundary=administrative and name=Chennai
Filter: Prefer admin_level 8 (municipality) over 7 (district) or 6 (county)
Extract: Outer way geometries to form polygon
Convert: OSM format → GeoJSON
```

### 2. Coordinate System

- Input/Output: WGS84 (EPSG:4326) - latitude/longitude
- Coordinates: [longitude, latitude] (GeoJSON standard)
- Polygons: Closed rings (first point = last point)

### 3. Polygon Formation

```python
# Single polygon
{
  "type": "Polygon",
  "coordinates": [
    [[lon1, lat1], [lon2, lat2], ..., [lon1, lat1]]  # Outer ring
  ]
}

# Multiple polygons (e.g., city with islands)
{
  "type": "MultiPolygon",
  "coordinates": [
    [[[lon1, lat1], ...]],  # Polygon 1
    [[[lon1, lat1], ...]]   # Polygon 2
  ]
}
```

### 4. Grid Generation

For UHI mapping, we create a regular grid within the city boundary:

```python
# 1. Define grid spacing (e.g., 0.01° ≈ 1 km)
cell_size = 0.01

# 2. Create regular grid over bounding box
x_coords = np.arange(minx, maxx, cell_size)
y_coords = np.arange(miny, maxy, cell_size)

# 3. Filter points inside boundary
grid_points = [p for p in all_points if polygon.contains(p)]
```

## Integration with UHI Analysis

### Step 1: Get City Boundary

```python
manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)
```

### Step 2: Load Landsat Data

```python
from backend.landsat_processor import LandsatProcessor

processor = LandsatProcessor()
scene_dir = processor.download_scene('LC08_CHENNAI_20240101')
bands = processor.load_required_bands(scene_dir)
```

### Step 3: Clip to City Boundary

```python
import rasterio
from rasterio.mask import mask

# Load LST raster
with rasterio.open('lst.tif') as src:
    # Clip to city boundary
    shapes = [boundary.geometry]
    clipped_data, clipped_transform = mask(src, shapes, crop=True)
```

### Step 4: Detect Hotspots

```python
from backend.uhs_detector import UHSDector

detector = UHSDector()
result = detector.detect_hotspots(clipped_data[0])

print(f"Hotspots in {boundary.name}: {result.num_hotspots}")
```

### Step 5: Visualize on Map

```javascript
// Frontend: Display boundary on Leaflet map
fetch(`/api/boundary/Chennai`)
  .then(res => res.json())
  .then(data => {
    const boundary = data.boundary;
    
    // Add polygon to map
    L.geoJSON(boundary.geometry, {
      style: {
        color: '#3388ff',
        weight: 2,
        fillOpacity: 0.1
      }
    }).addTo(map);
    
    // Fit map to boundary
    map.fitBounds([
      [boundary.bbox.south, boundary.bbox.west],
      [boundary.bbox.north, boundary.bbox.east]
    ]);
  });
```

## Supported Cities

The system works with any city that has administrative boundaries in OpenStreetMap. Examples:

### India
- Chennai, Mumbai, Delhi, Bangalore, Kolkata, Hyderabad

### USA
- New York, Los Angeles, Chicago, Houston, Phoenix, Philadelphia

### Europe
- London, Paris, Berlin, Madrid, Rome, Amsterdam

### Asia
- Tokyo, Beijing, Shanghai, Seoul, Singapore, Bangkok

### Others
- Sydney, Melbourne, Toronto, São Paulo, Mexico City

## Data Sources

### OpenStreetMap Overpass API
- URL: https://overpass-api.de/api/interpreter
- Data: Administrative boundaries (relations)
- License: ODbL (Open Database License)
- Rate Limit: ~2 requests/second

### Nominatim Geocoding
- URL: https://nominatim.openstreetmap.org
- Data: City coordinates
- License: ODbL
- Rate Limit: 1 request/second

## Caching

Boundaries are cached locally to avoid repeated API calls:

```
data/boundaries/
├── chennai_boundary.geojson
├── new_york_boundary.geojson
├── london_boundary.geojson
└── ...
```

Cache files include:
- Boundary geometry (GeoJSON)
- Metadata (name, admin level, area)
- Center coordinates
- Bounding box

To refresh cache:
```python
boundary = manager.get_city_boundary('Chennai', force_refresh=True)
```

## Troubleshooting

### Issue: "No boundary found"

**Cause:** City name not recognized by OpenStreetMap

**Solution:** 
1. Try with coordinate hints: `lat=13.0827, lng=80.2707`
2. Use official city name (e.g., "New York City" not "NYC")
3. Check spelling and capitalization

### Issue: "Multiple boundaries found"

**Cause:** City has multiple admin levels

**Solution:** System automatically selects best match (prefers level 8)

### Issue: "Timeout error"

**Cause:** Overpass API is slow or overloaded

**Solution:**
1. Wait and retry
2. Use cached boundary if available
3. Increase timeout in code

### Issue: "Geometry extraction failed"

**Cause:** Complex boundary with holes or multiple parts

**Solution:** System handles MultiPolygons automatically

## Performance

### Boundary Fetching
- First fetch: 5-30 seconds (depends on city size)
- Cached fetch: <0.1 seconds
- Cache size: 10-500 KB per city

### Grid Generation
- 0.01° resolution: ~10,000 points for medium city
- 0.001° resolution: ~1,000,000 points
- Time: 1-10 seconds depending on resolution

## Best Practices

1. **Always provide coordinate hints** for faster, more accurate results
2. **Use caching** - don't force refresh unless necessary
3. **Choose appropriate grid resolution** - 0.01° for visualization, 0.001° for analysis
4. **Handle MultiPolygons** - some cities have multiple parts
5. **Respect API rate limits** - cache boundaries locally

## Examples

### Example 1: Chennai UHI Analysis

```python
# Get Chennai boundary
manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# Create analysis grid (1 km resolution)
grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)

# Analyze each grid point
temperatures = []
for lon, lat in grid:
    temp = get_temperature_at_point(lon, lat)  # Your LST function
    temperatures.append(temp)

# Find hotspots
hotspot_threshold = np.mean(temperatures) + 2 * np.std(temperatures)
hotspots = grid[np.array(temperatures) > hotspot_threshold]

print(f"Found {len(hotspots)} hotspot locations in {boundary.name}")
```

### Example 2: Multi-City Comparison

```python
cities = ['Chennai', 'Mumbai', 'Delhi', 'Bangalore']
results = {}

for city in cities:
    boundary = manager.get_city_boundary(city)
    
    # Analyze UHI for each city
    uhi_intensity = analyze_uhi(boundary)
    
    results[city] = {
        'area_km2': boundary.area_km2,
        'uhi_intensity': uhi_intensity,
        'hotspot_coverage': calculate_coverage(boundary)
    }

# Compare results
for city, data in results.items():
    print(f"{city}: {data['uhi_intensity']:.2f}°C UHI intensity")
```

## References

- OpenStreetMap: https://www.openstreetmap.org
- Overpass API: https://overpass-api.de
- Nominatim: https://nominatim.org
- GeoJSON Specification: https://geojson.org
- Shapely Documentation: https://shapely.readthedocs.io

## License

This module uses OpenStreetMap data, which is licensed under the Open Database License (ODbL). Any derived work must also be open and attribute OSM contributors.

Attribution: "© OpenStreetMap contributors"
