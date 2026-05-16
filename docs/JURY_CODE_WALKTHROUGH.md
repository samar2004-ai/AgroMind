# Jury Code Walkthrough - AgroMind


## Parcours Fonctionnel (a presenter au jury)

1. Authentification et comptes
- `POST /api/auth/register` cree une demande d inscription farmer (pas un admin).
- `PATCH /api/auth/registrations/{id}/review|activate` est reserve a l admin.
- `POST /api/auth/login` authentifie farmer/admin et retourne JWT.

2. Donnees IoT et analyses
- Le noeud ESP32 publie via MQTT, puis `mqtt_service.py` insere les mesures.
- `measurements.py` expose latest/history + endpoints analyse zone/farm.
- `ai_service.py` + `ai_rules.py` calculent violations, score sante et alertes.

3. Alertes et recommandations
- `alerts.py` retourne alertes detail + resume par zone.
- `recommendations.py` genere recommandations et rapport mensuel.

4. Scan IA maladies
- `disease_scans.py` gere prediction + sauvegarde scan + resume mensuel.

5. Gestion exploitation
- `farms.py`/`zones.py`/`nodes.py` gerent structure ferme-zones-noeuds avec controle d acces.

---

Ce document resume le role de chaque fichier principal et les fonctions importantes a expliquer devant le jury.

