from sqlalchemy import Column, Integer, String, Float, DateTime, Enum, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from app.database import Base
import datetime
import enum


class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True)
    email = Column(String(255), unique=True, index=True)
    full_name = Column(String(255))
    hashed_password = Column(String(255))
    role = Column(String(50), default="farmer")
    
    # Relations
    farms = relationship("Farm", back_populates="user", cascade="all, delete-orphan")


class Farm(Base):  # ← NEW!
    __tablename__ = "farms"
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    farm_name = Column(String(255))
    location = Column(String(255))
    soil_type = Column(String(100))
    total_surface = Column(Float)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    
    user = relationship("User", back_populates="farms")
    zones = relationship("Zone", back_populates="farm", cascade="all, delete-orphan")


class Zone(Base):
    __tablename__ = "zones"
    
    id = Column(Integer, primary_key=True)
    farm_id = Column(Integer, ForeignKey("farms.id"), nullable=False)  # ← Changed!
    name = Column(String(255))
    culture_type = Column(String(100))
    surface = Column(Float)
    gps_lat = Column(Float)
    gps_lng = Column(Float)
    
    farm = relationship("Farm", back_populates="zones")
    measurements = relationship("Measurement", back_populates="zone")
    nodes = relationship("Node", back_populates="zone")


class Node(Base):  # ← NEW!
    __tablename__ = "nodes"
    
    id = Column(Integer, primary_key=True)
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=False)
    node_id = Column(String(100), unique=True, index=True)
    name = Column(String(255))
    status = Column(String(50), default="active")
    battery_level = Column(Integer)
    
    zone = relationship("Zone", back_populates="nodes")
    measurements = relationship("Measurement", back_populates="node")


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
    
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    
    zone = relationship("Zone", back_populates="measurements")
    node = relationship("Node", back_populates="measurements")