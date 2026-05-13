# City Boundary System Architecture


## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    City Boundary System                          │
│                  for UHI Mapping & Analysis                      │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
        ┌─────────────────────────────────────────┐
        │         User Interfaces                  │
        ├─────────────────────────────────────────┤
        │  • Python API                            │
        │  • REST API (Flask)                      │
        │  • Command Line Tools                    │
        └─────────────────────────────────────────┘
                              │
                              ▼
        ┌─────────────────────────────────────────┐
        │    CityBoundaryManager                   │
        │    (backend/city_boundaries.py)          │
        ├─────────────────────────────────────────┤
        │  • get_city_boundary()                   │
        │  • get_boundary_coordinates()            │
        │  • get_boundary_polygon()                │
        │  • create_grid_within_boundary()         │
        │  • geocode_city()                        │
        └─────────────────────────────────────────┘
                              │
                ┌─────────────┴─────────────┐
                ▼                           ▼
    ┌───────────────────┐       ┌───────────────────┐
    │  Local Cache      │       │  External APIs    │
    │  (GeoJSON Files)  │       │  (OpenStreetMap)  │
    ├───────────────────┤       ├───────────────────┤
    │  • Fast access    │       │  • Overpass API   │
    │  • <0.1s load     │       │  • Nominatim      │
    │  • 10-500 KB      │       │  • 5-30s fetch    │
    └───────────────────┘       └───────────────────┘
                              │
                              ▼
        ┌─────────────────────────────────────────┐
        │         Output Data                      │
        ├─────────────────────────────────────────┤
        │  • CityBoundary object                   │
        │  • GeoJSON geometry                      │
        │  • Shapely polygon                       │
        │  • Grid coordinates                      │
        └─────────────────────────────────────────┘
                              │
                              ▼
        ┌─────────────────────────────────────────┐
        │      UHI Analysis Integration            │
        ├─────────────────────────────────────────┤
        │  • Clip LST rasters                      │
        │  • Detect hotspots                       │
        │  • Generate visualizations               │
        │  • Calculate statistics                  │
        └─────────────────────────────────────────┘
```

## Data Flow

```
┌──────────────┐
│ User Request │
│ (City Name + │
│ Coordinates) │
└──────┬───────┘
       │
       ▼
┌──────────────────┐      ┌─────────────┐
│ Check Local      │─Yes──▶│ Load from   │
│ Cache            │      │ Cache       │
└──────┬───────────┘      └─────┬───────┘
       │ No                     │
       ▼                        │
┌──────────────────┐            │
│ Query Overpass   │            │
│ API              │            │
└──────┬───────────┘            │
       │                        │
       ▼                        │
┌──────────────────┐            │
│ Parse OSM Data   │            │
│ • Filter admin   │            │
│ • Extract geom   │            │
└──────┬───────────┘            │
       │                        │
       ▼                        │
┌──────────────────┐            │
│ Convert to       │            │
│ GeoJSON          │            │
└──────┬───────────┘            │
       │                        │
       ▼                        │
┌──────────────────┐            │
│ Calculate        │            │
│ Properties       │            │
│ • Area           │            │
│ • Center         │            │
│ • Bbox           │            │
└──────┬───────────┘            │
       │                        │
       ▼                        │
┌──────────────────┐            │
│ Save to Cache    │            │
└──────┬───────────┘            │
       │                        │
       └────────────────────────┘
                   │
                   ▼
       ┌──────────────────┐
       │ Return Boundary  │
       │ Object           │
       └──────────────────┘
```

## Component Interaction

```
┌─────────────────────────────────────────────────────────────┐
│                    Application Layer                         │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Web Frontend │  │ Python Script│  │ CLI Tool     │      │
│  │ (Leaflet.js) │  │ (Analysis)   │  │ (Visualize)  │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                 │                 │               │
└─────────┼─────────────────┼─────────────────┼───────────────┘
          │                 │                 │
          └─────────────────┴─────────────────┘
                            │
┌───────────────────────────┼───────────────────────────────────┐
│                    API Layer                                   │
├───────────────────────────┼───────────────────────────────────┤
│                           ▼                                    │
│  ┌────────────────────────────────────────────────┐           │
│  │         Flask REST API                          │           │
│  │  • GET /api/boundary/<city>                     │           │
│  │  • GET /api/geocode?city=<name>                 │           │
│  └────────────────────┬───────────────────────────┘           │
│                       │                                        │
│  ┌────────────────────▼───────────────────────────┐           │
│  │      CityBoundaryManager                        │           │
│  │  (Python API)                                   │           │
│  └────────────────────┬───────────────────────────┘           │
│                       │                                        │
└───────────────────────┼────────────────────────────────────────┘
                        │
