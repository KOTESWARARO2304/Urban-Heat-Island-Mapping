"""
Complete Example: City Boundary + UHI Analysis
===============================================
Demonstrates the full workflow of using city boundaries for UHI mapping.
"""

import sys
import os
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from backend.city_boundaries import CityBoundaryManager
from backend.uhs_detector import UHSDector


def example_boundary_uhi_workflow():
    """
    Complete workflow example:
    1. Get city boundary
    2. Create analysis grid
    3. Generate simulated LST data
    4. Detect hotspots within city
    5. Report results
    """
    
    print("=" * 70)
    print("City Boundary + UHI Analysis - Complete Example")
    print("=" * 70)
    
    # Configuration
    city_name = "Chennai"
    city_lat = 13.0827
    city_lng = 80.2707
    grid_resolution = 0.01  # ~1 km
    
    # Step 1: Get City Boundary
    print(f"\n[Step 1] Fetching boundary for {city_name}...")
    print("-" * 70)
    
    manager = CityBoundaryManager('./data/boundaries')
    
    try:
        boundary = manager.get_city_boundary(city_name, lat=city_lat, lng=city_lng)
        
        print(f"✓ Boundary loaded successfully")
        print(f"  City: {boundary.name}")
        print(f"  Admin Level: {boundary.admin_level}")
        print(f"  Area: {boundary.area_km2:.2f} km²")
        print(f"  Center: {boundary.center[0]:.4f}°N, {boundary.center[1]:.4f}°E")
        print(f"  Bounding Box:")
        print(f"    South: {boundary.bbox[1]:.4f}°")
        print(f"    West:  {boundary.bbox[0]:.4f}°")
        print(f"    North: {boundary.bbox[3]:.4f}°")
        print(f"    East:  {boundary.bbox[2]:.4f}°")
        
    except Exception as e:
        print(f"✗ Error: {e}")
        return
    
    # Step 2: Create Analysis Grid
    print(f"\n[Step 2] Creating analysis grid (resolution: {grid_resolution}°)...")
    print("-" * 70)
    
    try:
        grid = manager.create_grid_within_boundary(boundary, cell_size_deg=grid_resolution)
        
        print(f"✓ Grid created successfully")
        print(f"  Grid points: {len(grid)}")
        print(f"  Coverage: ~{len(grid) * (grid_resolution * 111)**2:.1f} km²")
        print(f"  First point: ({grid[0][0]:.4f}°E, {grid[0][1]:.4f}°N)")
        
    except Exception as e:
        print(f"✗ Error: {e}")
        return
    
    # Step 3: Generate Simulated LST Data
    print(f"\n[Step 3] Generating simulated LST data...")
    print("-" * 70)
    
    # Create a realistic urban heat island pattern
    center_lon, center_lat = boundary.center[1], boundary.center[0]
    
    # Calculate distance from city center for each grid point
    distances = np.sqrt(
        (grid[:, 0] - center_lon)**2 + 
        (grid[:, 1] - center_lat)**2
    )
    
    # Urban heat island: hotter in center, cooler at edges
    base_temp = 28.0  # Base temperature (°C)
    uhi_intensity = 8.0  # Maximum UHI intensity (°C)
    
    # Exponential decay from center
    temperatures = base_temp + uhi_intensity * np.exp(-distances**2 / 0.01)
    
    # Add some noise
    np.random.seed(42)
    temperatures += np.random.randn(len(temperatures)) * 1.5
    
    print(f"✓ LST data generated")
    print(f"  Temperature range: {temperatures.min():.2f}°C - {temperatures.max():.2f}°C")
    print(f"  Mean temperature: {temperatures.mean():.2f}°C")
    print(f"  Std deviation: {temperatures.std():.2f}°C")
    
    # Step 4: Detect Hotspots
    print(f"\n[Step 4] Detecting urban heat hotspots...")
    print("-" * 70)
    
    # Create 2D temperature grid for hotspot detection
    # (In real scenario, this would be your LST raster)
    grid_size = int(np.sqrt(len(grid))) + 1
    temp_grid = np.full((grid_size, grid_size), -9999.0)
    
    # Map grid points to 2D array
    lon_min, lon_max = grid[:, 0].min(), grid[:, 0].max()
    lat_min, lat_max = grid[:, 1].min(), grid[:, 1].max()
    
    for i, (lon, lat) in enumerate(grid):
        row = int((lat_max - lat) / (lat_max - lat_min) * (grid_size - 1))
        col = int((lon - lon_min) / (lon_max - lon_min) * (grid_size - 1))
        if 0 <= row < grid_size and 0 <= col < grid_size:
            temp_grid[row, col] = temperatures[i]
    
    # Detect hotspots
    detector = UHSDector(threshold_std=2.0)
    result = detector.detect_hotspots(temp_grid, nodata_value=-9999.0)
    
    print(f"✓ Hotspot detection complete")
    print(f"  Detection threshold: {result.statistics['threshold']:.2f}°C")
    print(f"  Number of hotspots: {result.num_hotspots}")
    print(f"  Total hotspot area: {result.statistics['total_hotspot_area']} pixels")
    print(f"  Coverage: {result.statistics['coverage_percentage']:.2f}%")
    
    if result.num_hotspots > 0:
        print(f"  Max hotspot temp: {result.statistics['max_hotspot_temp']:.2f}°C")
        print(f"  Mean hotspot temp: {result.statistics['mean_hotspot_temp']:.2f}°C")
        print(f"  UHI intensity: {result.statistics['max_hotspot_temp'] - result.statistics['mean_lst']:.2f}°C")
    
    # Step 5: Analyze Hotspot Locations
    print(f"\n[Step 5] Analyzing hotspot locations...")
    print("-" * 70)
    
    # Find hottest locations
    hotspot_threshold = result.statistics['threshold']
    hotspot_mask = temperatures > hotspot_threshold
    hotspot_locations = grid[hotspot_mask]
    hotspot_temps = temperatures[hotspot_mask]
    
    if len(hotspot_locations) > 0:
        # Sort by temperature
        sorted_indices = np.argsort(hotspot_temps)[::-1]
        
        print(f"✓ Top 5 hottest locations:")
        for i, idx in enumerate(sorted_indices[:5]):
            lon, lat = hotspot_locations[idx]
            temp = hotspot_temps[idx]
            dist_from_center = np.sqrt(
                (lon - center_lon)**2 + (lat - center_lat)**2
            ) * 111  # Convert to km
            
            print(f"  {i+1}. {temp:.2f}°C at ({lat:.4f}°N, {lon:.4f}°E)")
            print(f"     Distance from center: {dist_from_center:.2f} km")
    
    # Step 6: Summary Statistics
    print(f"\n[Step 6] Summary Statistics")
    print("-" * 70)
    
    # Temperature zones
    cool_mask = temperatures < 25
    moderate_mask = (temperatures >= 25) & (temperatures < 30)
    warm_mask = (temperatures >= 30) & (temperatures < 35)
    hot_mask = (temperatures >= 35) & (temperatures < 40)
    extreme_mask = temperatures >= 40
    
    print(f"Temperature Distribution:")
    print(f"  Cool (<25°C):      {np.sum(cool_mask):4d} points ({np.sum(cool_mask)/len(temperatures)*100:5.1f}%)")
    print(f"  Moderate (25-30°C): {np.sum(moderate_mask):4d} points ({np.sum(moderate_mask)/len(temperatures)*100:5.1f}%)")
    print(f"  Warm (30-35°C):     {np.sum(warm_mask):4d} points ({np.sum(warm_mask)/len(temperatures)*100:5.1f}%)")
    print(f"  Hot (35-40°C):      {np.sum(hot_mask):4d} points ({np.sum(hot_mask)/len(temperatures)*100:5.1f}%)")
    print(f"  Extreme (>40°C):    {np.sum(extreme_mask):4d} points ({np.sum(extreme_mask)/len(temperatures)*100:5.1f}%)")
    
    print(f"\nUHI Metrics:")
    print(f"  City area: {boundary.area_km2:.2f} km²")
    print(f"  Analyzed points: {len(grid)}")
    print(f"  Mean temperature: {temperatures.mean():.2f}°C")
    print(f"  Temperature range: {temperatures.max() - temperatures.min():.2f}°C")
    print(f"  Hotspot coverage: {result.statistics['coverage_percentage']:.2f}%")
    print(f"  UHI intensity: {temperatures.max() - temperatures.mean():.2f}°C")
    
    # Step 7: Recommendations
    print(f"\n[Step 7] Recommendations")
    print("-" * 70)
    
    uhi_intensity = temperatures.max() - temperatures.mean()
    
    if uhi_intensity > 5.0:
        severity = "SEVERE"
        color = "🔴"
    elif uhi_intensity > 3.0:
        severity = "MODERATE"
        color = "🟡"
    else:
        severity = "MILD"
        color = "🟢"
    
    print(f"{color} UHI Severity: {severity} ({uhi_intensity:.2f}°C)")
    print(f"\nMitigation Strategies:")
    
    if uhi_intensity > 5.0:
        print(f"  • Urgent: Increase urban green spaces by 20-30%")
        print(f"  • Implement cool roof programs in hotspot areas")
        print(f"  • Create urban forests in high-temperature zones")
        print(f"  • Enhance water bodies and blue infrastructure")
    elif uhi_intensity > 3.0:
        print(f"  • Expand tree canopy coverage in city center")
        print(f"  • Promote green building practices")
        print(f"  • Improve ventilation corridors")
        print(f"  • Monitor and maintain existing green spaces")
    else:
        print(f"  • Maintain current green infrastructure")
        print(f"  • Continue monitoring temperature trends")
        print(f"  • Prevent further urban densification")
    
    print("\n" + "=" * 70)
    print("✓ Analysis Complete!")
    print("=" * 70)


if __name__ == '__main__':
    example_boundary_uhi_workflow()
