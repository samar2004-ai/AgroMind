/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages
odes\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { T } from '../../utils/helpers';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/api';
import { getAuthHeaders } from '../../utils/authToken';

const SENSOR_STATUS = {
  ok: { color: '#4ADE80', bg: '#4ADE8012', border: '#4ADE8025', label: 'Operationnel' },
  warning: { color: '#FBBF24', bg: '#F59E0B14', border: '#F59E0B35', label: 'A verifier' },
  fault: { color: '#F87171', bg: '#EF444412', border: '#EF444428', label: 'En panne' },
  offline: { color: '#94A3B8', bg: '#94A3B812', border: '#94A3B825', label: 'Hors ligne' },
  unknown: { color: '#94A3B8', bg: '#94A3B812', border: '#94A3B825', label: 'Hors ligne' },
};
const SENSOR_CATALOG = [
  { key: 'DHT22', name: 'DHT22', function: 'Temperature/Humidite air' },
  { key: 'RS485', name: 'RS485', function: 'Humidite sol/Temp/EC' },
  { key: 'BH1750', name: 'BH1750', function: 'Rayonnement' },
  { key: 'MQ135', name: 'MQ135', function: 'Qualite air' },
];

function getSensorDisplay(sensorHealth, sensorKey, onlineFallback) {
  if (!onlineFallback) {
    return { ...SENSOR_STATUS.offline, reason: 'Noeud hors ligne' };
  }
  const health = sensorHealth?.[sensorKey];
  const status = String(health?.status || '').toLowerCase();
  if (status === 'operational') {
    return { ...SENSOR_STATUS.ok, label: health?.label || SENSOR_STATUS.ok.label, reason: health?.reason || '' };
  }
  if (status === 'warning') {
    return { ...SENSOR_STATUS.warning, label: health?.label || SENSOR_STATUS.warning.label, reason: health?.reason || '' };
  }
  if (status === 'fault') {
    return { ...SENSOR_STATUS.fault, label: health?.label || SENSOR_STATUS.fault.label, reason: health?.reason || '' };
  }
  if (status === 'offline') {
    return { ...SENSOR_STATUS.offline, label: health?.label || SENSOR_STATUS.offline.label, reason: health?.reason || '' };
  }
  return { ...SENSOR_STATUS.ok, reason: '' };
}

function getSensorSearchText(sensorHealth) {
  return Object.entries(sensorHealth || {})
    .map(([name, item]) => `${name} ${item?.status || ''} ${item?.label || ''} ${item?.reason || ''}`)
    .join(' ');
}

