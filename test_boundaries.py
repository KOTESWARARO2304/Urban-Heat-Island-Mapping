"""
Test City Boundaries Module
============================
Quick test script to verify city boundary functionality.
"""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from backend.city_boundaries import CityBoundaryManager


def test_city_boundary():
    """Test basic city boundary functionality."""
    print("Testing City Boundary Manager")
    print("=" * 60)
    
    # Initialize manager
    manager = CityBoundaryManager('./data/boundaries')
    
    # Test city
    city_name = "Chennai"
    lat, lng = 13.0827, 80.2707
    
    print(f"\n1. Fetching boundary for {city_name}...")
    try:
        boundary = manager.get_city_boundary(city_name, lat, lng)
        print(f"   ✓ Success: {boundary.name}")
        print(f"   - Admin Level: {boundary.admin_level}")
        print(f"   - Area: {boundary.area_km2:.2f} km²")
        print(f"   - Center: {boundary.center[0]:.4f}°N, {boundary.center[1]:.4f}°E")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
        return False
    
    print(f"\n2. Getting boundary coordinates...")
    try:
        coords = manager.get_boundary_coordinates(boundary)
        print(f"   ✓ Success: {len(coords)} coordinate points")
        print(f"   - First point: {coords[0]}")
        print(f"   - Last point: {coords[-1]}")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
        return False
    
    print(f"\n3. Creating grid within boundary...")
    try:
        grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)
        print(f"   ✓ Success: {len(grid)} grid points")
        if len(grid) > 0:
            print(f"   - First point: {grid[0]}")
            print(f"   - Grid covers ~{len(grid) * 1.0:.0f} km² (approx)")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
        return False
    
    print(f"\n4. Getting Shapely polygon...")
    try:
        poly = manager.get_boundary_polygon(boundary)
        print(f"   ✓ Success: {poly.geom_type}")
        print(f"   - Area (deg²): {poly.area:.6f}")
        print(f"   - Perimeter (deg): {poly.length:.6f}")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
        return False
    
    print(f"\n5. Testing cache (second fetch)...")
    try:
        import time
        start = time.time()
        boundary2 = manager.get_city_boundary(city_name, lat, lng)
        elapsed = time.time() - start
        print(f"   ✓ Success: Loaded from cache in {elapsed*1000:.1f}ms")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
        return False
    
    print("\n" + "=" * 60)
    print("✓ All tests passed!")
    return True


if __name__ == '__main__':
    success = test_city_boundary()
    sys.exit(0 if success else 1)