┌───────────────────────┼────────────────────────────────────────┐
│                Data Layer                                       │
├───────────────────────┼────────────────────────────────────────┤
│                       ▼                                         │
│  ┌─────────────────────────────┐  ┌──────────────────────┐    │
│  │  Local Cache                │  │  External APIs       │    │
│  │  data/boundaries/           │  │  • Overpass API      │    │
│  │  • chennai_boundary.geojson │  │  • Nominatim         │    │
│  │  • mumbai_boundary.geojson  │  │                      │    │
│  │  • ...                      │  │                      │    │
│  └─────────────────────────────┘  └──────────────────────┘    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Integration with UHI Analysis

```
┌─────────────────────────────────────────────────────────────┐
│                  UHI Analysis Workflow                       │
└─────────────────────────────────────────────────────────────┘

Step 1: Get City Boundary
┌──────────────────────────────────────┐
│ CityBoundaryManager                  │
│ .get_city_boundary('Chennai')        │
└──────────────┬───────────────────────┘
               │
               ▼
Step 2: Load Landsat Data
┌──────────────────────────────────────┐
│ LandsatProcessor                     │
│ .load_required_bands()               │
└──────────────┬───────────────────────┘
               │
               ▼
Step 3: Calculate Indices
┌──────────────────────────────────────┐
│ calculate_ndvi(), calculate_ndbi()   │
└──────────────┬───────────────────────┘
               │
               ▼
Step 4: Calculate LST
┌──────────────────────────────────────┐
│ LSTCalculator                        │
│ .calculate_lst()                     │
└──────────────┬───────────────────────┘
               │
               ▼
Step 5: Clip to City Boundary
┌──────────────────────────────────────┐
│ rasterio.mask()                      │
│ Using boundary.geometry              │
└──────────────┬───────────────────────┘
               │
               ▼
Step 6: Detect Hotspots
┌──────────────────────────────────────┐
│ UHSDector                            │
│ .detect_hotspots()                   │
└──────────────┬───────────────────────┘
               │
               ▼
Step 7: Visualize Results
┌──────────────────────────────────────┐
│ • Map with boundary overlay          │
│ • Hotspot markers                    │
│ • Temperature gradient               │
└──────────────────────────────────────┘
```

## File Structure

```
urban-heat-island-mapping/
│
├── backend/
│   ├── city_boundaries.py ◄─── Core Module
│   │   ├── CityBoundaryManager
│   │   └── CityBoundary (dataclass)
│   │
│   ├── api.py ◄─── REST API
│   │   ├── GET /api/boundary/<city>
│   │   └── GET /api/geocode
│   │
│   ├── landsat_processor.py
│   ├── lst_calculator.py
│   └── uhs_detector.py
│
├── data/
│   └── boundaries/ ◄─── Cache Directory
│       ├── chennai_boundary.geojson
│       ├── mumbai_boundary.geojson
│       └── ...
│
├── visualize_boundaries.py ◄─── CLI Tool
├── test_boundaries.py ◄─── Tests
├── example_boundary_uhi.py ◄─── Example
│
└── Documentation/
    ├── CITY_BOUNDARIES_GUIDE.md
    ├── QUICK_START_BOUNDARIES.md
    └── IMPLEMENTATION_COMPLETE.md
```

## API Endpoints

