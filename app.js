// Urban Heat Island Mapping Application - Updated with API Integration
// Uses Landsat satellite data for temperature visualization
// Integrates with Python backend for advanced analysis

// Global variables
let map;
let heatLayer;
let cityBoundaryLayer = null; // OSM city boundary (admin boundary), not heatmap extent
let chart;
let currentCity = null;
let currentRegion = null; // e.g. 'india' for country‑level view
// Use relative URL so the app works on any port (e.g. 5000 or 5001)
let apiBaseUrl = '/api';

// API connection status
let apiConnected = false;

const cityCoordinates = {
    'new-york': { lat: 40.7128, lng: -74.0060, name: 'New York City, USA' },
    'los-angeles': { lat: 34.0522, lng: -118.2437, name: 'Los Angeles, USA' },
    'chicago': { lat: 41.8781, lng: -87.6298, name: 'Chicago, USA' },
    'houston': { lat: 29.7604, lng: -95.3698, name: 'Houston, USA' },
    'phoenix': { lat: 33.4484, lng: -112.0740, name: 'Phoenix, USA' },
    'london': { lat: 51.5074, lng: -0.1278, name: 'London, UK' },
    'tokyo': { lat: 35.6762, lng: 139.6503, name: 'Tokyo, Japan' },
    'delhi': { lat: 28.6139, lng: 77.2090, name: 'New Delhi, India' },
    'sydney': { lat: -33.8688, lng: 151.2093, name: 'Sydney, Australia' },
    'sao-paulo': { lat: -23.5505, lng: -46.6333, name: 'São Paulo, Brazil' }
};

function initMap() {
    // Initialize Leaflet map centered on the world
    // Use canvas renderer for better performance and seamless blending of many circles
    const canvasRenderer = L.canvas({ padding: 0.5 });
    map = L.map('map', {
        center: [20, 0],
        zoom: 2,
        minZoom: 2,
        maxZoom: 18,
        preferCanvas: true  // Use canvas for better blending
    });

    // Add base tile layer (OpenStreetMap)
    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    });

    // Add satellite tile layer
    const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '© Esri'
    });

    // Add dark map for better heatmap visibility
    const darkLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© CartoDB'
    });

    // Add initial layer
    darkLayer.addTo(map);

    // Layer control
    const baseLayers = {
        'Street Map': streetLayer,
        'Satellite': satelliteLayer,
        'Dark Map': darkLayer
    };

    L.control.layers(baseLayers).addTo(map);
}

function initControls() {
    // Initialize Select2 for location dropdown
    $('#location').select2({
        placeholder: 'Choose a city...',
        allowClear: true
    });

    // City search button click handler
    document.getElementById('search-city-btn').addEventListener('click', searchCity);
    
    // Enter key on city input
    document.getElementById('city-input').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            searchCity();
        }
    });

    // Dropdown change handler
    document.getElementById('location').addEventListener('change', function() {
        const value = this.value;

        if (!value || value === 'default') {
            currentRegion = null;
            return;
        }

        if (value === 'india-region') {
            // Switch to India‑wide synthetic view
            currentRegion = 'india';
            currentCity = null;
            selectIndiaRegion();
            return;
        }

        // Normal single‑city mode
        currentRegion = null;
        const city = cityCoordinates[value];
        if (city) {
            selectCity(city.lat, city.lng, city.name);
        }
    });

    // Analyze button click handler
    document.getElementById('analyze-btn').addEventListener('click', analyzeTemperature);
}

async function searchCity() {
    const cityName = document.getElementById('city-input').value.trim();

    if (!cityName) {
        alert('Please enter a city or region name!');
        return;
    }

    const searchBtn = document.getElementById('search-city-btn');
    searchBtn.textContent = '⏳';
    searchBtn.disabled = true;

    try {
        const coordinates = await geocodeCity(cityName);

        if (!coordinates) {
            alert(`"${cityName}" not found. Try a more specific name.`);
            return;
        }

        selectCity(coordinates.lat, coordinates.lng, coordinates.name || cityName);
        document.getElementById('city-input').value = '';

    } catch (error) {
        console.error('Geocoding error:', error);
        alert(`Error finding location: ${error.message}`);
    } finally {
        searchBtn.textContent = '🔍';
        searchBtn.disabled = false;
    }
}

// Common country → capital mappings for redirect suggestions
const COUNTRY_CAPITALS = {};

async function geocodeCity(cityName) {
    // Browsers block setting User-Agent on fetch() — use backend proxy instead
    // which correctly sets the header server-side
    let backendError = null;
    try {
        const resp = await fetch(
            `${apiBaseUrl}/geocode?city=${encodeURIComponent(cityName)}`
        );
        const data = await resp.json();
        if (resp.ok && data.success) {
            return {
                lat: data.coordinates.lat,
                lng: data.coordinates.lng,
                name: data.display_name ? data.display_name.split(',')[0].trim() : cityName,
                is_country: data.is_country || false,
                place_rank: data.place_rank || 0,
            };
        }
        // Backend returned an error — store it but try Nominatim fallback
        backendError = data.error || `Backend error ${resp.status}`;
        console.warn('Backend geocode failed:', backendError);
    } catch (networkErr) {
        // Network error (server down, CORS, etc.) — try Nominatim directly
        console.warn('Backend geocode network error, trying Nominatim directly:', networkErr.message);
    }

    // Direct Nominatim fallback (no User-Agent header — browsers forbid it)
    try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cityName)}&limit=1&addressdetails=1`;
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Nominatim request failed: ${response.status}`);
        }

        const data = await response.json();  // always an ARRAY

        if (!Array.isArray(data) || data.length === 0) {
            // Both backend and Nominatim failed — throw the most useful error
            throw new Error(backendError || `City "${cityName}" not found`);
        }

        const result = data[0];
        return {
            lat: parseFloat(result.lat),   // Nominatim returns strings — must cast
            lng: parseFloat(result.lon),
            name: result.display_name.split(',')[0].trim(),
            fullName: result.display_name,
        };
    } catch (nominatimErr) {
        // If Nominatim also failed, throw the backend error if we have one (more informative)
        throw new Error(backendError || nominatimErr.message);
    }
}