## Legend
- Role fichier: pourquoi le fichier existe
- Fonctions: liste des fonctions/classes detectees

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\api\api.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - normalize
  - isTunnelHost
  - getExpoHost
  - getBaseUrl

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\components\Card.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Card

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\components\SchematicMap.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - SchematicMap
  - getStatusCode
  - toUserStatusLabel

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\context\AuthContext.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - normalizeUser
  - AuthProvider
  - useAuth

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\context\ThemeContext.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - toggleTheme

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\hooks\useAIAnalysis.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - useAIAnalysis

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\hooks\useLiveData.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - parseTimestamp
  - formatData
  - getField
  - aiToUiStatus
  - normalizeLabel
  - buildAlertMessage
  - useLiveData

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Alerts.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - FilterChip
  - AlertItem
  - splitTimingAction
  - dataKey
  - alertSentence
  - Alerts

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Dashboard.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Leaf
  - Pill
  - ScoreRing
  - radius
  - Dashboard
  - onlineZones
  - toUserStatusLabel
  - weatherCodeToText
  - fmtNum
  - fmtLum

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\DiseaseScan.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - toLocalizedText
  - normalizeConfidence
  - normalizeDiseaseKey
  - normalizeText
  - inferCropBucket
  - isPredictionCompatibleWithZone
  - buildScanVerdict
  - DiseaseScan
  - top3
  - strictAccept

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Login.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - InputField
  - Login

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Nodes.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Nodes
  - getStatus
  - getZoneName

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Reports.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - toMonthValue
  - parseMonthValue
  - prevMonthValue
  - nextMonthValue
  - waterFromEntry
  - formatCount
  - normalizeLabel
  - StatRow
  - StatCard
  - WaterInput
  - Reports
  - firstFarm
  - avg
  - max
  - escapeHtml

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Settings.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - SettingItem
  - EditModal
  - Input
  - ToggleRow
  - txt
  - num
  - Settings
  - nodeIds
  - addZone
  - removeZone

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Signup.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - InputField
  - Chip
  - toNumber
  - Signup
  - setField
  - toggleCrop
  - setZoneSurface
  - handleStep1Next
  - handleStep2Next

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\sensorHelpers.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\signupConstants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\textClean.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - cleanBrokenText
  - cleanBrokenArray

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\__init__.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\config.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _env_bool
  - _env_optional
  - class Settings
  - parse_debug_flag
  - parse_cors_origins

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\database.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - get_db

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\logger.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\models.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - class User
  - class Farm
  - class Zone
  - class Node
  - class Measurement
  - class Prediction
  - class Alert
  - class UserSettings
  - class SystemSetting
  - class FarmChangeLog
  - class MonthlyWaterEntry
  - class DiseaseScan
  - class ServiceRequest
  - class RegistrationRequest
  - class AuditLog

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\__init__.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\alerts.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _ensure_zone_access
  - get_alerts_for_zone
  - get_alerts_summary
  - get_recent_alerts

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\auth.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _normalize_email
  - _normalize_phone
  - StringOrEmpty
  - _get_system_setting
  - _get_registration_mode
  - _require_admin
  - _serialize_user
  - _get_registration_by_id
  - _find_user_by_email_or_phone
  - _has_blocking_registration
  - _build_zones_payload
  - _provision_user_farm_and_zones
  - check_phone
  - check_email
  - register
  - list_registration_requests
  - get_admin_system_settings
  - update_admin_system_settings
  - review_registration_request
  - activate_registration_request
  - deactivate_registration_request
  - login
  - reauth
  - change_password

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\disease_scans.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _is_admin
  - _resolve_image_extension
  - _store_scan_image
  - _build_scan_image_url
  - _validate_month_key
  - _month_bounds
  - _normalize_confidence
  - _normalize_disease_key
  - _is_unknown_disease
  - _normalize_text
  - _infer_crop_bucket
  - _resolve_zone_for_predict
  - _apply_zone_crop_guard
  - _extract_candidate_crop
  - _build_predict_verdict
  - _apply_zone_crop_preference
  - _resolve_zone_and_farm_for_create
  - _resolve_scope_access
  - create_disease_scan
  - get_monthly_scan_summary

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\farms.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _get_farm_or_404
  - _ensure_farm_access
  - get_user_farms
  - get_farm
  - get_farm_capacity
  - validate_zone_change
  - get_farm_audit_logs
  - create_farm
  - update_farm
  - delete_farm

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\measurements.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _get_zone_or_404
  - _ensure_zone_access
  - _ensure_node_access
  - get_latest_measurement
  - get_latest_all_nodes
  - analyze_zone
  - analyze_farm
  - create_measurement
  - get_zone_measurements
  - get_node_measurements
  - health_check

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\nodes.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _ensure_admin
  - _get_node_or_404
  - _get_zone_or_404
  - _ensure_zone_access
  - get_all_nodes
  - get_node_health_summary
  - _iso
  - get_admin_overview
  - get_zone_nodes
  - get_node
  - create_node
  - update_node
  - update_node_status
  - delete_node

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\recommendations.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _extract_resource_marker
  - _incident_signature
  - _build_irrigation_next_action
  - _compute_irrigation_efficiency_score
  - _estimate_water_saved_liters
  - _count_unique_ec_incidents
  - _build_disease_scan_summary
  - _safe_stats
  - _build_sensor_summary
  - _ensure_zone_access
  - _ensure_farm_access
  - _validate_month_key
  - _resolve_water_scope
  - _validate_non_negative
  - get_monthly_water_entry
  - upsert_monthly_water_entry
  - delete_monthly_water_entry
  - get_zone_recommendations
  - get_monthly_report
  - get_monthly_farm_report

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\requests.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _as_request_payload
  - _log_action
  - _ensure_admin
  - _ensure_admin_password
  - _validate_admin_action_note
  - _ensure_farmer
  - _find_request_or_404
  - _ensure_farmer_owns_target
  - _serialize_zone
  - _prepare_request_data
  - _parse_positive_float
  - _apply_approved_request_effects
  - _provision_extension_zone_for_installation
  - _cleanup_provisioned_extension_zone_for_cancel_or_reject
  - _ensure_extension_installation_ready_for_complete
  - _find_extension_request_for_zone
  - maybe_auto_mark_extension_installed_on_node_create
  - maybe_auto_complete_extension_on_first_data
  - create_request
  - get_my_requests
  - list_requests_admin
  - update_request_status_admin
  - mark_installed_admin
  - complete_request_admin

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\routers\zones.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _get_zone_or_404
  - _ensure_farm_access
  - _ensure_zone_access
  - get_farm_zones
  - get_user_zones
  - get_zone
  - create_zone
  - update_zone
  - delete_zone

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\schemas.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - class ZoneSubCreate
  - class UserCreate
  - class UserLogin
  - class ReauthRequest
  - class ChangePasswordRequest
  - class UserResponse
  - class Config
  - class RegistrationRequestResponse
  - class RegistrationReviewPayload
  - class RegistrationActivationPayload
  - class AdminSystemSettingsResponse
  - class AdminSystemSettingsUpdatePayload
  - class FarmCreate
  - class FarmResponse
  - class NodeCreate
  - class NodeResponse
  - class NodeHealthItem
  - class NodeHealthSummaryResponse
  - class ZoneCreate
  - class ZoneResponse
  - class ZoneDetailedResponse
  - class MeasurementResponse
  - class MeasurementCreate
  - class AlertResponse
  - class AlertSummary
  - class RecommendationResponse
  - class ZoneAnalysisResponse
  - class UserSettingsUpsert
  - class UserSettingsResponse
  - class ZoneValidateChangeRequest
  - class MonthlyWaterEntryUpsert
  - class MonthlyWaterEntryResponse
  - class DiseaseScanTopCandidate
  - class DiseaseScanCreate
  - class DiseaseScanResponse
  - class DiseaseScanTopDisease
  - class DiseaseScanMonthlySummaryResponse
  - class ServiceRequestCreate
  - class ServiceRequestStatusUpdate
  - class ServiceRequestResponse
  - class AuditLogResponse

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\security.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - hash_password
  - verify_password
  - create_access_token
  - get_current_user
  - get_optional_user

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\ai_models.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\ai_rules.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _normalize
  - get_contextual_thresholds
  - evaluate_rules
  - compute_health_score
  - detect_disease_risk

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\ai_service.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _is_alertable_rule
  - _alert_identity
  - _in_cooldown
  - compute_resource_optimization
  - _format_resources_for_advice
  - run_ai_analysis

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\farm_rules.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _clean
  - require_positive_surface
  - require_zone_name
  - require_culture_type
  - ensure_soil_override_justification
  - get_active_zones_query
  - get_used_surface
  - ensure_zone_name_unique
  - ensure_culture_duplicate_rule
  - ensure_farm_capacity_for_zone
  - ensure_total_surface_can_shrink
  - serialize_zone
  - serialize_farm
  - create_change_log

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\mqtt_service.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - extract_zone_id
  - on_connect
  - on_disconnect
  - on_message
  - get_mqtt_client
  - start_mqtt_client
  - stop_mqtt_client

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\node_health_service.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _latest_measurement_map
  - _has_active_offline_alert
  - _get_active_offline_alert
  - _resolve_offline_alerts
  - _has_open_maintenance_request_for_zone
  - _has_maintenance_request_for_source_alert
  - _is_technical_alert_candidate
  - _find_persistent_technical_alert
  - _create_auto_maintenance_request
  - _check_nodes_once
  - _monitor_loop
  - start_node_health_monitor
  - stop_node_health_monitor

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\notification_service.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _full_name
  - _compose_registration_messages
  - _compose_request_messages
  - _send_email
  - _send_sms
  - notify_registration_status
  - notify_registration_status_async
  - notify_service_request_status
  - notify_service_request_status_async

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\plant_disease_service.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - class PlantDiseaseService
  - _load_once
  - _pick_text
  - _class_info
  - _normalize_key
  - _normalize_disease_key
  - _build_verdict
  - _build_top_candidates
  - _check_leaf_presence
  - _debug_leaf
  - _largest_component_ratio
  - _preprocess_image
  - predict_from_bytes

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\prepare_training_data.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _r
  - _soil_temperature_from_air
  - _build_sample
  - _ml_prediction_for_sample
  - generate_dataset
  - main

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\report_prompt.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - build_monthly_report_prompt
  - build_monthly_report_text

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\train_models.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - _r
  - _build_sample
  - _ml_hint
  - _generate_for_scenario
  - _balance
  - generate_dataset
  - main

