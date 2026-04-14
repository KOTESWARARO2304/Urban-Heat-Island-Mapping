"""
QGIS Standalone Script - UHI Layer Loader
==========================================
Run from QGIS Python Console (Plugins > Python Console > Open Editor).
Loads all UHI layers from the Flask backend without installing the plugin.

Usage:
    1. Start the Flask backend: python backend/api.py
    2. Open QGIS Python Console
    3. Open this file in the editor and click Run
"""

import json
import tempfile
import urllib.request

from qgis.core import QgsProject, QgsRasterLayer, QgsVectorLayer

API_BASE = "http://localhost:5001/api"
CITY = "Chennai"  # Change this to any city


def fetch_json(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return json.loads(r.read())


def add_raster_layer(png_url, layer_name):
    full_url = "http://localhost:5001" + png_url
    tmp = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    urllib.request.urlretrieve(full_url, tmp.name)
    layer = QgsRasterLayer(tmp.name, layer_name)
    if layer.isValid():
        QgsProject.instance().addMapLayer(layer)
        print(f"✓ Added: {layer_name}")
    else:
        print(f"✗ Failed: {layer_name}")
    return layer


def add_vector_layer(geojson_data, layer_name):
    tmp = tempfile.NamedTemporaryFile(suffix=".geojson", delete=False, mode='w')
    json.dump(geojson_data, tmp)
    tmp.close()
    layer = QgsVectorLayer(tmp.name, layer_name, "ogr")
    if layer.isValid():
        QgsProject.instance().addMapLayer(layer)
        print(f"✓ Added: {layer_name}")
    else:
        print(f"✗ Failed: {layer_name}")
    return layer


def load_all_uhi_layers(city=CITY):
    print(f"\n=== Loading UHI layers for {city} ===\n")

    # 1. UHI Heatmap
    try:
        d = fetch_json(f"{API_BASE}/city/{city}/uhi_raster")
        if d.get("success"):
            add_raster_layer(d["png_url"], f"{city} UHI Heatmap")
            print(f"   LST: {d['min_celsius']}–{d['max_celsius']}°C, UHI: {d['uhi_intensity']}°C")
    except Exception as e:
        print(f"✗ Heatmap error: {e}")

    # 2. Mitigation Zones
    try:
        d = fetch_json(f"{API_BASE}/mitigation/{city}")
        if d.get("success"):
            add_vector_layer(d["geojson"], f"{city} Mitigation Zones")
            print(f"   {d['zone_count']} intervention zones")
    except Exception as e:
        print(f"✗ Mitigation error: {e}")

    # 3. Time-Series Delta
    try:
        d = fetch_json(f"{API_BASE}/timeseries/{city}/delta")
        if d.get("success"):
            add_raster_layer(d["delta_png"], f"{city} ΔT 2015→2024")
            stats = d.get("delta_stats", {})
            print(f"   ΔT mean: {stats.get('mean')}°C, expansion zones: {d.get('expansion_zones_pct')}%")
    except Exception as e:
        print(f"✗ Delta error: {e}")

    # 4. Risk Zones
    try:
        d = fetch_json(f"{API_BASE}/risk/{city}")
        if d.get("success"):
            add_vector_layer(d["geojson"], f"{city} Risk Zones")
            rs = d.get("risk_stats", {})
            print(f"   High risk: {rs.get('high_risk_pct')}%, Moderate: {rs.get('moderate_risk_pct')}%")
    except Exception as e:
        print(f"✗ Risk error: {e}")

    # 5. NDVI Index
    try:
        d = fetch_json(f"{API_BASE}/indices/{city}?index=NDVI")
        if d.get("success"):
            add_raster_layer(d["png_url"], f"{city} NDVI")
    except Exception as e:
        print(f"✗ NDVI error: {e}")

    print("\n=== Done ===")


# Run immediately when executed in QGIS console
load_all_uhi_layers(CITY)