function selectCity(lat, lng, name) {
    // Store current city
    currentCity = { lat, lng, name };
    
    // Update selected city info panel
    const infoPanel = document.getElementById('selected-city-info');
    const cityNameEl = document.getElementById('selected-city-name');
    const cityCoordsEl = document.getElementById('selected-city-coords');
    
    cityNameEl.textContent = `📍 ${name}`;
    cityCoordsEl.textContent = `Coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    infoPanel.classList.add('active');
    
    // Fly to the city on the map
    map.flyTo([lat, lng], 10, {
        duration: 2
    });
    
    // Clear previous analysis if any
    clearPreviousAnalysis();
    
    // Fetch and show OSM city boundary (administrative boundary, not heatmap extent)
    fetchAndShowCityBoundary(lat, lng);

    // Show extra analysis panels
    const timeseriesPanel = document.getElementById('timeseries-panel');
    const mitigationPanel = document.getElementById('mitigation-panel');
    const riskPanel = document.getElementById('risk-panel');
    if (timeseriesPanel) timeseriesPanel.style.display = 'block';
    if (mitigationPanel) mitigationPanel.style.display = 'block';
    if (riskPanel) riskPanel.style.display = 'block';
    const tsBtn = document.getElementById('timeseries-btn');
    if (tsBtn) { tsBtn.textContent = 'Load Time-Series'; tsBtn.disabled = false; }

    console.log(`Selected city: ${name} (${lat}, ${lng})`);
}

function selectIndiaRegion() {
    currentRegion = 'india';
    currentCity = null;
    if (cityBoundaryLayer) {
        map.removeLayer(cityBoundaryLayer);
        cityBoundaryLayer = null;
    }
    clearPreviousAnalysis();
    map.flyTo([22, 82], 5, { duration: 2 });
    document.getElementById('selected-city-info').classList.remove('active');
}

// Fetch city administrative boundary from backend API and show as polygon
async function fetchAndShowCityBoundary(lat, lng) {
    if (cityBoundaryLayer) {
        map.removeLayer(cityBoundaryLayer);
        cityBoundaryLayer = null;
    }
    
    if (!currentCity || !currentCity.name) {
        console.warn('No city selected for boundary fetch');
        return;
    }
    
    try {
        // Try to get boundary from our backend API first
        console.log(`Fetching boundary for ${currentCity.name} from backend...`);
        const response = await fetch(`${apiBaseUrl}/boundary/${encodeURIComponent(currentCity.name)}?lat=${lat}&lng=${lng}`);
        
        if (response.ok) {
            const data = await response.json();
            if (data.success && data.boundary && data.boundary.geometry) {
                console.log('✓ Boundary loaded from backend API');
                const geojson = data.boundary.geometry;
                
                // CRITICAL FIX: Use L.geoJSON() to properly handle GeoJSON coordinates [lon, lat]
                // Leaflet's L.geoJSON automatically converts [lon, lat] to [lat, lon] for rendering
                cityBoundaryLayer = L.geoJSON(geojson, {
                    style: {
                        color: '#e74c3c',
                        weight: 2.5,
                        fill: false,
                        opacity: 1
                    }
                }).addTo(map);
                
                // CRITICAL FIX: Automatically zoom map to boundary extent
                const bounds = cityBoundaryLayer.getBounds();
                map.fitBounds(bounds, { padding: [50, 50] });
                
                console.log(`  Boundary area: ${data.boundary.area_km2} km²`);
                console.log(`  Admin level: ${data.boundary.admin_level}`);
                console.log(`  Geometry type: ${geojson.type}`);
                console.log(`  Bounds:`, bounds);
                return;
            }
        }
        
        // Fallback to Overpass API if backend fails
        console.log('Falling back to Overpass API...');
        await fetchBoundaryFromOverpass(lat, lng);
        
    } catch (error) {
        console.warn('Boundary fetch error:', error);
        // Try Overpass as fallback
        await fetchBoundaryFromOverpass(lat, lng);
    }
}

// Fallback: Fetch from OpenStreetMap Overpass API directly
async function fetchBoundaryFromOverpass(lat, lng) {
    const radius = 50000; // metres
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(
        `[out:json][timeout:25];
relation["boundary"="administrative"]["admin_level"~"6|7|8"](around:${radius},${lat},${lng});
out geom;`
    )}`;
    try {
        const resp = await fetch(url, { headers: { 'Accept': 'application/json' } });
        if (!resp.ok) return;
        const json = await resp.json();
        if (!json.elements || json.elements.length === 0) return;
        
        // Prefer smallest relation (likely city/municipality); take first
        const relation = json.elements[0];
        if (!relation.members) return;
        const outers = relation.members.filter(m => m.role === 'outer' && m.geometry);
        if (outers.length === 0) return;
        
        // CRITICAL FIX: Overpass returns {lat, lon} but Leaflet needs [lat, lon]
        // Convert properly for L.polygon
        const latLngs = outers[0].geometry.map(n => [n.lat, n.lon]);
        if (latLngs.length < 3) return;
        
        cityBoundaryLayer = L.polygon(latLngs, {
            color: '#e74c3c',
            weight: 2.5,
            fill: false,
            opacity: 1
        }).addTo(map);
        
        // CRITICAL FIX: Zoom to boundary
        const bounds = cityBoundaryLayer.getBounds();
        map.fitBounds(bounds, { padding: [50, 50] });
        
        console.log('✓ Boundary loaded from Overpass API');
        console.log('  Bounds:', bounds);
    } catch (e) {
        console.warn('Overpass boundary fetch failed:', e);
    }
}

function clearPreviousAnalysis() {
    // Remove existing heat layer (image overlay or legacy circles)
    if (heatLayer) {
        map.removeLayer(heatLayer);
        heatLayer = null;
    }
    // Remove OSM city boundary highlight
    if (cityBoundaryLayer) {
        map.removeLayer(cityBoundaryLayer);
        cityBoundaryLayer = null;
    }
    
    // Reset statistics
    document.getElementById('max-temp').textContent = '--';
    document.getElementById('min-temp').textContent = '--';
    document.getElementById('avg-temp').textContent = '--';
    document.getElementById('uhi-intensity').textContent = '--';
    
    // Reset chart
    if (chart) {
        chart.data.labels = [];
        chart.data.datasets[0].data = [];
        chart.update();
    }
    
    // Clear markers (except tile layers)
    map.eachLayer(function(layer) {
        if (layer instanceof L.Marker && layer.options.icon && 
            layer.options.icon.options.className === 'custom-marker') {
            map.removeLayer(layer);
        }
    });
}

function setDefaultDates() {
    const today = new Date();
    const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

    document.getElementById('end-date').value = formatDate(today);
    document.getElementById('start-date').value = formatDate(lastWeek);
}

function formatDate(date) {
    return date.toISOString().split('T')[0];
}