## C:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm\app\services\weather_service.py

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - class WeatherCache
  - __init__
  - get
  - set
  - clear
  - _detect_weather_alert
  - _parse_open_meteo_response
  - get_weather_context_sync
  - clear_weather_cache
  - get_cache_stats

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\App.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - SmartFarmLogo
  - Layout
  - class ErrorBoundary
  - AppRoutes
  - App

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\charts\Charts.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - ChartCard
  - TempHumChart
  - SoilChart
  - AirChart
  - MultiTooltip
  - MultiAxisChart
  - toggle
  - AlertsPanel
  - MiniSparkline
  - RealTimeCurve
  - MultiLineCurve
  - formatTick

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\map\FarmMap.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - FarmMap
  - drawableZones

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\Sidebar.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Sidebar
  - handleNavClick

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\ui\AlertRow.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - AlertRow

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\widgets\Toast.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Toast

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\config\api.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - normalize

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\context\AuthContext.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - getErrorMessage
  - normalizeUser
  - persistSession
  - clearSession
  - AuthProvider
  - handleAuthExpired
  - useAuth

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useAIAnalysis.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - getAuthHeaders
  - useAIAnalysis
  - handleConfigChanged

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useLiveData.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - formatData
  - getField
  - getAuthHeaders
  - aiColor
  - useLiveData
  - evaluateAlert
  - handleConfigChanged
  - getZoneById
  - clearAlerts

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useNotifications.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - useNotifications

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useSensorData.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - useSensorData

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\index.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\helpers.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - detectPriority
  - detectAction
  - buildRecommendationFromAlert
  - paramLabel
  - alertSentence

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - AlertsRecommendations
  - getSeenIds
  - addSeenIds
  - mapped
  - paramToDataKey
  - unitForDataKey

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\RecCard.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - RecCard
  - splitTimingAction

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Dashboard.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Dashboard\components.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - r

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Dashboard\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Dashboard\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - toNumber
  - formatDate
  - Dashboard
  - safeItems
  - formatMetric

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\FarmerMode.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\FarmerMode\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\FarmerMode\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - FarmerMode

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\History.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\History\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - History
  - showAllCurves
  - hideAllCurves

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\HomeScroll.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\HomeScroll\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - HomeScroll

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Login.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Login\components.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Login\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Login\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Login

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Nodes.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Nodes\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Nodes
  - myNodes
  - onlineText
  - getLastSeenText

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Registrations\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - hasReadableLocation
  - coordsKey
  - formatDate
  - todayInputDate
  - formatArea
  - normalizeInstallationDateForApi
  - buildRegistrationTitle
  - StatusBadge
  - MetaItem
  - RegistrationDetailsModal
  - RegistrationsPage
  - targets
  - openDetails
  - closeDetails
  - pickPendingAction
  - cancelPendingAction
  - openFarmNodes

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\components.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - Reports
  - firstFarm

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\MonthlyReport.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - toMonthValue
  - prevMonth
  - waterFromEntry
  - formatCount
  - normalizeLabel
  - clampPercent
  - zoneStatus
  - farmerStatusLabel
  - confidenceLevelLabel
  - statusBadge
  - metricBox
  - scoreColor
  - buildZoneNotes
  - escapeHtml
  - MonthlyReport
  - handleWaterStartChange
  - handleWaterEndChange
  - handleWaterAddedChange
  - handleAddWaterAddition
  - handleRemoveWaterAddition
  - exportHtmlReport

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Requests\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - formatDate
  - todayInputDate
  - isIsoLikeDate
  - formatAdminInfoValue
  - isSystemAutoAdminNote
  - formatArea
  - toPositiveNumber
  - toHectares
  - indexToLetters
  - rem
  - zoneNameToIndex
  - formatCultureLabel
  - cleanRequestTitle
  - isNoiseDescription
  - CompactField
  - MetaItem
  - InputStyle
  - zoneLabel
  - renderPayloadDetails
  - RequestsPage
  - infos
  - resetForm
  - onTypeChange
  - buildFarmerRequestPayload
  - openAdminActionDialog
  - closeAdminActionDialog
  - continueAdminAction
  - openNodeDiagnostic
  - renderAdminActions

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\AdminSettingsPanel.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - headers
  - formatDate
  - AdminSettingsPanel

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\components.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - num
  - txt
  - headers
  - indexToLetters
  - rem
  - zoneNameToIndex
  - mapZone
  - FarmerSettingsPanel
  - showSuccess
  - emitConfigChanged
  - setFarmField
  - closeEdit
  - openAddZone
  - openEditZone
  - setZoneEditorField
  - SettingsFarmSetup

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\components.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\helpers.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - FieldError
  - formatArea
  - Signup
  - setField
  - toggleCrop
  - setZoneField
  - handleStep2Next

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Smartfarmlogo.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Smartfarmlogo\index.jsx

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - SmartFarmLogo

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\authToken.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\constants.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\helpers.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\sensorHelpers.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions: (pas de declaration explicite detectee; fichier de constantes/configuration ou JSX inline).

## C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\textClean.js

- Role fichier: Fichier applicatif (voir fonctions pour le detail).
- Fonctions:
  - cleanBrokenText

