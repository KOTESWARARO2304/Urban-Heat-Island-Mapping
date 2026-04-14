# City Boundary Clipping for UHI Mapping

## Overview

The UHI mapping system clips heat maps **exactly to city administrative boundaries**, not rectangular bounding boxes. This creates visualizations that follow the actual city shape, like in your reference image.

## How It Works

### Step-by-Step Process

```
1. Fetch City Boundary
   ↓
2. Load Landsat LST Data (rectangular raster)
   ↓
3. Clip Raster to City Boundary Polygon
   ↓
4. Interpolate for Smooth Visualization
   ↓
5. Apply Geometry Mask (keep only pixels inside city)
   ↓
6. Create PNG with Transparency Outside Boundary
   ↓
7. Result: Heat map follows city shape!
```

### Key Implementation Details

#### 1. Boundary Fetching
```python
# Get city boundary from OpenStreetMap
manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# boundary.geometry is a GeoJSON polygon that defines the city shape
```

#### 2. Raster Clipping
```python
# Clip LST raster to city boundary (NOT bounding box!)
from rasterio.mask import mask as rio_mask

with rasterio.open('lst.tif') as src:
    clipped_data, clipped_transform = rio_mask(
        src,
        [boundary.geometry],  # City polygon
        crop=True,
        filled=True,
        nodata=-9999
    )
```

This clips the raster to the **minimum bounding box** but marks pixels outside the polygon as NoData.

#### 3. Geometry Mask
```python
# After interpolation, apply geometry mask to ensure
# ONLY pixels within city boundary are kept
from rasterio.features import geometry_mask

mask_geom = geometry_mask(
    [boundary.geometry],
    transform=transform,
    invert=True,  # True = keep inside, False = keep outside
    out_shape=grid.shape
)

# Apply mask: keep city pixels, set others to NoData
final_grid = np.where(mask_geom, smoothed_grid, nodata)
```

#### 4. Transparent PNG
```python
# Create RGBA image
rgba = np.zeros((height, width, 4), dtype=np.uint8)

# Color the temperature data (green→yellow→red)
# ... color mapping code ...

# CRITICAL: Set alpha channel
rgba[:, :, 3] = 0  # Start with all transparent
rgba[final_grid != nodata, 3] = 178  # Only show pixels inside city (70% opacity)
```

This creates a PNG where:
- **Inside city boundary**: Colored heat map (semi-transparent)
- **Outside city boundary**: Fully transparent

## API Endpoint

### Generic Endpoint (Any City)

```bash
GET /api/city/<city_name>/uhi_raster?lat=<lat>&lng=<lng>
```

**Example:**
```bash
curl "http://localhost:5001/api/city/Chennai/uhi_raster?lat=13.0827&lng=80.2707"
```

**Response:**
```json
{
  "success": true,
  "city": "Chennai",
  "png_url": "/data/chennai/chennai_uhi_lst.png",
  "geotiff_url": "/data/chennai/chennai_uhi_lst.tif",
  "bounds": [[12.8342, 80.0988], [13.2876, 80.3456]],
  "min_celsius": 28.5,
  "max_celsius": 42.3,
  "mean_celsius": 34.2,
  "uhi_intensity": 8.1,
  "area_km2": 426.51,
  "note": "Heat map is clipped to city boundary shape, not rectangular bbox"
}
```

### Chennai-Specific Endpoint

```bash
GET /api/chennai/uhi_raster
```

## Visual Comparison

### ❌ Without Boundary Clipping (Rectangular)
```
┌─────────────────────────┐
│ 🟢🟢🟡🟡🟠🟠🔴🔴🔴🔴 │  ← Rectangular heat map
│ 🟢🟢🟡🟡🟠🟠🔴🔴🔴🔴 │     includes areas outside city
│ 🟢🟢🟡🟡🟠🟠🔴🔴🔴🔴 │
│ 🟢🟢🟡🟡🟠🟠🔴🔴🔴🔴 │
└─────────────────────────┘
```

### ✅ With Boundary Clipping (City Shape)
```
    🟢🟢🟡🟡🟠🟠
  🟢🟢🟡🟡🟠🟠🔴🔴      ← Heat map follows
🟢🟢🟡🟡🟠🟠🔴🔴🔴🔴        actual city boundary
  🟢🟢🟡🟡🟠🟠🔴🔴
    🟢🟢🟡🟡🟠
```

## Code Example

### Complete Workflow

