"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/weather_service.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

"""
Weather Service for AgroMind
Fetches current weather data from Open-Meteo API
Includes caching (TTL 30 minutes) and error handling
"""

import logging
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from app.config import settings

try:
    import httpx
except ImportError:  # pragma: no cover - fallback for missing optional dependency
    httpx = None

logger = logging.getLogger(__name__)

# Constants
OPEN_METEO_BASE_URL = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL_MINUTES = 30
CACHE_TTL_SECONDS = CACHE_TTL_MINUTES * 60

# Weather alert thresholds
HEAT_ALERT_THRESHOLD = 35.0  # Â°C - Canicule
FROST_ALERT_THRESHOLD = 0.0  # Â°C - Gel
WIND_ALERT_THRESHOLD = 40.0  # km/h - TempÃªte


# JURY-FUNC: Orchestre la logique metier pour: weather cache.
class WeatherCache:
    """Simple cache with TTL for weather data"""
    
    # JURY-FUNC: Orchestre la logique metier pour: init.
    def __init__(self, ttl_seconds: int = CACHE_TTL_SECONDS):
        self.cache: Dict[str, tuple] = {}
        self.ttl = ttl_seconds
    
    # JURY-FUNC: Recupere les donnees pour: get.
    def get(self, key: str) -> Optional[Any]:
        """Retrieve cached value if not expired"""
        if key not in self.cache:
            return None
        
        data, timestamp = self.cache[key]
        if datetime.now() - timestamp > timedelta(seconds=self.ttl):
            del self.cache[key]
            logger.debug(f"Cache expired for key: {key}")
            return None
        
        logger.debug(f"Cache hit for key: {key}")
        return data
    
    # JURY-FUNC: Met a jour les donnees pour: set.
    def set(self, key: str, value: Any) -> None:
        """Store value with current timestamp"""
        self.cache[key] = (value, datetime.now())
        logger.debug(f"Cache set for key: {key}")
    
    # JURY-FUNC: Supprime ou nettoie les donnees pour: clear.
    def clear(self) -> None:
        """Clear all cached data"""
        self.cache.clear()
        logger.debug("Cache cleared")


# Global cache instance
weather_cache = WeatherCache(ttl_seconds=CACHE_TTL_SECONDS)


# JURY-FUNC: Orchestre la logique metier pour: detect weather alert.
def _detect_weather_alert(
    temperature: float,
    wind_speed: float,
    precipitation: float
) -> Optional[str]:
    """Detect weather alerts based on thresholds"""
    
    if temperature >= HEAT_ALERT_THRESHOLD:
        return "canicule"
    
    if temperature <= FROST_ALERT_THRESHOLD:
        return "gel"
    
    if wind_speed >= WIND_ALERT_THRESHOLD:
        return "tempete"
    
    return None


# JURY-FUNC: Transforme/formate les donnees pour: parse open meteo response.
def _parse_open_meteo_response(data: Dict[str, Any]) -> dict:
    """
    Parse Open-Meteo API response and extract required fields
    
    Args:
        data: Raw response from Open-Meteo API
    
    Returns:
        Parsed weather context dictionary
    """
    
    try:
        # Extract current conditions
        current = data.get("current", {})
        temperature = float(current.get("temperature_2m", 0))
        humidity = float(current.get("relative_humidity_2m", 0))
        precipitation = float(current.get("precipitation", 0))
        wind_speed = float(current.get("wind_speed_10m", 0))
        uv_index = int(current.get("uv_index", 0))
        
        # Extract hourly precipitation probability
        hourly = data.get("hourly", {})
        precip_prob = hourly.get("precipitation_probability", [0])
        max_precip_prob = max(precip_prob) if precip_prob else 0
        
        # Determine if rain expected today (>30% probability)
        rain_expected = max_precip_prob > 30
        
        # Detect weather alerts
        weather_alert = _detect_weather_alert(temperature, wind_speed, precipitation)
        
        return {
            "temperature_ext": temperature,
            "humidity_ext": humidity,
            "precipitation_mm": precipitation,
            "uv_index": uv_index,
            "wind_speed_kmh": wind_speed,
            "rain_expected_today": rain_expected,
            "weather_alert": weather_alert
        }
    
    except (KeyError, ValueError, TypeError) as e:
        logger.error(f"Error parsing Open-Meteo response: {e}")
        return None


async def get_weather_context(lat: float, lon: float) -> Optional[dict]:
    """
    Get weather context for given coordinates
    
    Fetches current weather data from Open-Meteo API with caching.
    Returns None if API call fails (network error, invalid response).
    
    Args:
        lat: Latitude
        lon: Longitude
    
    Returns:
        Dictionary with weather data or None on error
        
    Example:
        >>> weather = await get_weather_context(48.8566, 2.3522)
        >>> print(weather["temperature_ext"])
        28.5
    """
    
    if not settings.weather_enabled:
        logger.info("Weather service disabled via WEATHER_ENABLED=false")
        return None

    if httpx is None:
        logger.warning("httpx is not installed; weather context disabled")
        return None

    # Validate coordinates
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        logger.error(f"Invalid coordinates: lat={lat}, lon={lon}")
        return None
    
    # Create cache key
    cache_key = f"weather_{lat}_{lon}"
    
    # Check cache
    cached_data = weather_cache.get(cache_key)
    if cached_data is not None:
        return cached_data
    
    try:
        # Build API URL
        params = {
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,uv_index",
            "hourly": "precipitation_probability",
            "forecast_days": 1,
            "timezone": "auto"
        }
        
        # Make API request with timeout
        async with httpx.AsyncClient(timeout=10.0) as client:
            logger.debug(f"Fetching weather for lat={lat}, lon={lon}")
            response = await client.get(OPEN_METEO_BASE_URL, params=params)
            response.raise_for_status()
        
        # Parse response
        data = response.json()
        weather_data = _parse_open_meteo_response(data)
        
        # Cache the result
        if weather_data is not None:
            weather_cache.set(cache_key, weather_data)
            logger.info(f"Weather data fetched and cached for {lat}, {lon}")
        
        return weather_data
    
    except httpx.TimeoutException:
        logger.warning(f"Weather API timeout for lat={lat}, lon={lon}")
        return None
    
    except httpx.HTTPError as e:
        logger.warning(f"Weather API HTTP error: {e}")
        return None
    
    except Exception as e:
        logger.error(f"Unexpected error fetching weather: {e}")
        return None


# JURY-FUNC: Recupere les donnees pour: get weather context sync.
def get_weather_context_sync(lat: float, lon: float) -> Optional[dict]:
    """
    Synchronous wrapper for get_weather_context
    Use this if you're not in an async context
    
    Args:
        lat: Latitude
        lon: Longitude
    
    Returns:
        Dictionary with weather data or None on error
    """
    import asyncio
    
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            # Already in async context, return None
            logger.warning("Cannot use sync wrapper in async context")
            return None
        return loop.run_until_complete(get_weather_context(lat, lon))
    except RuntimeError:
        # No event loop exists, create one
        return asyncio.run(get_weather_context(lat, lon))


# JURY-FUNC: Supprime ou nettoie les donnees pour: clear weather cache.
def clear_weather_cache() -> None:
    """Clear the weather cache - useful for testing"""
    weather_cache.clear()


# JURY-FUNC: Recupere les donnees pour: get cache stats.
def get_cache_stats() -> Dict[str, Any]:
    """Get cache statistics - useful for monitoring"""
    return {
        "cached_locations": len(weather_cache.cache),
        "ttl_minutes": CACHE_TTL_MINUTES,
        "locations": list(weather_cache.cache.keys())
    }