// JURY-FUNC: Orchestre la logique metier pour: nodes.
export default function Nodes() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const [nodes, setNodes] = useState([]);
  const [zones, setZones] = useState({});
  const [nodeMetrics, setNodeMetrics] = useState({});
  const [adminSummary, setAdminSummary] = useState(null);
  const [selected, setSelected] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusSearchQuery, setFocusSearchQuery] = useState('');
  const [selectedFarmId, setSelectedFarmId] = useState(null);
  const [farmViewMode, setFarmViewMode] = useState('issues');
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [focusedZoneIds, setFocusedZoneIds] = useState(null);
  const [focusedZonesById, setFocusedZonesById] = useState({});
  const diagnosticContext = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const section = String(params.get('section') || '').toLowerCase();
    const zoneId = Number(params.get('zoneId') || 0);
    const farmId = Number(params.get('farmId') || 0);
    const farmerId = Number(params.get('farmerId') || 0);
    const offlineOnlyRaw = String(params.get('offlineOnly') || '').trim().toLowerCase();
    const offlineOnly = ['1', 'true', 'yes', 'offline'].includes(offlineOnlyRaw);
    const hasFocusTarget =
      (Number.isInteger(zoneId) && zoneId > 0) ||
      (Number.isInteger(farmId) && farmId > 0) ||
      (Number.isInteger(farmerId) && farmerId > 0);
    return {
      active: section === 'nodes' && hasFocusTarget,
      zoneId: Number.isInteger(zoneId) && zoneId > 0 ? zoneId : null,
      farmId: Number.isInteger(farmId) && farmId > 0 ? farmId : null,
      farmerId: Number.isInteger(farmerId) && farmerId > 0 ? farmerId : null,
      requestId: String(params.get('requestId') || '').trim(),
      farmer: String(params.get('farmer') || '').trim(),
      farm: String(params.get('farm') || '').trim(),
      zone: String(params.get('zone') || '').trim(),
      offlineOnly,
    };
  }, [location.search]);

  useEffect(() => {
    if (!user?.id) return;

    // JURY-FUNC: Recupere les donnees pour: fetch zones and nodes.
    const fetchZonesAndNodes = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        // Admin: load full nodes fleet directly.
        if (isAdmin) {
          const nodesRes = await fetch(`${API_URL}/api/nodes`, { headers: authHeaders });
          if (nodesRes.status === 401) {
            window.dispatchEvent(new Event('sf-auth-expired'));
            return;
          }
          if (!nodesRes.ok) return;
          const nodesData = await nodesRes.json();
          const safeNodes = Array.isArray(nodesData) ? nodesData : [];
          setNodes(safeNodes);
          const zoneMap = {};
          safeNodes.forEach((node) => {
            const zoneId = Number(node?.zone_id);
            const zoneName = String(node?.zone_name || '').trim();
            if (Number.isInteger(zoneId) && zoneId > 0 && zoneName && !zoneMap[zoneId]) {
              zoneMap[zoneId] = zoneName;
            }
          });
          setZones(zoneMap);
          return;
        }

        // Farmer: load own farm/zones then filter nodes.
        const farmsRes = await fetch(`${API_URL}/api/farms/user/${user.id}`, { headers: authHeaders });
        if (farmsRes.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!farmsRes.ok) return;
        const farms = await farmsRes.json();
        if (!Array.isArray(farms) || !farms.length) {
          setZones({});
          setNodes([]);
          return;
        }

        const farmId = farms[0].id;
        const zonesRes = await fetch(`${API_URL}/api/zones/farm/${farmId}`, { headers: authHeaders });
        const zonesData = zonesRes.ok ? await zonesRes.json() : [];

        const zoneMap = {};
        (Array.isArray(zonesData) ? zonesData : []).forEach((zone) => {
          zoneMap[zone.id] = zone.name || `Zone ${zone.id}`;
        });
        setZones(zoneMap);

        const nodesRes = await fetch(`${API_URL}/api/nodes`, { headers: authHeaders });
        if (!nodesRes.ok) return;
        const nodesData = await nodesRes.json();
        const myNodes = (Array.isArray(nodesData) ? nodesData : []).filter((node) => zoneMap[node.zone_id] !== undefined);
        setNodes(myNodes);
      } catch (err) {
        console.error('Error fetching nodes and zones:', err);
      }
    };

    fetchZonesAndNodes();
  }, [isAdmin, user?.id]);

  useEffect(() => {
    if (!(isAdmin && diagnosticContext.active && diagnosticContext.farmerId)) {
      setFocusedZoneIds(null);
      setFocusedZonesById({});
      return;
    }

    const authHeaders = getAuthHeaders();
    if (!authHeaders.Authorization) {
      setFocusedZoneIds([]);
      setFocusedZonesById({});
      return;
    }

    let cancelled = false;
    // JURY-FUNC: Orchestre la logique metier pour: resolve focused zones.
    const resolveFocusedZones = async () => {
      try {
        const farmsRes = await fetch(`${API_URL}/api/farms/user/${diagnosticContext.farmerId}`, { headers: authHeaders });
        if (farmsRes.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          if (!cancelled) {
            setFocusedZoneIds([]);
            setFocusedZonesById({});
          }
          return;
        }
        if (!farmsRes.ok) {
          if (!cancelled) {
            setFocusedZoneIds([]);
            setFocusedZonesById({});
          }
          return;
        }
        const farms = await farmsRes.json();
        const safeFarms = Array.isArray(farms) ? farms : [];
        if (!safeFarms.length) {
          if (!cancelled) {
            setFocusedZoneIds([]);
            setFocusedZonesById({});
          }
          return;
        }

        const normalizedFarmLabel = String(diagnosticContext.farm || '').toLowerCase().trim();
        let selectedFarm = null;

        if (diagnosticContext.farmId) {
          selectedFarm = safeFarms.find((farm) => Number(farm?.id) === Number(diagnosticContext.farmId)) || null;
        }
        if (!selectedFarm && normalizedFarmLabel) {
          selectedFarm = safeFarms.find(
            (farm) => String(farm?.farm_name || '').toLowerCase().trim() === normalizedFarmLabel
          ) || null;
        }
        if (!selectedFarm) selectedFarm = safeFarms[0];

        const zonesRes = await fetch(`${API_URL}/api/zones/farm/${selectedFarm.id}`, { headers: authHeaders });
        if (!zonesRes.ok) {
          if (!cancelled) {
            setFocusedZoneIds([]);
            setFocusedZonesById({});
          }
          return;
        }
        const zonesData = await zonesRes.json();
        const safeZones = Array.isArray(zonesData) ? zonesData : [];
        const zoneIds = safeZones
          .map((zone) => Number(zone?.id))
          .filter((zoneId) => Number.isInteger(zoneId) && zoneId > 0);
        const zoneMap = {};
        safeZones.forEach((zone) => {
          const zoneId = Number(zone?.id);
          if (Number.isInteger(zoneId) && zoneId > 0) {
            zoneMap[zoneId] = String(zone?.name || `Zone ${zoneId}`).trim();
          }
        });

        if (!cancelled) {
          setFocusedZoneIds(Array.from(new Set(zoneIds)));
          setFocusedZonesById(zoneMap);
        }
      } catch (error) {
        console.error('Error resolving focused farm zones:', error);
        if (!cancelled) {
          setFocusedZoneIds([]);
          setFocusedZonesById({});
        }
      }
    };

    resolveFocusedZones();
    return () => {
      cancelled = true;
    };
  }, [diagnosticContext.active, diagnosticContext.farm, diagnosticContext.farmId, diagnosticContext.farmerId, isAdmin]);

  useEffect(() => {
    if (!diagnosticContext.active) {
      setFocusSearchQuery('');
      return;
    }
    if (isAdmin && diagnosticContext.offlineOnly) {
      setFocusSearchQuery((currentValue) => (currentValue ? currentValue : 'hors ligne'));
    }
  }, [diagnosticContext.active, diagnosticContext.offlineOnly, isAdmin]);

  useEffect(() => {
    const shouldPollMetrics = !isAdmin || diagnosticContext.active;
    if (!shouldPollMetrics) {
      setNodeMetrics({});
      return undefined;
    }

    // JURY-FUNC: Recupere les donnees pour: fetch metrics.
    const fetchMetrics = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const res = await fetch(`${API_URL}/api/measurements/latest_all_nodes`, { headers: authHeaders });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (res.ok) {
          const data = await res.json();
          const metricsMap = {};
          data.forEach(m => { metricsMap[m.node_id] = m; });
          setNodeMetrics(metricsMap);
        }
      } catch (err) {
        console.error('Error fetching node metrics:', err);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 6000);
    return () => clearInterval(interval);
  }, [diagnosticContext.active, isAdmin]);

  useEffect(() => {
    if (!user?.id) return undefined;

    // JURY-FUNC: Recupere les donnees pour: fetch node health summary.
    const fetchNodeHealthSummary = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const res = await fetch(`${API_URL}/api/nodes/health-summary`, { headers: authHeaders });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        setAdminSummary(data || null);
      } catch (err) {
        console.error('Error fetching node health summary:', err);
      }
    };

    fetchNodeHealthSummary();
    const interval = setInterval(fetchNodeHealthSummary, 8000);
    return () => clearInterval(interval);
  }, [user?.id]);
  const nodeHealthById = useMemo(() => {
    const map = {};
    (adminSummary?.items || []).forEach((item) => {
      if (item?.node_id) map[item.node_id] = item;
    });
    return map;
  }, [adminSummary]);

  const focusedNodesPool = useMemo(() => {
    if (!(isAdmin && diagnosticContext.active)) return nodes;
    if (Array.isArray(focusedZoneIds)) {
      if (!focusedZoneIds.length) return [];
      return nodes.filter((item) => focusedZoneIds.includes(Number(item?.zone_id)));
    }
    return nodes;
  }, [diagnosticContext.active, focusedZoneIds, isAdmin, nodes]);

  const normalizedFocusSearchQuery = String(focusSearchQuery || '').trim().toLowerCase();
  const hasFocusSearch = normalizedFocusSearchQuery.length >= 2;
  const normalizedSimpleSearchQuery = String(searchQuery || '').trim().toLowerCase();
  const focusMatchedZoneIds = useMemo(() => {
    if (!(isAdmin && diagnosticContext.active && hasFocusSearch)) return null;
    const zoneSet = new Set();
    focusedNodesPool.forEach((item) => {
      const health = nodeHealthById[item?.node_id] || {};
      const zoneId = Number(item?.zone_id);
      const zoneName = String(item?.zone_name || zones[zoneId] || focusedZonesById[zoneId] || '').toLowerCase();
      const nodeName = String(item?.name || '').toLowerCase();
      const nodeId = String(item?.node_id || '').toLowerCase();
      const nodeStatus = String(item?.status || '').toLowerCase();
      const onlineText = (typeof health?.is_online === 'boolean')
        ? (health.is_online ? 'en ligne' : 'hors ligne')
        : '';
      const sensorsText = `dht22 rs485 bh1750 mq135 ${getSensorSearchText(health?.sensor_health)}`.toLowerCase();
      if (
        zoneName.includes(normalizedFocusSearchQuery) ||
        nodeName.includes(normalizedFocusSearchQuery) ||
        nodeId.includes(normalizedFocusSearchQuery) ||
        nodeStatus.includes(normalizedFocusSearchQuery) ||
        onlineText.includes(normalizedFocusSearchQuery) ||
        sensorsText.includes(normalizedFocusSearchQuery)
      ) {
        if (Number.isInteger(zoneId) && zoneId > 0) zoneSet.add(zoneId);
      }
    });
    return Array.from(zoneSet);
  }, [diagnosticContext.active, focusedNodesPool, focusedZonesById, hasFocusSearch, isAdmin, nodeHealthById, normalizedFocusSearchQuery, zones]);

  const hasFocusSearchNoMatch = Boolean(
    isAdmin &&
    diagnosticContext.active &&
    hasFocusSearch &&
    Array.isArray(focusMatchedZoneIds) &&
    focusMatchedZoneIds.length === 0
  );

  const filteredNodes = useMemo(() => {
    if (!diagnosticContext.active) {
      if (!normalizedSimpleSearchQuery) return nodes;
      if (isAdmin) {
        return nodes.filter((item) => {
          const health = nodeHealthById[item?.node_id] || {};
          const zoneId = Number(item?.zone_id);
          const searchableFields = [
            item?.farmer_name,
            item?.farmer_email,
            item?.farmer_phone,
            item?.farm_name,
            item?.zone_name || zones[zoneId] || '',
            item?.name,
            item?.node_id,
            item?.status,
            typeof health?.is_online === 'boolean' ? (health.is_online ? 'en ligne' : 'hors ligne') : '',
            getSensorSearchText(health?.sensor_health),
          ];
          return searchableFields.some((value) =>
            String(value || '').toLowerCase().includes(normalizedSimpleSearchQuery)
          );
        });
      }
      return nodes.filter((item) => {
        const zoneId = Number(item?.zone_id);
        const zoneName = String(item?.zone_name || zones[zoneId] || '').toLowerCase();
        return zoneName.includes(normalizedSimpleSearchQuery);
      });
    }
    if (isAdmin && hasFocusSearch && Array.isArray(focusMatchedZoneIds)) {
      if (!focusMatchedZoneIds.length) return focusedNodesPool;
      return focusedNodesPool.filter((item) => focusMatchedZoneIds.includes(Number(item?.zone_id)));
    }
    if (isAdmin && diagnosticContext.farmerId && Array.isArray(focusedZoneIds)) {
      if (!focusedZoneIds.length) return [];
      return focusedNodesPool;
    }
    if (diagnosticContext.farmId) {
      return nodes.filter((item) => Number(item?.farm_id) === Number(diagnosticContext.farmId));
    }
    if (diagnosticContext.farmerId) {
      return nodes.filter((item) => Number(item?.farmer_id) === Number(diagnosticContext.farmerId));
    }
    if (diagnosticContext.zoneId) {
      return nodes.filter((item) => Number(item?.zone_id) === Number(diagnosticContext.zoneId));
    }
    return nodes;
  }, [diagnosticContext.active, diagnosticContext.farmId, diagnosticContext.farmerId, diagnosticContext.zoneId, focusMatchedZoneIds, focusedNodesPool, focusedZoneIds, hasFocusSearch, isAdmin, nodeHealthById, nodes, normalizedSimpleSearchQuery, zones]);

  const isNodeOnline = useCallback((item) => {
    const health = nodeHealthById[item?.node_id];
    if (health && typeof health.is_online === 'boolean') return health.is_online;
    return String(item?.status || '').toLowerCase() === 'active';
  }, [nodeHealthById]);

  const allAdminFarmCards = useMemo(() => {
    if (!(isAdmin && !diagnosticContext.active)) return [];
    const farmsMap = new Map();
    filteredNodes.forEach((item) => {
      const farmIdRaw = Number(item?.farm_id);
      const farmKey = Number.isInteger(farmIdRaw) && farmIdRaw > 0 ? `farm-${farmIdRaw}` : `farm-unknown-${String(item?.farm_name || '').trim()}`;
      const initialFarmId = Number.isInteger(farmIdRaw) && farmIdRaw > 0 ? farmIdRaw : null;
      const farmName = String(item?.farm_name || '').trim() || 'Ferme non definie';
      const farmerName = String(item?.farmer_name || '').trim() || '--';
      const farmerEmail = String(item?.farmer_email || '').trim() || '--';
      const farmerPhone = String(item?.farmer_phone || '').trim() || '--';
      if (!farmsMap.has(farmKey)) {
        farmsMap.set(farmKey, {
          key: farmKey,
          farmId: initialFarmId,
          farmName,
          farmerName,
          farmerEmail,
          farmerPhone,
          totalNodes: 0,
          onlineNodes: 0,
          offlineNodes: 0,
        });
      }
      const entry = farmsMap.get(farmKey);
      entry.totalNodes += 1;
      if (isNodeOnline(item)) entry.onlineNodes += 1;
      else entry.offlineNodes += 1;
    });

    const farms = Array.from(farmsMap.values()).sort((a, b) => {
      if (b.offlineNodes !== a.offlineNodes) return b.offlineNodes - a.offlineNodes;
      return a.farmName.localeCompare(b.farmName);
    });
    return farms;
  }, [diagnosticContext.active, filteredNodes, isAdmin, isNodeOnline]);

  const adminFarmCards = useMemo(() => {
    if (!(isAdmin && !diagnosticContext.active)) return [];
    if (normalizedSimpleSearchQuery) return allAdminFarmCards;
    if (farmViewMode === 'all') return allAdminFarmCards;
    const onlyIssues = allAdminFarmCards.filter((farm) => farm.offlineNodes > 0);
    return onlyIssues.length ? onlyIssues : allAdminFarmCards;
  }, [allAdminFarmCards, diagnosticContext.active, farmViewMode, isAdmin, normalizedSimpleSearchQuery]);

  const adminIssueFarmsCount = useMemo(
    () => allAdminFarmCards.filter((farm) => farm.offlineNodes > 0).length,
    [allAdminFarmCards]
  );

  const selectedFarmSummary = useMemo(
    () => adminFarmCards.find((farm) => Number(farm?.farmId) === Number(selectedFarmId)) || null,
    [adminFarmCards, selectedFarmId]
  );

  const handleSelectFarm = useCallback((farmId) => {
    setSelectedFarmId(farmId);
    setSelectedZoneId(null);
    setSelected(null);
  }, []);

  useEffect(() => {
    if (!(isAdmin && !diagnosticContext.active)) {
      setSelectedFarmId(null);
      return;
    }
    if (!adminFarmCards.length) {
      setSelectedFarmId(null);
      return;
    }
    const availableFarmIds = new Set(
      adminFarmCards
        .map((farm) => Number(farm.farmId))
        .filter((farmId) => Number.isInteger(farmId) && farmId > 0)
    );
    if (Number.isInteger(Number(selectedFarmId)) && availableFarmIds.has(Number(selectedFarmId))) return;
    const firstFarmWithId = adminFarmCards.find((farm) => Number.isInteger(Number(farm.farmId)) && Number(farm.farmId) > 0);
    setSelectedFarmId(firstFarmWithId?.farmId ?? null);
  }, [adminFarmCards, diagnosticContext.active, isAdmin, selectedFarmId]);

  const adminZoneNameById = useMemo(() => {
    const map = {};
    (adminSummary?.items || []).forEach((item) => {
      const zoneId = Number(item?.zone_id);
      const zoneName = String(item?.zone_name || '').trim();
      if (Number.isInteger(zoneId) && zoneId > 0 && zoneName && !map[zoneId]) {
        map[zoneId] = zoneName;
      }
    });
    return map;
  }, [adminSummary]);

  const normalizedSearchQuery = String(searchQuery || '').trim().toLowerCase();
  const getZoneLabel = useCallback(
    (zoneId) => zones[zoneId] || focusedZonesById[zoneId] || adminZoneNameById[zoneId] || `Zone ${zoneId ?? '--'}`,
    [adminZoneNameById, focusedZonesById, zones]
  );

  const selectedFarmZoneStats = useMemo(() => {
    if (!(isAdmin && !diagnosticContext.active && selectedFarmSummary)) return [];
    const zoneMap = new Map();
    filteredNodes
      .filter((item) => Number(item?.farm_id) === Number(selectedFarmSummary.farmId))
      .forEach((item) => {
        const zoneId = Number(item?.zone_id);
        if (!Number.isInteger(zoneId) || zoneId <= 0) return;
        const zoneName = getZoneLabel(zoneId);
        if (!zoneMap.has(zoneId)) {
          zoneMap.set(zoneId, { zoneId, zoneName, nodesCount: 0, offlineCount: 0 });
        }
        const entry = zoneMap.get(zoneId);
        entry.nodesCount += 1;
        if (!isNodeOnline(item)) entry.offlineCount += 1;
      });
    return Array.from(zoneMap.values()).sort((a, b) => a.zoneName.localeCompare(b.zoneName));
  }, [diagnosticContext.active, filteredNodes, getZoneLabel, isAdmin, isNodeOnline, selectedFarmSummary]);

  const visibleZoneIds = useMemo(() => {
    if (isAdmin) {
      if (!diagnosticContext.active) {
        if (!selectedFarmId) return [];
        const base = filteredNodes
          .filter((item) => Number(item?.farm_id) === Number(selectedFarmId))
          .map((item) => Number(item?.zone_id))
          .filter((value) => Number.isInteger(value) && value > 0);
        return Array.from(new Set(base));
      }
      if (diagnosticContext.active && Array.isArray(focusedZoneIds)) return focusedZoneIds;
      const base = filteredNodes.map((item) => Number(item?.zone_id)).filter((value) => Number.isInteger(value) && value > 0);
      return Array.from(new Set(base));
    }

    const base = filteredNodes.map((item) => Number(item?.zone_id)).filter((value) => Number.isInteger(value) && value > 0);
    if (!normalizedSearchQuery) return Array.from(new Set(base));
    return Array.from(new Set(base.filter((zoneId) => getZoneLabel(zoneId).toLowerCase().includes(normalizedSearchQuery))));
  }, [diagnosticContext.active, filteredNodes, focusedZoneIds, getZoneLabel, isAdmin, normalizedSearchQuery, selectedFarmId]);

  useEffect(() => {
    if (diagnosticContext.active) {
      if (!visibleZoneIds.length) {
        setSelectedZoneId(null);
        return;
      }
      if (selectedZoneId && visibleZoneIds.includes(Number(selectedZoneId))) return;
      if (diagnosticContext.zoneId && visibleZoneIds.includes(Number(diagnosticContext.zoneId))) {
        setSelectedZoneId(diagnosticContext.zoneId);
        return;
      }
      setSelectedZoneId(visibleZoneIds[0]);
      return;
    }
    if (!visibleZoneIds.length) {
      setSelectedZoneId(null);
      return;
    }
    if (selectedZoneId && visibleZoneIds.includes(Number(selectedZoneId))) return;
    setSelectedZoneId(visibleZoneIds[0]);
  }, [diagnosticContext.active, diagnosticContext.zoneId, selectedZoneId, visibleZoneIds]);

  const managedNodes = useMemo(() => {
    if (!selectedZoneId) return [];
    return filteredNodes.filter((item) => Number(item?.zone_id) === Number(selectedZoneId));
  }, [filteredNodes, selectedZoneId]);

  useEffect(() => {
    if (!managedNodes.length) {
      setSelected(null);
      return;
    }
    if (selected && managedNodes.some((item) => item.node_id === selected)) return;
    if (diagnosticContext.active) {
      setSelected(null);
      return;
    }
    setSelected(managedNodes[0].node_id);
  }, [diagnosticContext.active, managedNodes, selected]);

  const node = managedNodes.find((item) => item.node_id === selected) || null;
  const current = selected ? (nodeMetrics[selected] || null) : null;
  const online = managedNodes.filter((item) => {
    const health = nodeHealthById[item.node_id];
    if (health && typeof health.is_online === 'boolean') return health.is_online;
    return item.status === 'active';
  }).length;
  const totalNodesDisplay = isAdmin
    ? (diagnosticContext.active ? managedNodes.length : (adminSummary?.total_nodes ?? nodes.length))
    : managedNodes.length;
  const onlineNodesDisplay = isAdmin
    ? (diagnosticContext.active ? online : (adminSummary?.online_nodes ?? online))
    : online;
  const offlineNodesDisplay = Math.max(totalNodesDisplay - onlineNodesDisplay, 0);
  // JURY-FUNC: Recupere les donnees pour: get last seen text.
  const getLastSeenText = (item) => {
    const health = nodeHealthById[item?.node_id];
    if (health?.last_seen) {
      try {
        return new Date(health.last_seen).toLocaleString('fr-FR');
      } catch {
        return String(health.last_seen);
      }
    }
    const latest = nodeMetrics[item?.node_id];
    if (latest?.timestamp) {
      try {
        return new Date(latest.timestamp).toLocaleString('fr-FR');
      } catch {
        return String(latest.timestamp);
      }
    }
    return 'Aucune';
  };

  const isRequestDiagnostic = Boolean(diagnosticContext.requestId);

  return (
    <div
      style={{
        padding: '22px 22px 30px',
        background: T.bg,
        minHeight: '100vh',
        color: T.text,
        fontFamily: "'Inter','Segoe UI',sans-serif",
        width: '100%',
        maxWidth: 1680,
        margin: '0 auto',
      }}
    >
      <div style={{ marginBottom: 16, display: 'grid', gap: 8 }}>
        <h1 style={{ fontSize: 30, fontWeight: 900, color: T.text, marginBottom: 0, letterSpacing: -0.4, lineHeight: 1.05 }}>
          Cockpit des noeuds ESP32
        </h1>
      </div>

      {isAdmin && !diagnosticContext.active ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 10,
            marginBottom: 14,
          }}
        >
          {[ 
            { label: 'Noeuds totaux', value: totalNodesDisplay, color: '#60A5FA', helper: 'Parc complet' },
            { label: 'Noeuds en ligne', value: onlineNodesDisplay, color: '#4ADE80', helper: 'Disponibles maintenant' },
            { label: 'Noeuds hors ligne', value: offlineNodesDisplay, color: '#F87171', helper: 'A verifier' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              style={{
                borderRadius: 14,
                border: `1px solid ${T.border}`,
                background: 'linear-gradient(180deg, rgba(7,18,13,0.95), rgba(4,10,7,0.95))',
                padding: '13px 14px',
                boxShadow: '0 8px 20px rgba(0,0,0,0.18)',
              }}
            >
              <div style={{ fontSize: 11, color: T.textMuted, textTransform: 'uppercase', letterSpacing: 1 }}>{kpi.label}</div>
              <div style={{ marginTop: 4, fontSize: 30, lineHeight: 1, fontWeight: 900, color: kpi.color }}>{kpi.value}</div>
              <div style={{ marginTop: 6, fontSize: 11, color: T.textMuted }}>{kpi.helper}</div>
            </div>
          ))}
        </div>
      ) : null}

      {isAdmin && !diagnosticContext.active ? (
        <div style={{ marginBottom: 12, border: `1px solid ${T.border}`, background: T.card, borderRadius: 12, padding: 10 }}>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Filtrer par email, telephone ou ferme"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="search"
            name="simple_search"
            style={{
              width: '100%',
              borderRadius: 10,
              border: `1px solid ${T.border}`,
              background: T.inputBg,
              color: T.text,
              padding: '10px 12px',
              fontSize: 13,
            }}
          />
        </div>
      ) : null}

      {isAdmin && diagnosticContext.active && !isRequestDiagnostic ? (
        <div
          style={{
            marginBottom: 12,
            display: 'grid',
            gap: 6,
            maxWidth: 560,
          }}
        >
          <div style={{ fontSize: 10, color: T.muted, letterSpacing: 1.5, fontFamily: 'monospace' }}>FILTRE RAPIDE</div>
          <input
            type="search"
            value={focusSearchQuery}
            onChange={(event) => setFocusSearchQuery(event.target.value)}
            placeholder="Filtrer (zone, noeud, capteur, statut)"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="search"
            style={{
              width: '100%',
              borderRadius: 10,
              border: `1px solid ${T.border}`,
              background: T.inputBg,
              color: T.text,
              padding: '10px 12px',
              fontSize: 13,
            }}
          />
          {hasFocusSearch ? (
            <div style={{ fontSize: 11, color: T.textMuted }}>
              {hasFocusSearchNoMatch
                ? 'Aucune correspondance, affichage normal conserve.'
                : (Array.isArray(focusMatchedZoneIds) ? `${focusMatchedZoneIds.length} zone(s) correspondante(s)` : 'Recherche...')}
            </div>
          ) : (
            <div style={{ fontSize: 11, color: T.textMuted }}>Tapez 2 lettres ou plus pour filtrer.</div>
          )}
        </div>
      ) : null}

      {isAdmin && diagnosticContext.active && (visibleZoneIds.length > 0 || isRequestDiagnostic) ? (
        <div
          style={{
            marginBottom: 16,
            background: 'linear-gradient(180deg, rgba(6,18,13,0.95), rgba(4,11,8,0.98))',
            border: `1px solid ${T.border}`,
            borderRadius: 16,
            padding: '14px 14px 12px',
            display: 'grid',
            gap: 12,
          }}
        >
          {!isRequestDiagnostic ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ fontSize: 10, color: T.muted, letterSpacing: 1.5, fontFamily: 'monospace' }}>CONTEXTE FERME</div>
              <div style={{ color: T.textSub, fontSize: 13 }}>
                {`Agriculteur: ${diagnosticContext.farmer || '--'} | Ferme: ${diagnosticContext.farm || '--'}`}
              </div>
            </div>
          ) : null}
          {visibleZoneIds.length ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {visibleZoneIds.map((zoneId) => (
                <button
                  key={`focus-zone-${zoneId}`}
                  onClick={() => setSelectedZoneId(zoneId)}
                  style={{
                    borderRadius: 999,
                    border: `1px solid ${Number(selectedZoneId) === zoneId ? T.accent : T.border}`,
                    background: Number(selectedZoneId) === zoneId ? 'rgba(201,168,76,0.18)' : 'rgba(4,11,8,0.75)',
                    color: Number(selectedZoneId) === zoneId ? T.accentLight : T.textSub,
                    padding: '7px 12px',
                    fontSize: 12,
                    fontWeight: Number(selectedZoneId) === zoneId ? 700 : 600,
                    cursor: 'pointer',
                    transition: 'all 0.18s ease',
                  }}
                >
                  {getZoneLabel(zoneId)}
                </button>
              ))}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isRequestDiagnostic ? (
              <button
                onClick={() => navigate('/admin/requests')}
                style={{
                  border: '1px solid #22d3ee',
                  background: 'rgba(34,211,238,0.1)',
                  color: '#67e8f9',
                  borderRadius: 10,
                  padding: '8px 12px',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                Retour aux demandes
              </button>
            ) : null}
          </div>

          <div style={{ marginTop: 2, paddingTop: 10, borderTop: `1px solid ${T.border}`, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ fontSize: 11, color: T.muted, letterSpacing: 1.2, fontFamily: 'monospace', textTransform: 'uppercase' }}>
                NOEUDS - {selectedZoneId ? getZoneLabel(selectedZoneId) : 'Aucune zone'}
              </div>
              <div style={{ fontSize: 11, color: T.textMuted }}>{managedNodes.length} noeud(s)</div>
            </div>

            {!managedNodes.length ? (
              <div style={{ padding: '12px 10px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg, color: T.textSub, fontSize: 12 }}>
                Aucun noeud installe pour cette ferme pour le moment.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10, maxHeight: '52vh', overflowY: 'auto', paddingRight: 2 }}>
                {managedNodes.map((item) => {
                  const onlineState = isNodeOnline(item);
                  const batteryText = item.battery_level !== null && item.battery_level !== undefined ? `${item.battery_level}%` : '--';
                  const health = nodeHealthById[item?.node_id] || {};


                  return (
                    <div
                      key={item.node_id}
                      style={{
                        padding: '14px',
                        borderRadius: 14,
                        border: `1px solid ${onlineState ? '#1f4f35' : T.border}`,
                        background: 'linear-gradient(180deg, rgba(8,20,14,0.92), rgba(5,12,9,0.96))',
                        display: 'grid',
                        gap: 10,
                        boxShadow: onlineState ? '0 8px 20px rgba(20, 70, 44, 0.2)' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          <div style={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0, background: onlineState ? '#4ADE80' : '#EF4444', boxShadow: onlineState ? '0 0 10px #4ADE8099' : 'none' }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>{item.name || item.node_id}</div>
                            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>ID: {item.node_id}</div>
                          </div>
                        </div>
                        <div style={{ padding: '5px 11px', borderRadius: 999, fontSize: 11, fontWeight: 700, border: `1px solid ${onlineState ? '#4ADE8030' : '#EF444430'}`, background: onlineState ? '#4ADE8015' : '#EF444415', color: onlineState ? '#4ADE80' : '#F87171' }}>
                          {onlineState ? 'En ligne' : 'Hors ligne'}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                        <div style={{ padding: '10px 11px', borderRadius: 10, border: `1px solid ${T.border}`, background: 'rgba(10,23,15,0.6)' }}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.7 }}>Batterie</div>
                          <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, color: T.text }}>{batteryText}</div>
                        </div>
                        <div style={{ padding: '10px 11px', borderRadius: 10, border: `1px solid ${T.border}`, background: 'rgba(10,23,15,0.6)' }}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.7 }}>Derniere mesure</div>
                          <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, color: T.text }}>{getLastSeenText(item)}</div>
                        </div>
                        <div style={{ padding: '10px 11px', borderRadius: 10, border: `1px solid ${T.border}`, background: 'rgba(10,23,15,0.6)' }}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.7 }}>Zone</div>
                          <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, color: T.text }}>{getZoneLabel(item.zone_id)}</div>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                        {SENSOR_CATALOG.map((sensor) => {
                          const sensorStyle = getSensorDisplay(health?.sensor_health, sensor.key, onlineState);
                          return (
                            <div key={`${item.node_id}-${sensor.name}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 11px', borderRadius: 10, border: `1px solid ${sensorStyle.border}`, background: sensorStyle.bg }}>
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{sensor.name}</div>
                                <div style={{ fontSize: 10, color: T.muted }}>{sensor.function}</div>
                              </div>
                              <span title={sensorStyle.reason || sensorStyle.label} style={{ fontSize: 11, fontWeight: 700, color: sensorStyle.color }}>{sensorStyle.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {isAdmin && !diagnosticContext.active ? (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '14px 14px 12px', display: 'grid', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 11, color: T.textMuted }}>
              {normalizedSimpleSearchQuery
                ? `${adminFarmCards.length} ferme(s) trouvee(s)`
                : `${adminFarmCards.length} ferme(s) affichee(s)`}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => setFarmViewMode('issues')}
                style={{
                  borderRadius: 999,
                  border: `1px solid ${farmViewMode === 'issues' ? T.accent : T.border}`,
                  background: farmViewMode === 'issues' ? 'rgba(201,168,76,0.14)' : 'transparent',
                  color: farmViewMode === 'issues' ? T.accent : T.textSub,
                  padding: '4px 10px',
                  fontSize: 11,
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                En panne ({adminIssueFarmsCount})
              </button>
              <button
                onClick={() => setFarmViewMode('all')}
                style={{
                  borderRadius: 999,
                  border: `1px solid ${farmViewMode === 'all' ? T.accent : T.border}`,
                  background: farmViewMode === 'all' ? 'rgba(201,168,76,0.14)' : 'transparent',
                  color: farmViewMode === 'all' ? T.accent : T.textSub,
                  padding: '4px 10px',
                  fontSize: 11,
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                Toutes les fermes ({allAdminFarmCards.length})
              </button>
            </div>
          </div>
          {!adminFarmCards.length ? (
            <div style={{ padding: '12px 10px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg, color: T.textSub, fontSize: 12 }}>
              Aucune ferme trouvee avec ce filtre.
            </div>
          ) : null}
          {adminFarmCards.length ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8 }}>
              {adminFarmCards.map((farm) => {
                const isActiveFarm = Number(selectedFarmId) === Number(farm.farmId);
                return (
                  <button
                    key={farm.key}
                    onClick={() => handleSelectFarm(farm.farmId)}
                    style={{
                      borderRadius: 10,
                      border: `1px solid ${isActiveFarm ? T.accent : T.border}`,
                      background: isActiveFarm ? 'rgba(201,168,76,0.14)' : 'rgba(5,12,9,0.6)',
                      padding: '9px 10px',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'grid',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: T.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {farm.farmName}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: farm.offlineNodes > 0 ? '#F87171' : '#4ADE80' }}>
                        {farm.offlineNodes} hors ligne
                      </div>
                    </div>
                    <div style={{ fontSize: 12, color: T.textSub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {farm.farmerName}
                    </div>
                    <div style={{ fontSize: 11, color: T.textMuted }}>
                      {farm.onlineNodes}/{farm.totalNodes} en ligne
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: 'grid', gap: 14 }}>
        {!diagnosticContext.active ? (
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(7,18,13,0.95), rgba(4,10,7,0.95))',
              border: `1px solid ${T.border}`,
              borderRadius: 16,
              padding: '14px 14px 14px',
              display: 'grid',
              gap: 10,
            }}
          >
            {!isAdmin ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ fontSize: 10, color: T.muted, letterSpacing: 1.4, fontFamily: 'monospace' }}>RECHERCHE ZONE</div>
                  <div style={{ fontSize: 11, color: T.textMuted }}>{`${visibleZoneIds.length} zone(s)`}</div>
                </div>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Rechercher une zone"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  inputMode="search"
                  name="simple_search"
                  style={{ width: '100%', borderRadius: 10, border: `1px solid ${T.border}`, background: T.inputBg, color: T.text, padding: '10px 12px', fontSize: 13 }}
                />
              </>
            ) : null}

            {isAdmin ? (
              selectedFarmSummary ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 24, fontWeight: 900, color: T.text, letterSpacing: -0.25 }}>
                      {`${selectedFarmSummary.farmerName || '--'} - ${selectedFarmSummary.farmName || '--'}`}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: T.textMuted,
                        border: `1px solid ${T.border}`,
                        borderRadius: 999,
                        padding: '4px 10px',
                        background: 'rgba(255,255,255,0.03)',
                      }}
                    >
                      {`${selectedFarmZoneStats.length} zone(s) | ${selectedFarmSummary.totalNodes} noeud(s)`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {selectedFarmZoneStats.map((zone) => (
                      <button
                        key={zone.zoneId}
                        onClick={() => setSelectedZoneId(zone.zoneId)}
                        style={{
                          borderRadius: 20,
                          border: `1px solid ${Number(selectedZoneId) === Number(zone.zoneId) ? T.accent : T.border}`,
                          background: Number(selectedZoneId) === Number(zone.zoneId) ? 'rgba(201,168,76,0.14)' : 'transparent',
                          color: Number(selectedZoneId) === Number(zone.zoneId) ? T.accent : T.textSub,
                          padding: '6px 11px',
                          fontSize: 11,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <span>{zone.zoneName}</span>
                        <span style={{ color: zone.offlineCount > 0 ? '#F87171' : T.textMuted }}>
                          ({zone.nodesCount})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ padding: '12px 10px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg, color: T.textSub, fontSize: 12 }}>
                  Selectionnez une ferme pour afficher ses zones et ses noeuds.
                </div>
              )
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {visibleZoneIds.map((zoneId) => (
                  <button
                    key={zoneId}
                    onClick={() => setSelectedZoneId(zoneId)}
                    style={{
                      borderRadius: 20,
                      border: `1px solid ${Number(selectedZoneId) === zoneId ? T.accent : T.border}`,
                      background: Number(selectedZoneId) === zoneId ? 'rgba(201,168,76,0.14)' : 'transparent',
                      color: Number(selectedZoneId) === zoneId ? T.accent : T.textSub,
                      padding: '6px 11px',
                      fontSize: 11,
                      cursor: 'pointer',
                    }}
                  >
                    {getZoneLabel(zoneId)}
                  </button>
                ))}
              </div>
            )}

            <div style={{ marginTop: 8, paddingTop: 12, borderTop: `1px solid ${T.border}`, display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ fontSize: 11, color: T.muted, letterSpacing: 1.1, fontFamily: 'monospace' }}>
                  {isAdmin
                    ? `LISTE NOEUDS - ${selectedFarmSummary ? selectedFarmSummary.farmName : 'Aucune ferme'}${selectedZoneId ? ` | ${getZoneLabel(selectedZoneId)}` : ''}`
                    : `LISTE NOEUDS - ${selectedZoneId ? getZoneLabel(selectedZoneId) : 'Aucune zone'}`}
                </div>
                <div style={{ fontSize: 11, color: T.textMuted, fontWeight: 700 }}>{managedNodes.length} noeud(s)</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 12, alignItems: 'start' }}>
                <div style={{ border: `1px solid ${T.border}`, borderRadius: 12, background: 'rgba(5,12,9,0.62)', padding: 10, display: 'grid', gap: 8 }}>
                  <div style={{ fontSize: 12, color: T.textSub, fontWeight: 700 }}>Noeuds disponibles</div>
                  <div style={{ display: 'grid', gap: 8, maxHeight: '44vh', overflowY: 'auto', paddingRight: 2 }}>
                    {!managedNodes.length ? (
                      <div style={{ padding: '12px 10px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg, color: T.textSub, fontSize: 12 }}>
                        {isAdmin ? 'Selectionnez une ferme puis une zone pour afficher ses noeuds.' : 'Selectionnez une zone pour afficher ses noeuds.'}
                      </div>
                    ) : null}
                    {managedNodes.map((item) => {
                      const onlineState = isNodeOnline(item);
                      const batteryText = item.battery_level != null ? `${item.battery_level}%` : '--';
                      return (
                        <button
                          key={item.node_id}
                          onClick={() => setSelected(item.node_id)}
                          style={{
                            padding: '12px 12px',
                            borderRadius: 12,
                            border: `1px solid ${selected === item.node_id ? '#22c55e55' : T.border}`,
                            background: selected === item.node_id ? 'rgba(34,197,94,0.10)' : 'rgba(4,11,8,0.7)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            display: 'grid',
                            gap: 7,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                              <div
                                style={{
                                  width: 9,
                                  height: 9,
                                  borderRadius: '50%',
                                  flexShrink: 0,
                                  background: onlineState ? '#4ADE80' : '#EF4444',
                                  boxShadow: onlineState ? '0 0 7px #4ADE8099' : 'none',
                                }}
                              />
                              <div style={{ minWidth: 0, fontSize: 14, fontWeight: 800, color: T.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {item.name || item.node_id}
                              </div>
                            </div>
                            <div style={{ fontSize: 11, fontWeight: 800, color: onlineState ? '#4ADE80' : '#F87171' }}>
                              {onlineState ? 'En ligne' : 'Hors ligne'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                            <div style={{ fontSize: 11, color: T.textMuted }}>{getZoneLabel(item.zone_id)}</div>
                            <div style={{ fontSize: 11, color: T.textSub }}>{`Batterie: ${batteryText}`}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ border: `1px solid ${T.border}`, borderRadius: 12, background: 'rgba(5,12,9,0.62)', padding: 12, display: 'grid', gap: 10 }}>
                  {node ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 28, fontWeight: 900, color: T.text, lineHeight: 1.05, letterSpacing: -0.3 }}>
                            {node.name || node.node_id}
                          </div>
                          <div style={{ fontSize: 13, color: T.accentL, fontWeight: 700, marginTop: 3 }}>{getZoneLabel(node.zone_id)}</div>
                          {isAdmin ? (
                            <div style={{ fontSize: 12, color: T.textSub, marginTop: 5 }}>
                              {`Agriculteur: ${node?.farmer_name || '--'} | Ferme: ${node?.farm_name || '--'}`}
                            </div>
                          ) : null}
                          <div style={{ fontSize: 12, color: T.muted, marginTop: 3 }}>ID Technique: {node.node_id}</div>
                        </div>
                        <div
                          style={{
                            padding: '6px 14px',
                            borderRadius: 999,
                            border: `1px solid ${isNodeOnline(node) ? '#4ADE8030' : '#EF444430'}`,
                            background: isNodeOnline(node) ? '#4ADE8015' : '#EF444415',
                            color: isNodeOnline(node) ? '#4ADE80' : '#F87171',
                            fontWeight: 800,
                            fontSize: 12,
                          }}
                        >
                          {isNodeOnline(node) ? 'En ligne' : 'Hors ligne'}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                        <div style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg }}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.8 }}>Batterie</div>
                          <div style={{ marginTop: 4, fontSize: 14, fontWeight: 800, color: node.battery_level != null ? '#4ADE80' : T.muted }}>
                            {node.battery_level != null ? `${node.battery_level}%` : '--'}
                          </div>
                        </div>
                        <div style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg }}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.8 }}>Derniere mesure</div>
                          <div style={{ marginTop: 4, fontSize: 14, fontWeight: 800, color: current ? '#4ADE80' : '#F87171' }}>
                            {getLastSeenText(node)}
                          </div>
                        </div>
                        <div style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg }}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.8 }}>Zone</div>
                          <div style={{ marginTop: 4, fontSize: 14, fontWeight: 800, color: T.text }}>{getZoneLabel(node.zone_id)}</div>
                        </div>
                      </div>

                      <div style={{ fontSize: 12, fontWeight: 700, color: T.textSub, marginTop: 2 }}>Etat capteurs</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                        {SENSOR_CATALOG.map((sensor) => {
                          const health = nodeHealthById[node?.node_id] || {};
                          const style = getSensorDisplay(health?.sensor_health, sensor.key, isNodeOnline(node));
                          return (
                            <div
                              key={sensor.name}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '10px 11px',
                                borderRadius: 10,
                                border: `1px solid ${style.border}`,
                                background: style.bg,
                              }}
                            >
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{sensor.name}</div>
                                <div style={{ fontSize: 10, color: T.muted }}>{sensor.function}</div>
                              </div>
                              <span title={style.reason || style.label} style={{ fontSize: 11, fontWeight: 700, color: style.color }}>{style.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div style={{ border: `1px solid ${T.border}`, borderRadius: 12, padding: '14px 16px', color: T.textSub, fontSize: 13, background: 'rgba(5,12,9,0.45)' }}>
                      Selectionnez un noeud a gauche pour afficher le diagnostic technique detaille.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}