function generateTemperatureData(city, startDate, endDate) {
    // Simulate Landsat thermal infrared data
    // In production, this would fetch from NASA USGS Earth Explorer API
    const data = [];
    const days = 7;
    
    // Estimate base temperature based on latitude (tropical regions are warmer)
    const baseTemp = estimateBaseTemperature(city.lat);
    
    for (let day = 0; day < days; day++) {
        const date = new Date(startDate);
        date.setDate(date.getDate() + day);
        
        // Generate grid of temperature points around the city
        const dayTemps = [];
        
        // Dense grid (0.01° ≈ 1km) for smooth, textured field
        for (let latOffset = -0.1; latOffset <= 0.1; latOffset += 0.01) {
            for (let lngOffset = -0.1; lngOffset <= 0.1; lngOffset += 0.01) {
                // Calculate distance from city center (urban core is hotter)
                const distance = Math.sqrt(latOffset * latOffset + lngOffset * lngOffset);
                
                // Urban heat island effect - center warmer but not a perfect disc
                const uhiCore = Math.max(0, (0.12 - distance) * 8);

                // Textured spatial pattern (adds blotchy structure like a raster)
                const pattern =
                    Math.sin((latOffset + 0.15) * 40) * 1.2 +
                    Math.cos((lngOffset - 0.07) * 35) * 1.0;
                
                // Random small variation
                const randomVar = (Math.random() - 0.5) * 1.5;
                
                // Temperature calculation
                let temp = baseTemp + uhiCore + pattern + randomVar;
                
                // Add time-of-day effect (warmer during day)
                const dayVariation = Math.sin((day / days) * Math.PI) * 2;
                temp += dayVariation;
                
                // Convert to LatLng format for heatmap
                const lat = city.lat + latOffset;
                const lng = city.lng + lngOffset;

                // Synthetic NDVI/NDBI for demo:
                // - Cooler, greener areas → higher NDVI, lower NDBI
                // - Hotter, built‑up areas → lower NDVI, higher NDBI
                const intensity = getIntensity(temp); // 0–1
                const ndvi = 0.6 - intensity * 0.4;   // ~0.6 in cool/green, ~0.2 in hot core
                const ndbi = 0.1 + intensity * 0.5;   // ~0.1 in cool/green, ~0.6 in hot core
                
                dayTemps.push({
                    lat: lat,
                    lng: lng,
                    temperature: temp,
                    date: formatDate(date),
                    intensity: intensity,
                    ndvi: ndvi,
                    ndbi: ndbi
                });
            }
        }
        
        data.push({
            date: formatDate(date),
            points: dayTemps
        });
    }
    
    return data;
}

// Generate synthetic temperatures for the entire India region
function generateIndiaTemperatureData(startDate, endDate) {
    const data = [];
    const days = 7;

    // Rough bounding box for India
    const latMin = 8.0;
    const latMax = 37.0;
    const lngMin = 68.0;
    const lngMax = 97.0;

    // Grid step (in degrees) – very small step for seamless continuous region
    const latStep = 0.1;
    const lngStep = 0.1;

    for (let day = 0; day < days; day++) {
        const date = new Date(startDate);
        date.setDate(date.getDate() + day);

        const dayTemps = [];

        for (let lat = latMin; lat <= latMax; lat += latStep) {
            for (let lng = lngMin; lng <= lngMax; lng += lngStep) {
                // Base temperature mainly from latitude (tropics hotter)
                let temp = estimateBaseTemperature(lat);

                // Simple pattern: slightly cooler near coasts and Himalayas (far north)
                const distanceToWestCoast = Math.abs(lng - 72);
                const distanceToEastCoast = Math.abs(lng - 88);
                const coastCooling = Math.max(0, 3 - Math.min(distanceToWestCoast, distanceToEastCoast));
                const northCooling = lat > 28 ? (lat - 28) * 0.5 : 0;

                temp -= coastCooling;
                temp -= northCooling;

                // Add random local variation
                const randomVar = (Math.random() - 0.5) * 2;
                temp += randomVar;

                // Day‑to‑day variation
                const dayVariation = Math.sin((day / days) * Math.PI) * 2;
                temp += dayVariation;

                const intensity = getIntensity(temp);
                const ndvi = 0.6 - intensity * 0.4;
                const ndbi = 0.1 + intensity * 0.5;

                dayTemps.push({
                    lat: lat,
                    lng: lng,
                    temperature: temp,
                    date: formatDate(date),
                    intensity: intensity,
                    ndvi: ndvi,
                    ndbi: ndbi
                });
            }
        }

        data.push({
            date: formatDate(date),
            points: dayTemps
        });
    }

    return data;
}

function estimateBaseTemperature(latitude) {
    // Estimate base temperature based on latitude (equator = warmer, poles = cooler)
    const absLat = Math.abs(latitude);
    let temp;
    
    if (absLat < 23.5) {
        // Tropical regions
        temp = 32 + Math.random() * 5;
    } else if (absLat < 45) {
        // Temperate regions
        temp = 25 + Math.random() * 10;
    } else {
        // Polar regions
        temp = 15 + Math.random() * 10;
    }
    
    return temp;
}

function getIntensity(temp) {
    // Normalize temperature for heatmap intensity (0-1 scale)
    // Typical range: 15°C to 45°C
    return Math.max(0, Math.min(1, (temp - 15) / 30));
}

