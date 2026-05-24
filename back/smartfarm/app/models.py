"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/models.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from sqlalchemy import Column, Integer, String, Float, DateTime, Enum, Boolean, ForeignKey, Text, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from app.database import Base
import datetime
import enum


# JURY-FUNC: Orchestre la logique metier pour: user.
class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True)
    email = Column(String(255), unique=True, index=True)
    first_name = Column(String(150))
    last_name = Column(String(150))
    hashed_password = Column(String(255))
    phone = Column(String(50), unique=True, index=True, nullable=True)
    role = Column(String(50), default="farmer")
    account_status = Column(String(50), nullable=False, default="active", index=True)
    approved_at = Column(DateTime, nullable=True)
    installation_completed_at = Column(DateTime, nullable=True)
    
    # Relations
    farms = relationship("Farm", back_populates="user", cascade="all, delete-orphan")
    settings = relationship("UserSettings", back_populates="user", uselist=False, cascade="all, delete-orphan")


# JURY-FUNC: Orchestre la logique metier pour: password reset code.
class PasswordResetCode(Base):
    __tablename__ = "password_reset_codes"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    email = Column(String(255), nullable=False, index=True)
    code_hash = Column(String(255), nullable=False)
    expires_at = Column(DateTime, nullable=False, index=True)
    consumed_at = Column(DateTime, nullable=True)
    attempts = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)

    user = relationship("User")


# JURY-FUNC: Orchestre la logique metier pour: signup email verification code.
class SignupEmailVerificationCode(Base):
    __tablename__ = "signup_email_verification_codes"

    id = Column(Integer, primary_key=True)
    email = Column(String(255), nullable=False, index=True)
    code_hash = Column(String(255), nullable=False)
    expires_at = Column(DateTime, nullable=False, index=True)
    verified_at = Column(DateTime, nullable=True)
    consumed_at = Column(DateTime, nullable=True)
    attempts = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)

# JURY-FUNC: Orchestre la logique metier pour: farm.
class Farm(Base):
    __tablename__ = "farms"
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    farm_name = Column(String(255))
    location = Column(String(255))
    gps_lat = Column(Float, nullable=True)
    gps_lng = Column(Float, nullable=True)
    location_source = Column(String(50), nullable=True)
    location_updated_at = Column(DateTime, nullable=True)
    soil_type = Column(String(100))
    total_surface = Column(Float)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    
    user = relationship("User", back_populates="farms")
    zones = relationship("Zone", back_populates="farm", cascade="all, delete-orphan")


# JURY-FUNC: Orchestre la logique metier pour: zone.
class Zone(Base):
    __tablename__ = "zones"
    
    id = Column(Integer, primary_key=True)
    farm_id = Column(Integer, ForeignKey("farms.id"), nullable=False)
    name = Column(String(255))
    culture_type = Column(String(100))
    culture_justification = Column(Text, nullable=True)
    surface = Column(Float)
    soil_type_override = Column(String(100), nullable=True)
    gps_lat = Column(Float)
    gps_lng = Column(Float)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    deleted_at = Column(DateTime, nullable=True)
    
    farm = relationship("Farm", back_populates="zones")
    measurements = relationship("Measurement", back_populates="zone")
    nodes = relationship("Node", back_populates="zone")


# JURY-FUNC: Orchestre la logique metier pour: node.
class Node(Base):
    __tablename__ = "nodes"
    
    id = Column(Integer, primary_key=True)
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=False)
    node_id = Column(String(100), unique=True, index=True)
    name = Column(String(255))
    status = Column(String(50), default="active")
    battery_level = Column(Integer)
    
    zone = relationship("Zone", back_populates="nodes")
    measurements = relationship("Measurement", back_populates="node")


# JURY-FUNC: Orchestre la logique metier pour: measurement.
class Measurement(Base):
    __tablename__ = "measurements"
    
    id = Column(Integer, primary_key=True)
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=False)
    node_id = Column(String(100), ForeignKey("nodes.node_id"))
    
    temp_air = Column(Float)
    hum_air = Column(Float)
    hum_sol = Column(Float)
    temp_sol = Column(Float)
    ec_sol = Column(Float)
    light_lux = Column(Float)
    air_quality_ppm = Column(Float)
    air_gas_ppm = Column(Float)
    mq135_raw = Column(Float)
    
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    
    zone = relationship("Zone", back_populates="measurements")
    node = relationship("Node", back_populates="measurements")


# JURY-FUNC: Orchestre la logique metier pour: prediction.
class Prediction(Base):
    __tablename__ = "predictions"
    
    id = Column(Integer, primary_key=True)
    measurement_id = Column(Integer, ForeignKey("measurements.id"), nullable=False)
    
    type = Column(String(100))  # e.g., "irrigation", "health", "risk"
    result = Column(String(255))
    confidence = Column(Float)
    advice = Column(String(500))
    
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    
    measurement = relationship("Measurement")


# JURY-FUNC: Orchestre la logique metier pour: alert.
class Alert(Base):
    """
    Alerts generated by the AI rule engine based on sensor measurements.
    Each alert represents a rule violation with criticality level.
    """
    __tablename__ = "alerts"
    
    id = Column(Integer, primary_key=True)
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=False)
    node_id = Column(String(100), ForeignKey("nodes.node_id"))
    measurement_id = Column(Integer, ForeignKey("measurements.id"), nullable=False)
    
    # Alert details
    parameter = Column(String(100))  # e.g., "temperature", "soilHumidity"
    issue = Column(String(255))      # e.g., "Too high", "Too low"
    action = Column(String(500))     # Recommended action in French
    criticality = Column(String(50)) # "low", "medium", "high"
    
    # Status tracking
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    resolved_at = Column(DateTime, nullable=True)
    
    # Relations
    zone = relationship("Zone")
    measurement = relationship("Measurement")


