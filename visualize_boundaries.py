"""
City Boundary Visualization
============================
Visualize city boundaries and UHI mapping polygons.

Usage:
    python visualize_boundaries.py Chennai
    python visualize_boundaries.py "New York" --lat 40.7128 --lng -74.0060
"""

import argparse
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from backend.city_boundaries import CityBoundaryManager

try:
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MPLPolygon
    from shapely.geometry import shape
    HAS_MATPLOTLIB = True
except ImportError:
    HAS_MATPLOTLIB = False
    print("Warning: matplotlib not installed. Install with: pip install matplotlib")


def visualize_boundary(city_name: str, lat=None, lng=None):
    """
    Visualize city boundary.
    
    Args:
        city_name (str): City name
        lat (float): Optional latitude hint
        lng (float): Optional longitude hint
    """
    print(f"Fetching boundary for {city_name}...")
    print("=" * 60)
    
    # Initialize manager
    manager = CityBoundaryManager('./data/boundaries')
    
    # Get boundary
    try:
        boundary = manager.get_city_boundary(city_name, lat, lng)
    except Exception as e:
        print(f"Error: {e}")
        return
    
    # Print information
    print(f"\nCity: {boundary.name}")
    print(f"Admin Level: {boundary.admin_level}")
    print(f"Center: {boundary.center[0]:.4f}°N, {boundary.center[1]:.4f}°E")
    print(f"Area: {boundary.area_km2:.2f} km²")
    print(f"Bounding Box:")
    print(f"  South: {boundary.bbox[1]:.4f}°")
    print(f"  West:  {boundary.bbox[0]:.4f}°")
    print(f"  North: {boundary.bbox[3]:.4f}°")
    print(f"  East:  {boundary.bbox[2]:.4f}°")
    print(f"Source: {boundary.source}")
    
    # Get coordinates
    coords = manager.get_boundary_coordinates(boundary)
    print(f"\nBoundary has {len(coords)} coordinate points")
    
    # Create grid
    print("\nGenerating grid within boundary...")
    grid = manager.create_grid_within_boundary(boundary, cell_size_deg=0.01)
    print(f"Grid contains {len(grid)} points")
    
    # Visualize if matplotlib available
    if HAS_MATPLOTLIB:
        print("\nCreating visualization...")
        
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(16, 8))
        
        # Plot 1: Boundary polygon
        poly = manager.get_boundary_polygon(boundary)
        
        if poly.geom_type == 'Polygon':
            x, y = poly.exterior.xy
            ax1.plot(x, y, 'b-', linewidth=2, label='Boundary')
            ax1.fill(x, y, alpha=0.3, color='lightblue')
        elif poly.geom_type == 'MultiPolygon':
            for p in poly.geoms:
                x, y = p.exterior.xy
                ax1.plot(x, y, 'b-', linewidth=2)
                ax1.fill(x, y, alpha=0.3, color='lightblue')
        
        ax1.plot(boundary.center[1], boundary.center[0], 'r*', 
                markersize=15, label='Center')
        ax1.set_xlabel('Longitude')
        ax1.set_ylabel('Latitude')
        ax1.set_title(f'{boundary.name} - Administrative Boundary')
        ax1.legend()
        ax1.grid(True, alpha=0.3)
        ax1.set_aspect('equal')
        
        # Plot 2: Grid within boundary
        if poly.geom_type == 'Polygon':
            x, y = poly.exterior.xy
            ax2.plot(x, y, 'b-', linewidth=2, label='Boundary')
        elif poly.geom_type == 'MultiPolygon':
            for p in poly.geoms:
                x, y = p.exterior.xy
                ax2.plot(x, y, 'b-', linewidth=2)
        
        # Plot grid points
        if len(grid) > 0:
            ax2.scatter(grid[:, 0], grid[:, 1], c='red', s=1, 
                       alpha=0.5, label=f'Grid ({len(grid)} points)')
        
        ax2.set_xlabel('Longitude')
        ax2.set_ylabel('Latitude')
        ax2.set_title(f'{boundary.name} - UHI Mapping Grid')
        ax2.legend()
        ax2.grid(True, alpha=0.3)
        ax2.set_aspect('equal')
        
        plt.tight_layout()
        
        # Save figure
        output_file = f"./data/boundaries/{manager._sanitize_filename(city_name)}_visualization.png"
        plt.savefig(output_file, dpi=150, bbox_inches='tight')
        print(f"\nVisualization saved to: {output_file}")
        
        plt.show()
    else:
        print("\nSkipping visualization (matplotlib not installed)")
    
    print("\n" + "=" * 60)
    print("✓ Complete!")


def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(
        description='Visualize city boundaries for UHI mapping'
    )
    parser.add_argument(
        'city',
        type=str,
        help='City name (e.g., "Chennai", "New York")'
    )
    parser.add_argument(
        '--lat',
        type=float,
        default=None,
        help='Latitude hint for city location'
    )
    parser.add_argument(
        '--lng',
        type=float,
        default=None,
        help='Longitude hint for city location'
    )
    
    args = parser.parse_args()
    
    visualize_boundary(args.city, args.lat, args.lng)


if __name__ == '__main__':
    main()