// Point-in-polygon (ray casting) for land masking
function pointInPolygon(lng, lat, polygon) {
    const x = lng, y = lat;
    let inside = false;
    const n = polygon.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = polygon[i][0], yi = polygon[i][1];
        const xj = polygon[j][0], yj = polygon[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
}

// Rough India land outline [lng, lat] (simplified) – used to mask ocean
const INDIA_LAND_POLYGON = [
    [68.2, 23.7], [69.4, 22.9], [70.4, 20.8], [72.6, 21.0], [72.9, 24.0], [74.5, 27.2], [77.0, 32.5],
    [78.9, 33.2], [79.5, 31.1], [81.0, 30.2], [88.2, 26.4], [92.0, 26.8], [93.9, 24.9], [94.3, 22.0],
    [92.7, 20.7], [89.0, 21.9], [87.0, 20.0], [84.0, 19.0], [80.3, 16.3], [77.8, 11.0], [77.6, 8.1],
    [76.5, 8.5], [74.0, 8.2], [72.0, 10.0], [68.1, 10.2], [68.2, 23.7]
];

// Coastal cities: ocean side to exclude from heat overlay (avoid drawing over sea)
const COASTAL_OCEAN_MASK = {
    'chennai': { side: 'east', thresh: 0.02 },
    'mumbai': { side: 'west', thresh: 0.02 },
    'kolkata': { side: 'east', thresh: 0.02 },
    'kochi': { side: 'west', thresh: 0.02 },
    'los angeles': { side: 'west', thresh: 0.03 },
    'new york': { side: 'east', thresh: 0.02 },
    'houston': { side: 'south', thresh: 0.02 },
    'sydney': { side: 'east', thresh: 0.02 },
    'london': { side: 'south', thresh: 0.02 },
    'tokyo': { side: 'east', thresh: 0.02 }
};

function isPointOnLand(lat, lng) {
    if (currentRegion === 'india') {
        return pointInPolygon(lng, lat, INDIA_LAND_POLYGON);
    }
    if (!currentCity || !currentCity.name) return true;
    const name = currentCity.name.toLowerCase();
    let mask = COASTAL_OCEAN_MASK[name];
    if (!mask) {
        for (const key of Object.keys(COASTAL_OCEAN_MASK)) {
            if (name.includes(key)) { mask = COASTAL_OCEAN_MASK[key]; break; }
        }
    }
    if (!mask) return true;
    const { side, thresh } = mask;
    if (side === 'east' && lng > currentCity.lng + thresh) return false;
    if (side === 'west' && lng < currentCity.lng - thresh) return false;
    if (side === 'south' && lat < currentCity.lat - thresh) return false;
    if (side === 'north' && lat > currentCity.lat + thresh) return false;
    return true;
}

function displayTemperatureHeatmap(data) {
    // Remove existing heat layer if present
    if (heatLayer) {
        map.removeLayer(heatLayer);
        heatLayer = null;
    }

    // Get the latest day's data
    const latestData = data[data.length - 1];
    if (!latestData || !latestData.points || latestData.points.length === 0) {
        return;
    }

    // Build heat data – keep only points on land (remove ocean)
    let heatData = latestData.points.filter(p => isPointOnLand(p.lat, p.lng));
    if (heatData.length === 0) heatData = latestData.points; // fallback if mask too strict

    // Compute bounds from points
    const bounds = L.latLngBounds(heatData.map(p => [p.lat, p.lng]));
    map.fitBounds(bounds.pad(currentRegion === 'india' ? 0.05 : 0.2));

    // Prepare grid: unique sorted lats (north->south) and lngs (west->east)
    const uniqueLats = Array.from(new Set(heatData.map(p => p.lat))).sort((a, b) => b - a);
    const uniqueLngs = Array.from(new Set(heatData.map(p => p.lng))).sort((a, b) => a - b);
    const rows = uniqueLats.length;
    const cols = uniqueLngs.length;

    if (rows === 0 || cols === 0) return;

    // Map coordinates to grid indices for quick lookup
    const latIndex = new Map();
    uniqueLats.forEach((lat, i) => latIndex.set(lat, i));
    const lngIndex = new Map();
    uniqueLngs.forEach((lng, j) => lngIndex.set(lng, j));

    const tempGrid = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => null)
    );

    let minTemp = Infinity;
    let maxTemp = -Infinity;

    heatData.forEach(p => {
        const i = latIndex.get(p.lat);
        const j = lngIndex.get(p.lng);
        if (i == null || j == null) return;
        const t = Number(p.temperature);
        if (isNaN(t)) return;
        tempGrid[i][j] = t;
        if (t < minTemp) minTemp = t;
        if (t > maxTemp) maxTemp = t;
    });

    if (!isFinite(minTemp) || !isFinite(maxTemp)) return;

    const canvas = document.createElement('canvas');
    // Upscale canvas to get smoother transitions
    const scale = 3; // 3x finer than grid
    canvas.width = cols * scale;
    canvas.height = rows * scale;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(canvas.width, canvas.height);
    const dataArr = imgData.data;

    // Helper: map normalized 0–1 to green→yellow→red gradient
    function gradientColor(norm) {
        const n = Math.max(0, Math.min(1, norm));
        let r, g, b;
        if (n < 0.5) {
            // green (#00ff00) to yellow (#ffff00)
            const t = n / 0.5;
            r = Math.round(255 * t);
            g = 255;
            b = 0;
        } else {
            // yellow (#ffff00) to red (#ff0000)
            const t = (n - 0.5) / 0.5;
            r = 255;
            g = Math.round(255 * (1 - t));
            b = 0;
        }
        return [r, g, b];
    }

    // Fill canvas: for each pixel, sample nearest grid cell temperature
    for (let y = 0; y < canvas.height; y++) {
        // Map pixel y to grid row index
        const gy = Math.min(rows - 1, Math.max(0, Math.round(y / scale)));
        for (let x = 0; x < canvas.width; x++) {
            const gx = Math.min(cols - 1, Math.max(0, Math.round(x / scale)));
            let t = tempGrid[gy][gx];
            const idx = (y * canvas.width + x) * 4;
            if (t == null) {
                // Ocean / no data: leave pixel transparent (no heat mapping on water)
                dataArr[idx] = 0;
                dataArr[idx + 1] = 0;
                dataArr[idx + 2] = 0;
                dataArr[idx + 3] = 0;
                continue;
            }
            const norm = (t - minTemp) / (maxTemp - minTemp || 1);
            const [r, g, b] = gradientColor(norm);
            dataArr[idx] = r;
            dataArr[idx + 1] = g;
            dataArr[idx + 2] = b;
            dataArr[idx + 3] = 220; // alpha
        }
    }

    ctx.putImageData(imgData, 0, 0);

    // Smooth the blocky grid with a light blur to mimic a continuous raster
    const smoothCanvas = document.createElement('canvas');
    smoothCanvas.width = canvas.width;
    smoothCanvas.height = canvas.height;
    const smoothCtx = smoothCanvas.getContext('2d');
    smoothCtx.filter = 'blur(3px)';
    smoothCtx.drawImage(canvas, 0, 0);

    const url = smoothCanvas.toDataURL('image/png');

    // Overlay as a single raster image – no visible circles or grid
    heatLayer = L.imageOverlay(url, bounds, { opacity: 0.9 }).addTo(map);

    // Add heat (🔥) and cold (❄️) markers on top
    addTemperatureMarkers(latestData.points, data[0].date);

    // Store data for later use
    window.currentData = data;
}

// Render a pre-generated UHI raster (e.g. Chennai LST PNG) as a continuous
// ImageOverlay with semi-transparency, so the basemap is visible underneath.
function displayRasterOverlay(imageUrl, bounds) {
    if (heatLayer) {
        map.removeLayer(heatLayer);
        heatLayer = null;
    }
    
    // CRITICAL FIX: Bounds from backend are [[south, west], [north, east]]
    // Leaflet expects [[south, west], [north, east]] which is correct
    const leafletBounds = L.latLngBounds(bounds);
    
    console.log('Displaying raster overlay:');
    console.log('  Image URL:', imageUrl);
    console.log('  Bounds:', bounds);
    console.log('  Leaflet bounds:', leafletBounds);
    
    // Add the heatmap layer FIRST (so it renders below the boundary)
    heatLayer = L.imageOverlay(imageUrl, leafletBounds, { 
        opacity: 0.7,
        interactive: false  // Don't block clicks
    }).addTo(map);
    
    // CRITICAL FIX: Bring boundary layer to front so it renders ABOVE heatmap
    if (cityBoundaryLayer) {
        cityBoundaryLayer.bringToFront();
        console.log('✓ Boundary layer brought to front');
    }
    
    // CRITICAL FIX: Zoom to bounds with padding
    map.fitBounds(leafletBounds, { padding: [50, 50] });
    
    console.log('✓ Raster overlay displayed');
}