```python
from backend.city_boundaries import CityBoundaryManager
from backend.landsat_processor import LandsatProcessor
from backend.lst_calculator import LSTCalculator
import rasterio
from rasterio.mask import mask as rio_mask
from rasterio.features import geometry_mask

# 1. Get city boundary
manager = CityBoundaryManager()
boundary = manager.get_city_boundary('Chennai', lat=13.0827, lng=80.2707)

# 2. Load Landsat data
processor = LandsatProcessor()
scene_dir = processor.download_scene('LC08_CHENNAI_20240101')
bands = processor.load_required_bands(scene_dir)

# 3. Calculate LST
lst_calc = LSTCalculator()
lst_result = lst_calc.calculate_lst(
    thermal_dn=bands['thermal'].data,
    ndvi=ndvi_data,
    ndbi=ndbi_data
)

# 4. Save LST to temporary GeoTIFF
with rasterio.open('temp_lst.tif', 'w', ...) as dst:
    dst.write(lst_result.lst_data, 1)

# 5. Clip to city boundary
with rasterio.open('temp_lst.tif') as src:
    clipped_data, clipped_transform = rio_mask(
        src,
        [boundary.geometry],
        crop=True,
        filled=True,
        nodata=-9999
    )

# 6. Interpolate for smooth visualization
# ... interpolation code ...

# 7. Apply geometry mask
mask_geom = geometry_mask(
    [boundary.geometry],
    transform=final_transform,
    invert=True,
    out_shape=interpolated_grid.shape
)
final_grid = np.where(mask_geom, interpolated_grid, -9999)

# 8. Create PNG with transparency
rgba = np.zeros((height, width, 4), dtype=np.uint8)

# Color mapping (green→yellow→red)
# ... color code ...

# Set alpha: transparent outside city, semi-transparent inside
rgba[:, :, 3] = 0
rgba[final_grid != -9999, 3] = 178

# Save PNG
from PIL import Image
Image.fromarray(rgba, mode='RGBA').save('chennai_uhi.png')
```

## Frontend Integration

### Leaflet.js Example

```javascript
// Fetch UHI raster for a city
fetch('/api/city/Chennai/uhi_raster?lat=13.0827&lng=80.2707')
  .then(res => res.json())
  .then(data => {
    if (data.success) {
      // Add PNG overlay to map
      const imageOverlay = L.imageOverlay(
        data.png_url,
        data.bounds,  // [[south, west], [north, east]]
        {
          opacity: 0.7,
          interactive: false
        }
      ).addTo(map);
      
      // The PNG has transparency outside city boundary,
      // so only the city shape will be visible!
      
      // Fit map to city bounds
      map.fitBounds(data.bounds);
      
      // Show statistics
      console.log(`UHI Intensity: ${data.uhi_intensity}°C`);
      console.log(`Temperature Range: ${data.min_celsius}°C - ${data.max_celsius}°C`);
    }
  });
```

## Technical Details

### Coordinate System
- **Input**: WGS84 (EPSG:4326) lat/lon
- **Processing**: Same CRS throughout
- **Output**: GeoTIFF and PNG in WGS84

### Resolution
- **Landsat**: 30m thermal, 100m original
- **Interpolated**: ~10m (3x refinement)
- **Smoothing**: Gaussian filter (sigma=1.0)

### Transparency
- **Outside boundary**: Alpha = 0 (fully transparent)
- **Inside boundary**: Alpha = 178 (70% opacity)
- **NoData pixels**: Alpha = 0

### Color Gradient
```
Temperature:  Low ────────────────────────> High
Color:        🟢 Green → 🟡 Yellow → 🔴 Red
Percentile:   2nd ──────── 50th ──────── 98th
```

## Benefits

### 1. Accurate Analysis
- Only analyzes pixels within city limits
- Excludes surrounding rural/suburban areas
- Provides city-specific statistics

### 2. Better Visualization
- Heat map follows actual city shape
- No confusion about city extent
- Professional appearance

### 3. Multi-City Comparison
- Consistent boundary definitions
- Fair comparisons between cities
- Standardized methodology

### 4. Transparency Support
- Overlays cleanly on base maps
- No rectangular artifacts
- Smooth edges

## Troubleshooting

### Issue: Rectangular heat map instead of city shape

**Cause**: Not applying geometry mask after interpolation

**Solution**: Ensure you call `geometry_mask()` on the final interpolated grid:
```python
mask_geom = geometry_mask([boundary.geometry], transform, invert=True, out_shape=grid.shape)
final_grid = np.where(mask_geom, grid, nodata)
```

### Issue: Jagged edges on boundary

**Cause**: Low interpolation resolution

**Solution**: Increase refinement factor:
```python
refine_factor = 5.0  # Higher = smoother edges
```

### Issue: Entire image is transparent

**Cause**: Alpha channel not set correctly

**Solution**: Check alpha assignment:
```python
rgba[:, :, 3] = 0  # Start transparent
rgba[final_grid != nodata, 3] = 178  # Show valid pixels
```

### Issue: Heat map extends beyond city

**Cause**: Geometry mask not applied or inverted incorrectly

**Solution**: Use `invert=True` to keep pixels INSIDE the polygon:
```python
mask_geom = geometry_mask(shapes, transform, invert=True, out_shape=shape)
```

## Files

### Implementation
- `backend/api.py` - `/api/city/<city>/uhi_raster` endpoint
- `backend/city_boundaries.py` - Boundary fetching and management

### Output Files
```
data/
└── <city_name>/
    ├── <city>_uhi_lst_raw.tif    # Original LST (rectangular)
    ├── <city>_uhi_lst.tif         # Clipped LST (city shape)
    └── <city>_uhi_lst.png         # Visualization (transparent outside)
```

## Summary

The system creates UHI heat maps that:

✅ Follow exact city administrative boundaries
✅ Use transparency outside city limits
✅ Provide smooth, interpolated visualization
✅ Support any city worldwide
✅ Generate both GeoTIFF (data) and PNG (display)
✅ Include proper georeferencing
✅ Calculate city-specific statistics

**Result**: Professional heat maps that show only the city, not rectangular regions!
