from pydantic import BaseModel, EmailStr
from typing import List, Optional, Dict
from datetime import datetime


# ==========================================
# USER SCHEMAS
# ==========================================
class ZoneSubCreate(BaseModel):
    name: str
    culture: str
    surface: float

class UserCreate(BaseModel):
    firstName: str
    lastName: str
    email: EmailStr
    password: str
    phone: Optional[str] = None
    farmName: Optional[str] = None
    location: Optional[str] = None
    gpsLat: Optional[float] = None
    gpsLng: Optional[float] = None
    locationSource: Optional[str] = None
    soilType: Optional[str] = None
    cropTypes: Optional[List[str]] = []
    totalSurface: Optional[float] = None
    numZones: Optional[int] = 1
    zones: Optional[List[ZoneSubCreate]] = []
    thresholds: Optional[Dict] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class ReauthRequest(BaseModel):
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class UserResponse(BaseModel):
    id: int
    email: str
    first_name: str
    last_name: str
    role: str

    class Config:
        from_attributes = True


# ==========================================
# FARM SCHEMAS (NEW)
# ==========================================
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
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None
    location_source: Optional[str] = None
    location_updated_at: Optional[datetime] = None
    soil_type: Optional[str]
    total_surface: Optional[float]
    created_at: datetime

    class Config:
        from_attributes = True


# ==========================================
# NODE SCHEMAS (NEW)
# ==========================================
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


class NodeHealthItem(BaseModel):
    node_db_id: Optional[int] = None
    node_id: str
    zone_id: int
    farm_id: Optional[int] = None
    name: Optional[str] = None
    status: str
    last_seen: Optional[datetime] = None
    is_online: bool


class NodeHealthSummaryResponse(BaseModel):
    total_farms: int = 0
    total_zones: int = 0
    total_nodes: int
    online_nodes: int
    offline_nodes: int
    active_nodes: int
    error_nodes: int
    technical_issues: int = 0
    items: List[NodeHealthItem]


# ==========================================
# ZONE SCHEMAS
# ==========================================
class ZoneCreate(BaseModel):
    farm_id: int
    name: str
    culture_type: Optional[str] = None
    culture_justification: Optional[str] = None
    surface: Optional[float] = None
    soil_type_override: Optional[str] = None
    reason: Optional[str] = None
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None


class ZoneResponse(BaseModel):
    id: int
    farm_id: int
    name: str
    culture_type: Optional[str]
    culture_justification: Optional[str]
    surface: Optional[float]
    soil_type_override: Optional[str]
    is_active: bool
    deleted_at: Optional[datetime]
    gps_lat: Optional[float]
    gps_lng: Optional[float]


    class Config:
        from_attributes = True


class ZoneDetailedResponse(ZoneResponse):
    """Full zone with nodes and latest measurement"""
    nodes: List[NodeResponse] = []


# ==========================================
# MEASUREMENT SCHEMAS
# ==========================================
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


# ==========================================
# ALERT SCHEMAS
# ==========================================
class AlertResponse(BaseModel):
    """Alert generated by AI rule engine"""
    id: int
    zone_id: int
    node_id: Optional[str]
    parameter: str  # e.g., "temperature", "soilHumidity"
    issue: str  # e.g., "Too high", "Too low"
    action: str  # Recommended action in French
    criticality: str  # "low", "medium", "high"
    created_at: datetime
    resolved_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AlertSummary(BaseModel):
    """Summary of alerts for a zone"""
    zone_id: int
    total_alerts: int
    high_criticality: int
    medium_criticality: int
    low_criticality: int
    unresolved_alerts: int
    latest_alert: Optional[AlertResponse] = None


# ==========================================
# RECOMMENDATION SCHEMAS
# ==========================================
class RecommendationResponse(BaseModel):
    """AI recommendation based on analysis"""
    parameter: str
    issue: str
    action: str
    criticality: str
    health_score: float  # 0-100


class ZoneAnalysisResponse(BaseModel):
    """Complete zone analysis including measurements, alerts, and recommendations"""
    zone_id: int
    health_score: float  # 0-100
    status: str  # "NORMAL", "WARNING", "CRITICAL"
    latest_measurement: Optional[MeasurementResponse] = None
    active_alerts: List[AlertResponse] = []
    recommendations: List[RecommendationResponse] = []
    ml_anomaly_detected: bool = False
    last_analysis_time: datetime


class UserSettingsUpsert(BaseModel):
    alerts_enabled: bool = True
    email_notif: bool = True
    sms_notif: bool = False
    use_demo_data: bool = False
    email_alert: Optional[str] = None
    phone_sms: Optional[str] = None
    greenhouse_name: Optional[str] = None
    greenhouse_area: Optional[str] = None
    crop_type: Optional[str] = None
    thresholds: Optional[List[Dict]] = []


class UserSettingsResponse(UserSettingsUpsert):
    user_id: int
    updated_at: Optional[datetime] = None


class ZoneValidateChangeRequest(BaseModel):
    action: str
    zone_id: Optional[int] = None
    payload: Optional[Dict] = None


class MonthlyWaterEntryUpsert(BaseModel):
    start: Optional[float] = None
    end: Optional[float] = None
    added: Optional[float] = None


class MonthlyWaterEntryResponse(BaseModel):
    month: str
    farm_id: Optional[int] = None
    zone_id: Optional[int] = None
    start: Optional[float] = None
    end: Optional[float] = None
    added: Optional[float] = None
    exists: bool = False
    updated_at: Optional[datetime] = None


class ServiceRequestCreate(BaseModel):
    type: str
    title: str
    description: Optional[str] = None
    priority: str = "medium"
    farm_id: Optional[int] = None
    zone_id: Optional[int] = None
    node_id: Optional[int] = None
    payload_json: Optional[Dict] = None


class ServiceRequestStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = None


class ServiceRequestResponse(BaseModel):
    id: int
    type: str
    status: str
    farmer_id: int
    farm_id: Optional[int] = None
    zone_id: Optional[int] = None
    node_id: Optional[int] = None
    title: str
    description: Optional[str] = None
    priority: str
    payload_json: Optional[Dict] = None
    admin_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AuditLogResponse(BaseModel):
    id: int
    timestamp: datetime
    actor_id: Optional[int] = None
    actor_role: str
    action: str
    entity_type: str
    entity_id: Optional[int] = None
    before_json: Optional[Dict] = None
    after_json: Optional[Dict] = None
    note: Optional[str] = None

    class Config:
        from_attributes = True