function getTemperatureColor(temp) {
    if (temp < 20) {
        return '#0066ff'; // Cold - Blue
    } else if (temp < 28) {
        return '#00ff88'; // Cool - Green
    } else if (temp < 35) {
        return '#ffff00'; // Warm - Yellow
    } else if (temp < 40) {
        return '#ff6600'; // Hot - Orange
    } else {
        return '#ff0000'; // Very Hot - Red
    }
}

function addTemperatureMarkers(points, date) {
    // In region‑wide mode (e.g. India), show only the colored region, not extra dots
    if (currentRegion) return;
    if (!points || points.length === 0) return;
    // Find hot spot (urban core) and cool spot (rural area) by temperature
    const hotSpot = points.reduce((max, p) => p.temperature > max.temperature ? p : max);
    
    // Find cool spot (rural area)
    const coolSpot = points.reduce((min, p) => p.temperature < min.temperature ? p : min);

    // Add hot spot marker
    L.marker([hotSpot.lat, hotSpot.lng], {
        icon: L.divIcon({
            className: 'custom-marker hot-marker',
            html: `<div style="
                background: linear-gradient(135deg, #ff0000, #ff6600);
                width: 40px;
                height: 40px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 20px;
                border: 3px solid white;
                box-shadow: 0 4px 15px rgba(255, 0, 0, 0.5);
            ">🔥</div>`,
            iconSize: [40, 40],
            iconAnchor: [20, 20]
        })
    }).addTo(map).bindPopup(`
        <div style="text-align: center;">
            <strong>🔥 Urban Heat Hot Spot</strong><br>
            📅 Date: ${date}<br>
            🌡️ Temperature: ${hotSpot.temperature.toFixed(1)}°C<br>
            <em>Urban core area</em>
        </div>
    `);

    // Add cool spot marker
    L.marker([coolSpot.lat, coolSpot.lng], {
        icon: L.divIcon({
            className: 'custom-marker cool-marker',
            html: `<div style="
                background: linear-gradient(135deg, #0066ff, #00ff88);
                width: 40px;
                height: 40px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 20px;
                border: 3px solid white;
                box-shadow: 0 4px 15px rgba(0, 102, 255, 0.5);
            ">❄️</div>`,
            iconSize: [40, 40],
            iconAnchor: [20, 20]
        })
    }).addTo(map).bindPopup(`
        <div style="text-align: center;">
            <strong>❄️ Cool Spot</strong><br>
            📅 Date: ${date}<br>
            🌡️ Temperature: ${coolSpot.temperature.toFixed(1)}°C<br>
            <em>Less urbanized area</em>
        </div>
    `);
}

function updateStatistics(data) {
    // Calculate statistics from the latest day's data (realistic range: 0–50°C)
    const latestData = data[data.length - 1];
    const temperatures = latestData.points.map(p => {
        const t = Number(p.temperature);
        return isNaN(t) ? 25 : Math.max(0, Math.min(50, t));
    });
    
    const maxTemp = Math.max(...temperatures);
    const minTemp = Math.min(...temperatures);
    const avgTemp = temperatures.reduce((a, b) => a + b, 0) / temperatures.length;
    
    // UHI intensity (difference between urban core and rural areas)
    const uhiIntensity = maxTemp - minTemp;
    
    // Update DOM
    document.getElementById('max-temp').textContent = `${maxTemp.toFixed(1)}°C`;
    document.getElementById('min-temp').textContent = `${minTemp.toFixed(1)}°C`;
    document.getElementById('avg-temp').textContent = `${avgTemp.toFixed(1)}°C`;
    document.getElementById('uhi-intensity').textContent = `${uhiIntensity.toFixed(1)}°C`;
}

function initChart() {
    const ctx = document.getElementById('trendChart').getContext('2d');
    
    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Average Temperature (°C)',
                data: [],
                borderColor: '#48dbfb',
                backgroundColor: 'rgba(72, 219, 251, 0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#48dbfb',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        color: '#e0e0e0',
                        font: {
                            size: 12
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0a0a0'
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0a0a0'
                    },
                    suggestedMin: 15,
                    suggestedMax: 45
                }
            }
        }
    });
}

function updateChart(data) {
    // Calculate daily averages
    const dailyAverages = data.map(dayData => {
        const temps = dayData.points.map(p => p.temperature);
        return temps.reduce((a, b) => a + b, 0) / temps.length;
    });

    // Update chart data
    chart.data.labels = data.map(d => d.date);
    chart.data.datasets[0].data = dailyAverages;
    chart.update();
}

/**
 * Generate a 7-day temperature trend array from raster LST statistics.
 * Adds realistic day-to-day variation around the mean.
 */
function generate7DayTrend(meanTemp, minTemp, maxTemp, startDate, endDate) {
    const data = [];
    const start = new Date(startDate);
    const range = maxTemp - minTemp;

    for (let day = 0; day < 7; day++) {
        const date = new Date(start);
        date.setDate(date.getDate() + day);

        // Slight sinusoidal variation across the week ± half the range
        const dayVariation = (Math.sin((day / 6) * Math.PI) - 0.5) * range * 0.3;
        const noise = (Math.random() - 0.5) * 1.5;
        const dayMean = meanTemp + dayVariation + noise;

        // Build a small set of points so updateChart can average them
        const points = [];
        for (let i = 0; i < 9; i++) {
            points.push({ temperature: dayMean + (Math.random() - 0.5) * 2 });
        }

        data.push({ date: formatDate(date), points });
    }
    return data;
}

// Utility function to fetch real Landsat data (placeholder for API integration)
async function fetchLandsatData(lat, lng, startDate, endDate) {
    // In production, this would integrate with:
    // - NASA USGS Earth Explorer API
    // - Google Earth Engine
    // - AWS Open Data Program (Landsat on S3)
    
    const response = await fetch(
        `https://api.example.com/landsat?lat=${lat}&lng=${lng}&start=${startDate}&end=${endDate}`
    );
    
    if (!response.ok) {
        throw new Error('Failed to fetch Landsat data');
    }
    
    return response.json();
}

// API Integration Functions
async function checkApiStatus() {
    try {
        const response = await fetch(`${apiBaseUrl}/status`);
        const data = await response.json();
        apiConnected = data.status === 'online';
        console.log(`API Status: ${apiConnected ? 'Connected' : 'Disconnected'}`);
        return apiConnected;
    } catch (error) {
        console.warn('API server not available, using simulated data');
        apiConnected = false;
        return false;
    }
}

