from pydantic import BaseModel, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime


# ==========================================
# USER SCHEMAS
# ==========================================
#  Orchestre la logique metier pour: zone sub create.
class ZoneSubCreate(BaseModel):
    name: str
    culture: str
    surface: float

#  Orchestre la logique metier pour: user create.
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
    locationConfirmed: Optional[bool] = False
    soilType: Optional[str] = None
    cropTypes: Optional[List[str]] = []
    totalSurface: Optional[float] = None
    numZones: Optional[int] = 1
    zones: Optional[List[ZoneSubCreate]] = []
    thresholds: Optional[Dict] = None
    farmerNote: Optional[str] = None
    emailVerificationCode: Optional[str] = None


#  Orchestre la logique metier pour: user login.
class UserLogin(BaseModel):
    email: EmailStr
    password: str


# Orchestre la logique metier pour: reauth request.
class ReauthRequest(BaseModel):
    password: str


#  Orchestre la logique metier pour: change password request.
class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


#  Orchestre la logique metier pour: forgot password request.
class ForgotPasswordRequest(BaseModel):
    email: EmailStr


# : Orchestre la logique metier pour: reset password request.
class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str


#  Orchestre la logique metier pour: signup email code request.
class SignupEmailCodeRequest(BaseModel):
    email: EmailStr


#  Orchestre la logique metier pour: signup email verify request.
class VerifySignupEmailCodeRequest(BaseModel):
    email: EmailStr
    code: str


#  Orchestre la logique metier pour: user response.
class UserResponse(BaseModel):
    id: int
    email: str
    first_name: str
    last_name: str
    role: str

    #  Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


#  Orchestre la logique metier pour: registration request response.
class RegistrationRequestResponse(BaseModel):
    id: int
    status: str
    first_name: str
    last_name: str
    email: str
    phone: Optional[str] = None
    farm_name: Optional[str] = None
    location: Optional[str] = None
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None
    location_source: Optional[str] = None
    soil_type: Optional[str] = None
    total_surface: Optional[float] = None
    crop_types_json: Optional[List[str]] = None
    zones_json: Optional[List[Dict[str, Any]]] = None
    farmer_note: Optional[str] = None
    admin_note: Optional[str] = None
    reviewed_by_id: Optional[int] = None
    created_user_id: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    approved_at: Optional[datetime] = None
    installation_completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    #  Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# Orchestre la logique metier pour: registration review payload.
class RegistrationReviewPayload(BaseModel):
    action: str
    note: Optional[str] = None
    admin_password: Optional[str] = None
    planned_installation_at: Optional[datetime] = None


#  Orchestre la logique metier pour: registration activation payload.
class RegistrationActivationPayload(BaseModel):
    note: Optional[str] = None
    admin_password: Optional[str] = None


#  Orchestre la logique metier pour: admin system settings response.
class AdminSystemSettingsResponse(BaseModel):
    registration_mode: str = "open"
    cultures: List[str] = []
    updated_at: Optional[datetime] = None


#  Orchestre la logique metier pour: admin system settings update payload.
class AdminSystemSettingsUpdatePayload(BaseModel):
    registration_mode: Optional[str] = None
    cultures: Optional[List[str]] = None
    admin_password: Optional[str] = None


# ==========================================
# FARM SCHEMAS (NEW)
# ==========================================
#  Orchestre la logique metier pour: farm create.
class FarmCreate(BaseModel):
    farm_name: str
    location: Optional[str] = None
    soil_type: Optional[str] = None
    total_surface: Optional[float] = None


#  Orchestre la logique metier pour: farm response.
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

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# ==========================================
# NODE SCHEMAS (NEW)
# ==========================================
# JURY-FUNC: Orchestre la logique metier pour: node create.
class NodeCreate(BaseModel):
    zone_id: int
    node_id: str  # e.g., "ESP32_NODE_01"
    name: Optional[str] = None


# JURY-FUNC: Orchestre la logique metier pour: node response.
class NodeResponse(BaseModel):
    id: int
    zone_id: int
    zone_name: Optional[str] = None
    farm_id: Optional[int] = None
    farm_name: Optional[str] = None
    farmer_id: Optional[int] = None
    farmer_name: Optional[str] = None
    farmer_email: Optional[str] = None
    farmer_phone: Optional[str] = None
    node_id: str
    name: Optional[str]
    status: str
    battery_level: Optional[int]

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# JURY-FUNC: Orchestre la logique metier pour: node health item.
class NodeHealthItem(BaseModel):
    node_db_id: Optional[int] = None
    node_id: str
    zone_id: int
    zone_name: Optional[str] = None
    farm_id: Optional[int] = None
    farm_name: Optional[str] = None
    farmer_id: Optional[int] = None
    farmer_name: Optional[str] = None
    name: Optional[str] = None
    status: str
    last_seen: Optional[datetime] = None
    is_online: bool
    sensor_health: Optional[Dict[str, Any]] = None


# JURY-FUNC: Orchestre la logique metier pour: node health summary response.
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
# JURY-FUNC: Orchestre la logique metier pour: zone create.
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


# JURY-FUNC: Orchestre la logique metier pour: zone response.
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


    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# JURY-FUNC: Orchestre la logique metier pour: zone detailed response.
class ZoneDetailedResponse(ZoneResponse):
    """Full zone with nodes and latest measurement"""
    nodes: List[NodeResponse] = []