```
┌─────────────────────────────────────────────────────────────┐
│                    REST API Endpoints                        │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  GET /api/boundary/<city_name>                               │
│  ┌─────────────────────────────────────────────────┐        │
│  │ Query Params:                                    │        │
│  │  • lat: Latitude hint                            │        │
│  │  • lng: Longitude hint                           │        │
│  │  • refresh: Force refresh (true/false)           │        │
│  │                                                   │        │
│  │ Response:                                         │        │
│  │  • name, admin_level, area_km2                   │        │
│  │  • center {lat, lng}                             │        │
│  │  • bbox {south, west, north, east}               │        │
│  │  • geometry (GeoJSON)                            │        │
│  │  • coordinates [(lon, lat), ...]                 │        │
│  └─────────────────────────────────────────────────┘        │
│                                                               │
│  GET /api/geocode                                            │
│  ┌─────────────────────────────────────────────────┐        │
│  │ Query Params:                                    │        │
│  │  • city: City name                               │        │
│  │                                                   │        │
│  │ Response:                                         │        │
│  │  • city: City name                               │        │
│  │  • coordinates {lat, lng}                        │        │
│  └─────────────────────────────────────────────────┘        │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## Class Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    CityBoundary                              │
│                    (dataclass)                               │
├─────────────────────────────────────────────────────────────┤
│ + name: str                                                  │
│ + admin_level: int                                           │
│ + geometry: dict                                             │
│ + bbox: Tuple[float, float, float, float]                   │
│ + center: Tuple[float, float]                                │
│ + area_km2: float                                            │
│ + source: str                                                │
└─────────────────────────────────────────────────────────────┘
                            ▲
                            │
                            │ creates
                            │
┌─────────────────────────────────────────────────────────────┐
│              CityBoundaryManager                             │
├─────────────────────────────────────────────────────────────┤
│ - cache_dir: str                                             │
│ - OVERPASS_URL: str                                          │
│ - NOMINATIM_URL: str                                         │
├─────────────────────────────────────────────────────────────┤
│ + get_city_boundary(name, lat, lng) → CityBoundary          │
│ + get_boundary_coordinates(boundary) → List[Tuple]          │
│ + get_boundary_polygon(boundary) → Polygon                   │
│ + create_grid_within_boundary(boundary) → ndarray           │
│ + geocode_city(name) → Tuple[float, float]                  │
│                                                               │
│ - _fetch_from_osm(name, lat, lng) → CityBoundary            │
│ - _select_best_relation(relations) → dict                   │
│ - _extract_geometry(relation) → dict                        │
│ - _save_to_cache(boundary, filepath)                        │
│ - _load_from_cache(filepath) → CityBoundary                 │
└─────────────────────────────────────────────────────────────┘
```

## Sequence Diagram: Get City Boundary

```
User          Manager         Cache         Overpass API
 │               │              │                │
 │ get_boundary()│              │                │
 ├──────────────>│              │                │
 │               │ check cache  │                │
 │               ├─────────────>│                │
 │               │              │                │
 │               │<─────────────┤                │
 │               │   not found  │                │
 │               │              │                │
 │               │ query OSM    │                │
 │               ├──────────────┼───────────────>│
 │               │              │                │
 │               │              │   OSM data     │
 │               │<─────────────┼────────────────┤
 │               │              │                │
 │               │ parse data   │                │
 │               │──────────┐   │                │
 │               │          │   │                │
 │               │<─────────┘   │                │
 │               │              │                │
 │               │ save cache   │                │
 │               ├─────────────>│                │
 │               │              │                │
 │   boundary    │              │                │
 │<──────────────┤              │                │
 │               │              │                │
```

## Technology Stack

```
┌─────────────────────────────────────────────────────────────┐
│                    Technology Stack                          │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  Core Libraries:                                             │
│  ┌────────────────────────────────────────────┐             │
│  │ • Python 3.8+                               │             │
│  │ • Shapely (polygon operations)              │             │
│  │ • NumPy (array operations)                  │             │
│  │ • Requests (HTTP requests)                  │             │
│  └────────────────────────────────────────────┘             │
│                                                               │
│  Web Framework:                                              │
│  ┌────────────────────────────────────────────┐             │
│  │ • Flask (REST API)                          │             │
│  │ • Flask-CORS (cross-origin requests)        │             │
│  └────────────────────────────────────────────┘             │
│                                                               │
│  Geospatial:                                                 │
│  ┌────────────────────────────────────────────┐             │
│  │ • Rasterio (raster operations)              │             │
│  │ • GeoJSON (data format)                     │             │
│  └────────────────────────────────────────────┘             │
│                                                               │
│  Visualization:                                              │
│  ┌────────────────────────────────────────────┐             │
│  │ • Matplotlib (plotting)                     │             │
│  │ • Pillow (image processing)                 │             │
│  └────────────────────────────────────────────┘             │
│                                                               │
│  External APIs:                                              │
│  ┌────────────────────────────────────────────┐             │
│  │ • OpenStreetMap Overpass API                │             │
│  │ • Nominatim Geocoding API                   │             │
│  └────────────────────────────────────────────┘             │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## Summary

This architecture provides:

✅ **Modular Design**: Separate concerns (fetch, cache, process)
✅ **Multiple Interfaces**: Python API, REST API, CLI
✅ **Performance**: Local caching for fast access
✅ **Scalability**: Works with any city worldwide
✅ **Integration**: Easy to integrate with UHI analysis
✅ **Maintainability**: Clear structure and documentation