# JURY-FUNC: Orchestre la logique metier pour: user settings.
class UserSettings(Base):
    __tablename__ = "user_settings"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True, index=True)

    alerts_enabled = Column(Boolean, default=True, nullable=False)
    email_notif = Column(Boolean, default=True, nullable=False)
    sms_notif = Column(Boolean, default=False, nullable=False)
    use_demo_data = Column(Boolean, default=False, nullable=False)

    email_alert = Column(String(255), nullable=True)
    phone_sms = Column(String(80), nullable=True)
    greenhouse_name = Column(String(255), nullable=True)
    greenhouse_area = Column(String(80), nullable=True)
    crop_type = Column(String(120), nullable=True)

    thresholds_json = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    user = relationship("User", back_populates="settings")


# JURY-FUNC: Orchestre la logique metier pour: system setting.
class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True)
    key = Column(String(100), nullable=False, unique=True, index=True)
    value = Column(String(255), nullable=False)
    updated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow, index=True)

    updated_by = relationship("User")


# JURY-FUNC: Orchestre la logique metier pour: farm change log.
class FarmChangeLog(Base):
    __tablename__ = "farm_change_logs"

    id = Column(Integer, primary_key=True)
    farm_id = Column(Integer, ForeignKey("farms.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    action = Column(String(50), nullable=False)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(Integer, nullable=True)
    before_json = Column(JSON, nullable=True)
    after_json = Column(JSON, nullable=True)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


# JURY-FUNC: Orchestre la logique metier pour: monthly water entry.
class MonthlyWaterEntry(Base):
    __tablename__ = "monthly_water_entries"
    __table_args__ = (
        UniqueConstraint("scope_type", "scope_id", "month", name="uq_monthly_water_scope_month"),
    )

    id = Column(Integer, primary_key=True)
    scope_type = Column(String(20), nullable=False, index=True)  # "farm" | "zone"
    scope_id = Column(Integer, nullable=False, index=True)
    month = Column(String(7), nullable=False, index=True)  # YYYY-MM
    start_level = Column(Float, nullable=True)
    end_level = Column(Float, nullable=True)
    added_volume = Column(Float, nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow, index=True)


# JURY-FUNC: Orchestre la logique metier pour: disease scan.
class DiseaseScan(Base):
    __tablename__ = "disease_scans"

    id = Column(Integer, primary_key=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id"), nullable=False, index=True)
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=False, index=True)

    image_url = Column(Text, nullable=True)
    image_name = Column(String(255), nullable=True)
    predicted_disease = Column(String(120), nullable=False, index=True)
    confidence = Column(Float, nullable=False)  # 0..100
    top3_json = Column(JSON, nullable=True)
    recommended_action = Column(Text, nullable=True)
    source = Column(String(50), nullable=False, default="manual_scan")
    confirmed = Column(Boolean, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)

    farmer = relationship("User")
    farm = relationship("Farm")
    zone = relationship("Zone")


# JURY-FUNC: Orchestre la logique metier pour: service request.
class ServiceRequest(Base):
    __tablename__ = "service_requests"

    id = Column(Integer, primary_key=True)
    type = Column(String(50), nullable=False, index=True)
    status = Column(String(50), nullable=False, default="pending", index=True)

    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    farm_id = Column(Integer, ForeignKey("farms.id"), nullable=True, index=True)
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=True, index=True)
    node_id = Column(Integer, ForeignKey("nodes.id"), nullable=True, index=True)

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    priority = Column(String(20), nullable=False, default="medium", index=True)
    payload_json = Column(JSON, nullable=True)
    admin_note = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow, index=True)
    closed_at = Column(DateTime, nullable=True, index=True)


# JURY-FUNC: Orchestre la logique metier pour: registration request.
class RegistrationRequest(Base):
    __tablename__ = "registration_requests"

    id = Column(Integer, primary_key=True)
    status = Column(String(50), nullable=False, default="pending_review", index=True)

    first_name = Column(String(150), nullable=False)
    last_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, index=True)
    phone = Column(String(50), nullable=True, index=True)
    password_hash = Column(String(255), nullable=False)

    farm_name = Column(String(255), nullable=True)
    location = Column(String(255), nullable=True)
    gps_lat = Column(Float, nullable=True)
    gps_lng = Column(Float, nullable=True)
    location_source = Column(String(50), nullable=True)
    soil_type = Column(String(100), nullable=True)
    total_surface = Column(Float, nullable=True)
    crop_types_json = Column(JSON, nullable=True)
    zones_json = Column(JSON, nullable=True)

    farmer_note = Column(Text, nullable=True)
    admin_note = Column(Text, nullable=True)

    reviewed_by_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    created_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    reviewed_at = Column(DateTime, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    installation_completed_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow, index=True)

    reviewed_by = relationship("User", foreign_keys=[reviewed_by_id])
    created_user = relationship("User", foreign_keys=[created_user_id])


# JURY-FUNC: Orchestre la logique metier pour: audit log.
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)

    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    actor_role = Column(String(50), nullable=False, index=True)
    action = Column(String(80), nullable=False, index=True)

    entity_type = Column(String(80), nullable=False, index=True)
    entity_id = Column(Integer, nullable=True, index=True)

    before_json = Column(JSON, nullable=True)
    after_json = Column(JSON, nullable=True)
    note = Column(Text, nullable=True)