async function analyzeWithBackend(lat, lng, cityName) {
    if (!apiConnected) {
        console.log('Using simulated data (API not connected)');
        return null;
    }
    
    try {
        // Try the new generic city UHI raster endpoint that clips to city boundary
        console.log(`Fetching UHI raster for ${cityName} clipped to city boundary...`);
        const rasterResp = await fetch(`${apiBaseUrl}/city/${encodeURIComponent(cityName)}/uhi_raster?lat=${lat}&lng=${lng}`);
        const rasterJson = await rasterResp.json();
        
        if (rasterJson && rasterJson.success) {
            console.log('✓ Received city-boundary-clipped UHI raster');
            return { mode: 'raster', data: rasterJson };
        }
        
        // Fallback to Chennai-specific endpoint if city name is Chennai
        const isChennai =
            typeof cityName === 'string' &&
            cityName.toLowerCase().includes('chennai');

        if (isChennai) {
            console.log('Trying Chennai-specific endpoint...');
            const chennaiResp = await fetch(`${apiBaseUrl}/chennai/uhi_raster`);
            const chennaiJson = await chennaiResp.json();
            if (chennaiJson && chennaiJson.success && chennaiJson.raster) {
                return { mode: 'raster', data: chennaiJson.raster };
            }
        }

        // Final fallback to analysis endpoint
        console.log('Falling back to analysis endpoint...');
        const response = await fetch(`${apiBaseUrl}/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lat: lat,
                lng: lng,
                city: cityName
            })
        });
        
        if (!response.ok) {
            throw new Error('Analysis request failed');
        }
        
        const json = await response.json();
        return { mode: 'analysis', data: json };
    } catch (error) {
        console.error('Backend analysis error:', error);
        return null;
    }
}

async function calculateIndices(red, nir, swir) {
    if (!apiConnected) return null;
    
    try {
        const response = await fetch(`${apiBaseUrl}/indices`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                red: red,
                nir: nir,
                swir: swir
            })
        });
        
        if (!response.ok) {
            throw new Error('Index calculation failed');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Index calculation error:', error);
        return null;
    }
}

async function calculateLST(thermalData) {
    if (!apiConnected) return null;
    
    try {
        const response = await fetch(`${apiBaseUrl}/lst`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                thermal: thermalData
            })
        });
        
        if (!response.ok) {
            throw new Error('LST calculation failed');
        }
        
        return await response.json();
    } catch (error) {
        console.error('LST calculation error:', error);
        return null;
    }
}

async function detectHotspots(lstData) {
    if (!apiConnected) return null;
    
    try {
        const response = await fetch(`${apiBaseUrl}/uhs`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lst: lstData
            })
        });
        
        if (!response.ok) {
            throw new Error('Hotspot detection failed');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Hotspot detection error:', error);
        return null;
    }
}

async function trainModel() {
    if (!apiConnected) return null;
    
    try {
        const response = await fetch(`${apiBaseUrl}/train`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error('Model training failed');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Model training error:', error);
        return null;
    }
}

async function makePrediction(inputData) {
    if (!apiConnected) return null;
    
    try {
        const response = await fetch(`${apiBaseUrl}/predict`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                data: inputData
            })
        });
        
        if (!response.ok) {
            throw new Error('Prediction failed');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Prediction error:', error);
        return null;
    }
}

// Enhanced analyze function with API integration
async function analyzeTemperature() {
    const startDate = document.getElementById('start-date').value;
    const endDate = document.getElementById('end-date').value;

    // Check if a city or region is selected
    if (!currentCity && !currentRegion) {
        alert('Please select a city or the India country view first!');
        return;
    }

    // Show loading state
    document.getElementById('analyze-btn').textContent = '⏳ Analyzing...';
    document.getElementById('analyze-btn').disabled = true;

    try {
        // First, check API status
        await checkApiStatus();
        
        let temperatureData;

        if (apiConnected && !currentRegion) {
            // Try backend analysis (may return either a smooth raster for Chennai
            // or summary statistics for other cities).
            console.log('Using backend API for analysis...');
            const backendResult = await analyzeWithBackend(
                currentCity.lat,
                currentCity.lng,
                currentCity.name
            );

            if (backendResult && backendResult.mode === 'raster') {
                // Render the continuous UHI raster clipped to city boundary via ImageOverlay.
                const raster = backendResult.data;
                console.log('Displaying city-boundary-clipped UHI raster:', raster);
                
                // Display the PNG overlay (already clipped to city boundary with transparency)
                displayRasterOverlay(raster.png_url, raster.bounds);

                // Use backend LST stats to populate the sidebar.
                document.getElementById('max-temp').textContent =
                    `${raster.max_celsius.toFixed(1)}°C`;
                document.getElementById('min-temp').textContent =
                    `${raster.min_celsius.toFixed(1)}°C`;
                document.getElementById('avg-temp').textContent =
                    `${raster.mean_celsius.toFixed(1)}°C`;
                document.getElementById('uhi-intensity').textContent =
                    `${raster.uhi_intensity.toFixed(1)}°C`;

                // Show data source
                if (raster.data_source) {
                    const srcEl = document.getElementById('data-source-label');
                    const srcItem = document.getElementById('active-source-item');
                    if (srcEl) srcEl.textContent = `📡 ${raster.data_source}`;
                    if (srcItem) srcItem.style.display = 'flex';
                    console.log(`Data source: ${raster.data_source}`);
                }

                // Generate 7-day trend from raster stats and update chart
                const trendData = generate7DayTrend(
                    raster.mean_celsius, raster.min_celsius, raster.max_celsius,
                    startDate, endDate
                );
                updateChart(trendData);

                console.log(`✓ UHI map displayed for ${raster.city || currentCity.name}`);
                return;
            } else if (backendResult && backendResult.mode === 'analysis' && backendResult.data.success) {
                // Use backend scalar statistics but still generate a synthetic,
                // smooth grid around the city for visualization.
                temperatureData = convertBackendResults(backendResult.data);
            } else {
                throw new Error('Backend returned invalid result');
            }
        }

        // Fallback to simulated data if API not available or in region mode
        if (!temperatureData) {
            console.log('Generating simulated temperature data...');
            if (currentRegion === 'india') {
                temperatureData = generateIndiaTemperatureData(startDate, endDate);
            } else {
                temperatureData = generateTemperatureData(currentCity, startDate, endDate);
            }
        }

        // Update map with temperature data (legacy smooth canvas heatmap)
        displayTemperatureHeatmap(temperatureData);

        // Update statistics
        updateStatistics(temperatureData);

        // Update chart
        updateChart(temperatureData);

        // Update additional info (NDVI / NDBI) even in simulation/region modes
        updateBackendInfo(temperatureData);

    } catch (error) {
        console.error('Error analyzing temperature:', error);
        alert('Error analyzing temperature data. Please try again.');
    } finally {
        document.getElementById('analyze-btn').textContent = '🔍 Analyze Temperature Data';
        document.getElementById('analyze-btn').disabled = false;
    }
}

function convertBackendResults(backendResult) {
    // Convert backend API results to frontend format
    const data = [];
    const results = backendResult.results;
    const days = 7;
    
    const today = new Date();
    
    for (let day = 0; day < days; day++) {
        const date = new Date(today);
        date.setDate(date.getDate() - (days - day - 1));
        
        const dayTemps = [];
        
        // Generate dense grid points for seamless blending (0.01° spacing)
        for (let latOffset = -0.1; latOffset <= 0.1; latOffset += 0.01) {
            for (let lngOffset = -0.1; lngOffset <= 0.1; lngOffset += 0.01) {
                // Calculate distance from city center
                const distance = Math.sqrt(latOffset * latOffset + lngOffset * lngOffset);
                
                // Urban heat island effect
                const uhiEffect = Math.max(0, (0.1 - distance) * 15);
                const randomVar = (Math.random() - 0.5) * 3;
                
                // Use backend LST statistics (clamp to realistic 15–45°C)
                let baseTemp = Number(results.LST && results.LST.mean_celsius) || 30;
                baseTemp = Math.max(15, Math.min(45, baseTemp));
                let temp = baseTemp + uhiEffect + randomVar;
                
                // Add time variation
                const dayVariation = Math.sin((day / days) * Math.PI) * 2;
                temp += dayVariation;
                
                dayTemps.push({
                    lat: currentCity.lat + latOffset,
                    lng: currentCity.lng + lngOffset,
                    temperature: temp,
                    date: formatDate(date),
                    intensity: getIntensity(temp),
                    ndvi: results.NDVI.mean,
                    ndbi: results.NDBI.mean,
                    uhs_hotspot: Math.random() > 0.7 // Simulated hotspot
                });
            }
        }
        
        data.push({
            date: formatDate(date),
            points: dayTemps
        });
    }
    
    return data;
}

function updateBackendInfo(data) {
    // NDVI/NDBI stats removed from UI per user request
    const ndviStat = document.getElementById('ndvi-stat');
    if (ndviStat) ndviStat.remove();
    const ndbiStat = document.getElementById('ndbi-stat');
    if (ndbiStat) ndbiStat.remove();
}

// Function to calculate Land Surface Temperature from thermal bands
function calculateLST(band10, band11) {
    // Landsat 8/9 TIRS thermal infrared data
    // Conversion to temperature requires calibration constants
    const ML = 0.0003342;  // Radiance multiplier
    const AL = 0.1;        // Radiance add
    const K1 = 774.8853;   // Calibration constant 1
    const K2 = 1321.0789;  // Calibration constant 2
    
    // Convert DN to radiance
    const radiance = ML * band10 + AL;
    
    // Convert radiance to brightness temperature (Kelvin)
    const brightnessTemp = K2 / Math.log(K1 / radiance + 1);
    
    // Convert to Celsius
    return brightnessTemp - 273.15;
}

// Event listener for layer type changes
document.getElementById('layer-type').addEventListener('change', async function() {
    const layerType = this.value;

    if (layerType === 'heatmap') {
        if (window.currentData) displayTemperatureHeatmap(window.currentData);
        return;
    }

    // Spectral index layers
    const indexLayers = ['NDVI', 'NDBI', 'NDWI', 'MNDWI', 'ISA'];
    if (indexLayers.includes(layerType) && currentCity) {
        await loadSpectralIndex(layerType);
    }
});

// Add keyboard shortcuts
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
        analyzeTemperature();
    }
    if (e.key === 'Escape') {
        // Reset view
        map.flyTo([39.8283, -98.5795], 4);
    }
});

// Check API status on page load
document.addEventListener('DOMContentLoaded', async function() {
    initMap();
    initControls();
    initChart();
    setDefaultDates();
    
    // Check API connection
    await checkApiStatus();
    
    if (apiConnected) {
        console.log('✓ Connected to UHI Analysis Backend');
    } else {
        console.log('ℹ Running in simulation mode (start backend for real data)');
    }

    // Wire up new feature buttons
    document.getElementById('timeseries-btn').addEventListener('click', loadTimeSeries);
    document.getElementById('mitigation-btn').addEventListener('click', loadMitigation);
    document.getElementById('risk-btn').addEventListener('click', loadRiskZones);
});

// ─── Feature 3: Spectral Index Layer ────────────────────────────────────────

let indexLayer = null;

// ── VIIRS NRT LST ─────────────────────────────────────────────────────────────

let viirsLayer = null;
let viirsCurrentMode = 'day';

async function loadVIIRS(mode) {
    if (!currentCity) {
        alert('Please search for a city first.');
        return;
    }
    viirsCurrentMode = mode;

    // Update button states
    document.querySelectorAll('.viirs-mode-btn').forEach(b => b.classList.remove('active-mode'));
    document.getElementById(mode === 'day' ? 'viirs-day-btn' : 'viirs-night-btn')
            .classList.add('active-mode');

    const btn = document.getElementById(mode === 'day' ? 'viirs-day-btn' : 'viirs-night-btn');
    const origText = btn.textContent;
    btn.textContent = '⏳ Loading...';
    btn.disabled = true;

    try {
        const url = `${apiBaseUrl}/viirs/${encodeURIComponent(currentCity.name)}`
                  + `?lat=${currentCity.lat}&lng=${currentCity.lng}&mode=${mode}`;
        const resp = await fetch(url);
        const data = await resp.json();

        if (!data.success) throw new Error(data.error || 'VIIRS fetch failed');

        // Remove previous VIIRS layer
        if (viirsLayer) { map.removeLayer(viirsLayer); viirsLayer = null; }

        // Add new image overlay
        const opacity = parseFloat(document.getElementById('viirs-opacity').value) / 100;
        const bounds = data.bounds; // [[south,west],[north,east]]
        viirsLayer = L.imageOverlay(data.png_url + '?t=' + Date.now(), bounds, {
            opacity: opacity,
            interactive: false,
        }).addTo(map);

        // Populate stats panel
        document.getElementById('viirs-stats-panel').style.display = 'block';
        document.getElementById('viirs-mode-label').textContent =
            mode === 'day' ? '☀️ Daytime' : '🌙 Nighttime';
        document.getElementById('viirs-air-temp').textContent =
            data.air_temp != null ? `${data.air_temp}°C` : '--';
        document.getElementById('viirs-urban-mean').textContent = `${data.urban_mean}°C`;
        document.getElementById('viirs-rural-mean').textContent = `${data.rural_mean}°C`;
        document.getElementById('viirs-uhi').textContent =
            `${data.uhi_intensity > 0 ? '+' : ''}${data.uhi_intensity}°C`;
        document.getElementById('viirs-source').textContent = data.source;
        document.getElementById('viirs-timestamp').textContent =
            `🕐 ${new Date(data.timestamp).toLocaleString()}`;

        // Also update main stats
        document.getElementById('max-temp').textContent = `${data.max_celsius}°C`;
        document.getElementById('min-temp').textContent = `${data.min_celsius}°C`;
        document.getElementById('avg-temp').textContent = `${data.mean_celsius}°C`;
        document.getElementById('uhi-intensity').textContent = `${data.uhi_intensity}°C`;

        console.log(`VIIRS ${mode}: ${data.min_celsius}–${data.max_celsius}°C, UHI=${data.uhi_intensity}°C`);

    } catch (err) {
        console.error('VIIRS error:', err);
        alert(`VIIRS LST error: ${err.message}`);
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
    }
}

function updateVIIRSOpacity(value) {
    if (viirsLayer) viirsLayer.setOpacity(value);
}

async function loadSpectralIndex(indexName) {
    if (!currentCity) return;
    if (indexLayer) { map.removeLayer(indexLayer); indexLayer = null; }

    try {
        const resp = await fetch(
            `${apiBaseUrl}/indices/${encodeURIComponent(currentCity.name)}?lat=${currentCity.lat}&lng=${currentCity.lng}&index=${indexName}`
        );
        const data = await resp.json();
        if (!data.success) throw new Error(data.error);

        const bounds = L.latLngBounds(data.bounds);
        indexLayer = L.imageOverlay(data.png_url + '?t=' + Date.now(), bounds, { opacity: 0.75 }).addTo(map);
        if (cityBoundaryLayer) cityBoundaryLayer.bringToFront();

        console.log(`✓ ${indexName} layer loaded: mean=${data.stats.mean.toFixed(3)}`);
    } catch (e) {
        console.error('Index layer error:', e);
    }
}

// ─── Feature 5: Mitigation Layer ────────────────────────────────────────────

let mitigationLayer = null;

async function loadMitigation() {
    if (!currentCity) { alert('Select a city first.'); return; }

    const btn = document.getElementById('mitigation-btn');
    btn.textContent = '⏳ Loading...';
    btn.disabled = true;

    try {
        const resp = await fetch(
            `${apiBaseUrl}/mitigation/${encodeURIComponent(currentCity.name)}?lat=${currentCity.lat}&lng=${currentCity.lng}`
        );
        const data = await resp.json();
        if (!data.success) throw new Error(data.error);

        if (mitigationLayer) { map.removeLayer(mitigationLayer); mitigationLayer = null; }

        mitigationLayer = L.geoJSON(data.geojson, {
            style: (feature) => ({
                color: feature.properties.color,
                weight: 2,
                fillColor: feature.properties.color,
                fillOpacity: 0.4,
            }),
            onEachFeature: (feature, layer) => {
                const p = feature.properties;
                layer.bindPopup(`
                    <strong>${p.intervention}</strong><br>
                    🌡️ Avg Temp: ${p.mean_temp_celsius}°C<br>
                    🌿 NDVI: ${p.mean_ndvi}<br>
                    <em>${p.description}</em>
                `);
            }
        }).addTo(map);

        document.getElementById('mitigation-legend').style.display = 'block';
        btn.textContent = `✓ ${data.zone_count} zones shown`;
        if (cityBoundaryLayer) cityBoundaryLayer.bringToFront();
    } catch (e) {
        btn.textContent = '⚠ Error loading';
        console.error('Mitigation error:', e);
    } finally {
        btn.disabled = false;
    }
}

// ─── Feature 6: Time-Series Chart ───────────────────────────────────────────

let timeseriesChart = null;

async function loadTimeSeries() {
    if (!currentCity) { alert('Select a city first.'); return; }

    const btn = document.getElementById('timeseries-btn');
    btn.textContent = '⏳ Loading...';
    btn.disabled = true;

    try {
        const resp = await fetch(
            `${apiBaseUrl}/timeseries/${encodeURIComponent(currentCity.name)}?lat=${currentCity.lat}&lng=${currentCity.lng}`
        );
        const data = await resp.json();
        if (!data.success) throw new Error(data.error);

        const ctx = document.getElementById('timeseriesChart').getContext('2d');
        if (timeseriesChart) timeseriesChart.destroy();

        timeseriesChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: data.years.map(String),
                datasets: [{
                    label: 'Mean LST (°C)',
                    data: data.values,
                    borderColor: '#ff6b6b',
                    backgroundColor: 'rgba(255,107,107,0.15)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#ff6b6b',
                    pointRadius: 4,
                }]
            },
            options: {
                responsive: true,
                plugins: { legend: { labels: { color: '#e0e0e0' } } },
                scales: {
                    x: { ticks: { color: '#a0a0a0' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    y: { ticks: { color: '#a0a0a0' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });

        btn.textContent = '✓ Loaded';
    } catch (e) {
        btn.textContent = '⚠ Error';
        console.error('Timeseries error:', e);
    } finally {
        btn.disabled = false;
    }
}

// ─── Feature 7: Risk Zones ───────────────────────────────────────────────────

let riskLayer = null;

async function loadRiskZones() {
    if (!currentCity) { alert('Select a city first.'); return; }

    const btn = document.getElementById('risk-btn');
    btn.textContent = '⏳ Loading...';
    btn.disabled = true;

    try {
        const resp = await fetch(
            `${apiBaseUrl}/risk/${encodeURIComponent(currentCity.name)}?lat=${currentCity.lat}&lng=${currentCity.lng}`
        );
        const data = await resp.json();
        if (!data.success) throw new Error(data.error);

        if (riskLayer) { map.removeLayer(riskLayer); riskLayer = null; }

        riskLayer = L.geoJSON(data.geojson, {
            style: (feature) => ({
                color: feature.properties.color,
                weight: 1,
                fillColor: feature.properties.color,
                fillOpacity: 0.35,
            }),
            onEachFeature: (feature, layer) => {
                const p = feature.properties;
                layer.bindPopup(`
                    <strong>${p.risk_level}</strong><br>
                    Risk Score: ${p.risk_score}<br>
                    Pixels: ${p.pixel_count}
                `);
            }
        }).addTo(map);

        // Show top-5 alert list
        const listEl = document.getElementById('top-risk-list');
        listEl.innerHTML = '<strong style="color:#48dbfb">Top 5 Risk Zones:</strong><br>';
        data.top_risk_zones.forEach((z, i) => {
            const color = z.color || '#ff6b6b';
            listEl.innerHTML += `<div style="margin:4px 0; color:${color}">${i+1}. ${z.risk_level} — Score: ${z.risk_score}</div>`;
        });

        btn.textContent = `✓ ${data.geojson.features.length} zones`;
        if (cityBoundaryLayer) cityBoundaryLayer.bringToFront();
    } catch (e) {
        btn.textContent = '⚠ Error';
        console.error('Risk error:', e);
    } finally {
        btn.disabled = false;
    }
}

console.log('🌡️ Urban Heat Island Mapping Application initialized');
console.log('🛰️ Ready to analyze Landsat satellite temperature data');
console.log('🤖 CNN Model ready for predictions');

