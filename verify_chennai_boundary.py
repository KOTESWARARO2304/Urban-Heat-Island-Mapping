#!/usr/bin/env python3
"""
Quick verification script to check Chennai boundary shape.
This confirms the boundary is a proper polygon (not rectangular bbox).
"""

import json
import matplotlib.pyplot as plt
from shapely.geometry import shape

# Load Chennai boundary
with open('data/boundaries/chennai_boundary.geojson', 'r') as f:
    data = json.load(f)

feature = data['features'][0]
props = feature['properties']
geom = feature['geometry']

print("=" * 60)
print("CHENNAI BOUNDARY VERIFICATION")
print("=" * 60)
print(f"Name: {props['name']}")
print(f"Source: {props['source']}")
print(f"Admin Level: {props['admin_level']}")
print(f"Area: {props['area_km2']:.2f} km²")
print(f"Geometry Type: {geom['type']}")
print(f"Center: {props['center'][0]:.4f}°N, {props['center'][1]:.4f}°E")
print()

# Count coordinate points
if geom['type'] == 'MultiPolygon':
    total_points = sum(len(ring) for polygon in geom['coordinates'] for ring in polygon)
    num_polygons = len(geom['coordinates'])
    print(f"Number of polygons: {num_polygons}")
    print(f"Total coordinate points: {total_points}")
elif geom['type'] == 'Polygon':
    total_points = sum(len(ring) for ring in geom['coordinates'])
    print(f"Total coordinate points: {total_points}")

print()

# Check if it's a rectangular bbox (only 5 points in outer ring)
if geom['type'] == 'Polygon' and len(geom['coordinates'][0]) == 5:
    print("⚠ WARNING: This appears to be a RECTANGULAR BOUNDING BOX!")
    print("   (Only 5 coordinate points)")
else:
    print("✓ SUCCESS: This is a PROPER CITY BOUNDARY POLYGON!")
    print("   (Multiple coordinate points following actual city shape)")

print()

# Visualize the boundary
poly = shape(geom)
fig, ax = plt.subplots(figsize=(10, 10))

if geom['type'] == 'MultiPolygon':
    for polygon in poly.geoms:
        x, y = polygon.exterior.xy
        ax.plot(x, y, 'b-', linewidth=1)
        ax.fill(x, y, alpha=0.3, color='lightblue')
else:
    x, y = poly.exterior.xy
    ax.plot(x, y, 'b-', linewidth=2)
    ax.fill(x, y, alpha=0.3, color='lightblue')

ax.set_xlabel('Longitude')
ax.set_ylabel('Latitude')
ax.set_title(f'{props["name"]} Boundary\n(Source: {props["source"]})')
ax.grid(True, alpha=0.3)
ax.set_aspect('equal')

plt.tight_layout()
plt.savefig('chennai_boundary_verification.png', dpi=150, bbox_inches='tight')
print(f"✓ Boundary visualization saved to: chennai_boundary_verification.png")
print()
print("=" * 60)