# ==========================================
# MEASUREMENT SCHEMAS
# ==========================================
# JURY-FUNC: Orchestre la logique metier pour: measurement response.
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
    gasPPM: Optional[float] = None
    mq135Raw: Optional[float] = None
    timestamp: datetime
    node_id: Optional[str] = None
    zone_id: Optional[int] = None

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# JURY-FUNC: Orchestre la logique metier pour: measurement create.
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
    gasPPM: Optional[float] = None
    mq135Raw: Optional[float] = None
    node_id: str
    zone_id: int
    uptime: Optional[int] = None


# ==========================================
# ALERT SCHEMAS
# ==========================================
# JURY-FUNC: Orchestre la logique metier pour: alert response.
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

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# JURY-FUNC: Orchestre la logique metier pour: alert summary.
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
# JURY-FUNC: Orchestre la logique metier pour: recommendation response.
class RecommendationResponse(BaseModel):
    """AI recommendation based on analysis"""
    parameter: str
    issue: str
    action: str
    criticality: str
    health_score: float  # 0-100


# JURY-FUNC: Orchestre la logique metier pour: zone analysis response.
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


# JURY-FUNC: Orchestre la logique metier pour: user settings upsert.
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


# JURY-FUNC: Orchestre la logique metier pour: user settings response.
class UserSettingsResponse(UserSettingsUpsert):
    user_id: int
    updated_at: Optional[datetime] = None


# JURY-FUNC: Orchestre la logique metier pour: zone validate change request.
class ZoneValidateChangeRequest(BaseModel):
    action: str
    zone_id: Optional[int] = None
    payload: Optional[Dict] = None


# JURY-FUNC: Orchestre la logique metier pour: monthly water entry upsert.
class MonthlyWaterEntryUpsert(BaseModel):
    start: Optional[float] = None
    end: Optional[float] = None
    added: Optional[float] = None


# JURY-FUNC: Orchestre la logique metier pour: monthly water entry response.
class MonthlyWaterEntryResponse(BaseModel):
    month: str
    farm_id: Optional[int] = None
    zone_id: Optional[int] = None
    start: Optional[float] = None
    end: Optional[float] = None
    added: Optional[float] = None
    exists: bool = False
    updated_at: Optional[datetime] = None


# JURY-FUNC: Orchestre la logique metier pour: disease scan top candidate.
class DiseaseScanTopCandidate(BaseModel):
    name: str
    confidence: float


# JURY-FUNC: Orchestre la logique metier pour: disease scan create.
class DiseaseScanCreate(BaseModel):
    farm_id: Optional[int] = None
    zone_id: int
    image_url: Optional[str] = None
    image_name: Optional[str] = None
    predicted_disease: str
    confidence: float
    top3: Optional[List[DiseaseScanTopCandidate]] = None
    recommended_action: Optional[str] = None
    source: Optional[str] = "manual_scan"
    confirmed: Optional[bool] = None


# JURY-FUNC: Orchestre la logique metier pour: disease scan response.
class DiseaseScanResponse(BaseModel):
    id: int
    farmer_id: int
    farm_id: int
    farm_name: Optional[str] = None
    zone_id: int
    zone_name: Optional[str] = None
    image_url: Optional[str] = None
    image_name: Optional[str] = None
    predicted_disease: str
    confidence: float
    top3_json: Optional[List[Dict[str, Any]]] = None
    recommended_action: Optional[str] = None
    source: str
    confirmed: Optional[bool] = None
    created_at: datetime

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# JURY-FUNC: Orchestre la logique metier pour: disease scan top disease.
class DiseaseScanTopDisease(BaseModel):
    name: str
    scans: int
    avg_confidence: float


# JURY-FUNC: Orchestre la logique metier pour: disease scan monthly summary response.
class DiseaseScanMonthlySummaryResponse(BaseModel):
    month: str
    farm_id: Optional[int] = None
    zone_id: Optional[int] = None
    scans_count: int
    avg_confidence: float
    high_confidence_count: int
    medium_confidence_count: int
    low_confidence_count: int
    top_diseases: List[DiseaseScanTopDisease] = []


# JURY-FUNC: Orchestre la logique metier pour: service request create.
class ServiceRequestCreate(BaseModel):
    type: str
    title: str
    description: Optional[str] = None
    priority: str = "medium"
    farm_id: Optional[int] = None
    zone_id: Optional[int] = None
    node_id: Optional[int] = None
    payload_json: Optional[Dict] = None


# JURY-FUNC: Orchestre la logique metier pour: service request status update.
class ServiceRequestStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = None
    admin_password: Optional[str] = None


# JURY-FUNC: Orchestre la logique metier pour: service request response.
class ServiceRequestResponse(BaseModel):
    id: int
    type: str
    status: str
    farmer_id: int
    farmer_name: Optional[str] = None
    farmer_email: Optional[str] = None
    farmer_phone: Optional[str] = None
    farm_id: Optional[int] = None
    farm_name: Optional[str] = None
    zone_id: Optional[int] = None
    zone_name: Optional[str] = None
    node_id: Optional[int] = None
    title: str
    description: Optional[str] = None
    priority: str
    payload_json: Optional[Dict] = None
    admin_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True


# JURY-FUNC: Orchestre la logique metier pour: audit log response.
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

    # JURY-FUNC: Orchestre la logique metier pour: config.
    class Config:
        from_attributes = True




