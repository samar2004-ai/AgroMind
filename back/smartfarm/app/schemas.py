from pydantic import BaseModel, EmailStr
from typing import List, Optional, Dict
from datetime import datetime


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# USER SCHEMAS
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
class UserCreate(BaseModel):
    fullName: str
    email: EmailStr
    password: str
    phone: Optional[str] = None
    farmName: Optional[str] = None
    location: Optional[str] = None
    soilType: Optional[str] = None
    cropTypes: Optional[List[str]] = []
    totalSurface: Optional[float] = None
    thresholds: Optional[Dict] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str

    class Config:
        from_attributes = True


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# FARM SCHEMAS (NEW)
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
class FarmCreate(BaseModel):
    farm_name: str
    location: Optional[str] = None
    soil_type: Optional[str] = None
    total_surface: Optional[float] = None


class FarmResponse(BaseModel):
    id: int
    user_id: int
    farm_name: str
    location: Optional[str]
    soil_type: Optional[str]
    total_surface: Optional[float]
    created_at: datetime

    class Config:
        from_attributes = True


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# NODE SCHEMAS (NEW)
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
class NodeCreate(BaseModel):
    zone_id: int
    node_id: str  # e.g., "ESP32_NODE_01"
    name: Optional[str] = None


class NodeResponse(BaseModel):
    id: int
    zone_id: int
    node_id: str
    name: Optional[str]
    status: str
    battery_level: Optional[int]

    class Config:
        from_attributes = True


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# ZONE SCHEMAS
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
class ZoneCreate(BaseModel):
    farm_id: int  # ← Changed from user_id!
    name: str
    culture_type: Optional[str] = None
    surface: Optional[float] = None
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None


class ZoneResponse(BaseModel):
    id: int
    farm_id: int
    name: str
    culture_type: Optional[str]
    surface: Optional[float]
    gps_lat: Optional[float]
    gps_lng: Optional[float]

    class Config:
        from_attributes = True


class ZoneDetailedResponse(ZoneResponse):
    """Full zone with nodes and latest measurement"""
    nodes: List[NodeResponse] = []


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# MEASUREMENT SCHEMAS
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
class MeasurementResponse(BaseModel):
    """
    Response schema that matches frontend formatData() expectations.
    Maps database columns to frontend-friendly names.
    """
    # Renamed fields to match frontend
    temperature: Optional[float] = None  # was temp_air
    humidity: Optional[float] = None  # was hum_air (air humidity)
    soilHumidity: Optional[float] = None  # was hum_sol
    soilTemperature: Optional[float] = None  # was temp_sol
    soilEC: Optional[float] = None  # was ec_sol (electrical conductivity)
    light: Optional[float] = None  # was light_lux
    airQualityPPM: Optional[float] = None  # was air_quality_ppm
    timestamp: datetime
    node_id: Optional[str] = None
    zone_id: Optional[int] = None

    class Config:
        from_attributes = True


class MeasurementCreate(BaseModel):
    """Schema for ESP32 to send measurements"""
    temperature: float
    humidity: float
    soilHumidity: Optional[float] = None
    soilTemperature: Optional[float] = None
    soilEC: Optional[float] = None
    light: Optional[float] = None
    airQuality: Optional[int] = None
    airQualityPPM: Optional[float] = None
    node_id: str
    zone_id: int
    uptime: Optional[int] = None