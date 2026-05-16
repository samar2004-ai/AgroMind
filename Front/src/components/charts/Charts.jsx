/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\charts\Charts.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  ComposedChart,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from "recharts";
import { useState } from "react";
import { airLabel } from "../../utils/sensorHelpers";
import AlertRow from "../ui/AlertRow";

const TS = { background: "#0e1a0b", border: "1px solid #1e293b", borderRadius: 8, fontSize: 11 };

//  Wrapper carte graphique 
// JURY-FUNC: Orchestre la logique metier pour: chart card.
function ChartCard({ title, subtitle, height = 170, children }) {
  return (
    <div style={{ background: "#0e1a0b", border: "1px solid #0f2040", borderRadius: 14, padding: "14px 14px 8px" }}>
      <div style={{ marginBottom: 10 }}>
        <div style={{ fontWeight: 600, fontSize: 13, color: "#ecfdf5" }}>{title}</div>
        {subtitle && <div style={{ fontSize: 10, color: "#4b6b3e", marginTop: 2 }}>{subtitle}</div>}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

// 
//  GRAPHIQUE TEMPRATURE + HUMIDIT AIR
// 
// JURY-FUNC: Orchestre la logique metier pour: temp hum chart.
export function TempHumChart({ history }) {
  return (
    <ChartCard title=" Temprature & Humidit Air" subtitle="Dernires 40 mesures">
      <LineChart data={history} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#243b1e" />
        <XAxis dataKey="time" tick={{ fill: "#4b6b3e", fontSize: 9 }} interval={9} />
        <YAxis tick={{ fill: "#4b6b3e", fontSize: 9 }} />
        <Tooltip contentStyle={TS} labelStyle={{ color: "#86efac" }} />
        <Line type="monotone" dataKey="temperature"  stroke="#f97316" strokeWidth={2} dot={false} name="Temp C"    isAnimationActive={false} />
        <Line type="monotone" dataKey="humiditeAir"  stroke="#06b6d4" strokeWidth={2} dot={false} name="Hum. Air %" isAnimationActive={false} />
      </LineChart>
    </ChartCard>
  );
}

// 
//  GRAPHIQUE HUMIDIT SOL
// 
// JURY-FUNC: Orchestre la logique metier pour: soil chart.
export function SoilChart({ history }) {
  return (
    <ChartCard title=" Humidit du Sol" subtitle="Seuil critique : 30%">
      <AreaChart data={history} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id="soilGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="#4ade80" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#4ade80" stopOpacity={0}   />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#243b1e" />
        <XAxis dataKey="time" tick={{ fill: "#4b6b3e", fontSize: 9 }} interval={9} />
        <YAxis domain={[0, 100]} tick={{ fill: "#4b6b3e", fontSize: 9 }} />
        <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="4 3" label={{ value: " Seuil", fill: "#ef4444", fontSize: 9 }} />
        <Tooltip contentStyle={TS} labelStyle={{ color: "#86efac" }} />
        <Area type="monotone" dataKey="humiditeSol" stroke="#4ade80" strokeWidth={2} fill="url(#soilGrad)" name="Hum. Sol %" isAnimationActive={false} />
      </AreaChart>
    </ChartCard>
  );
}

// 
//  GRAPHIQUE QUALIT AIR
// 
// JURY-FUNC: Orchestre la logique metier pour: air chart.
export function AirChart({ history }) {
  const last15 = history.slice(-15);
  const latest  = history[history.length - 1];
  const air     = airLabel(latest?.qualiteAir ?? 400);

  return (
    <ChartCard title=" Qualit Air (MQ135)" subtitle="Seuil alerte : 700 ppm">
      <BarChart data={last15} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#243b1e" />
        <XAxis dataKey="time" tick={{ fill: "#4b6b3e", fontSize: 9 }} interval={4} />
        <YAxis domain={[0, 1023]} tick={{ fill: "#4b6b3e", fontSize: 9 }} />
        <ReferenceLine y={700} stroke="#ef4444" strokeDasharray="4 3" label={{ value: "Danger", fill: "#ef4444", fontSize: 9 }} />
        <Tooltip contentStyle={TS} labelStyle={{ color: "#86efac" }} />
        <Bar dataKey="qualiteAir" fill={air.color} radius={[4, 4, 0, 0]} name="Qualit air" isAnimationActive={false} />
      </BarChart>
    </ChartCard>
  );
}

// 
//  GRAPHIQUE MULTI-AXES
//  Cls history : temperature, humiditeAir, qualiteAir,
//                 luminosite, humiditeSol, soilTemperature, soilEC
// 

// Config capteurs  cls alignes sur useLiveData
const SENSORS = [
  { key: "temperature",    label: "Temp Air",    unit: "C",    source: "DHT22",  color: "#f97316", yAxis: "yDeg"  },
  { key: "humiditeAir",    label: "Hum Air",     unit: "%",     source: "DHT22",  color: "#38bdf8", yAxis: "yPct"  },
  { key: "qualiteAir",     label: "CO / Air",   unit: "ppm",   source: "MQ135",  color: "#c084fc", yAxis: "yPpm"  },
  { key: "luminosite",     label: "Luminosit",  unit: "lux",   source: "BH1750", color: "#facc15", yAxis: "yLux"  },
  { key: "humiditeSol",    label: "Hum Sol",     unit: "%",     source: "Sol",    color: "#4ade80", yAxis: "yPct"  },
  { key: "soilTemperature",label: "Temp Sol",    unit: "C",    source: "Sol",    color: "#fb923c", yAxis: "yDeg"  },
  { key: "soilEC",         label: "EC Sol",      unit: "mS/cm", source: "Sol",    color: "#2dd4bf", yAxis: "yEc"   },
];

// JURY-FUNC: Orchestre la logique metier pour: multi tooltip.
function MultiTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "rgba(8,18,10,0.97)", border: "1px solid #1e3a1e",
      borderRadius: 10, padding: "10px 14px", fontSize: 11,
      color: "#c8e0b8", backdropFilter: "blur(10px)", minWidth: 165,
    }}>
      <div style={{ color: "#5a8a5a", marginBottom: 6, fontWeight: 700 }}>{label}</div>
      {payload.map((p) => {
        const s = SENSORS.find((s) => s.key === p.dataKey);
        if (p.value == null) return null;
        return (
          <div key={p.dataKey} style={{ display: "flex", justifyContent: "space-between", gap: 14, marginBottom: 2 }}>
            <span style={{ color: p.color }}> {s?.label ?? p.dataKey}</span>
            <span style={{ fontWeight: 700, color: p.color }}>
              {Number(p.value).toFixed(1)} {s?.unit}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// JURY-FUNC: Orchestre la logique metier pour: multi axis chart.
export function MultiAxisChart({ history }) {
  const [hidden, setHidden] = useState(new Set());
  // JURY-FUNC: Orchestre la logique metier pour: toggle.
  const toggle = (key) =>
    setHidden((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const data = history.slice(-40);
  const hasData = data.length > 0;

  return (
    <div style={{
      background: "#0e1a0b", border: "1px solid #0f2040",
      borderRadius: 14, padding: "14px 14px 10px",
      display: "flex", flexDirection: "column", height: "100%", boxSizing: "border-box",
    }}>
      {/* Header */}
      <div style={{ marginBottom: 8, flexShrink: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 13, color: "#ecfdf5" }}> Capteurs multi-axes</div>
        <div style={{ fontSize: 10, color: "#4b6b3e", marginTop: 2 }}>
          Cliquer sur un capteur pour afficher / masquer
        </div>
      </div>

      {/* Boutons toggle */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 10, flexShrink: 0 }}>
        {SENSORS.map((s) => {
          const off = hidden.has(s.key);
          return (
            <button key={s.key} onClick={() => toggle(s.key)} style={{
              display: "flex", alignItems: "center", gap: 4,
              padding: "2px 9px", borderRadius: 20, cursor: "pointer",
              border: `1px solid ${off ? "#1e3a1e" : s.color + "55"}`,
              background: off ? "transparent" : s.color + "14",
              color: off ? "#2e522e" : s.color,
              fontSize: 10, fontWeight: 600, opacity: off ? 0.4 : 1,
              transition: "all .15s",
            }}>
              <span style={{
                display: "inline-block", width: 14, height: 2,
                borderRadius: 2, background: off ? "#2a4a2a" : s.color,
              }} />
              {s.label}
              <span style={{ opacity: .6, fontSize: 9 }}>({s.source})</span>
            </button>
          );
        })}
      </div>

      {/* Graphique */}
      <div style={{ flex: 1, minHeight: 0 }}>
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 4, right: 110, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#243b1e" />

              <XAxis dataKey="time"
                tick={{ fill: "#4b6b3e", fontSize: 9 }} tickLine={false}
                axisLine={{ stroke: "#1a3a1a" }} interval={Math.floor(data.length / 5)} />

              {/* Y gauche  C */}
              <YAxis yAxisId="yDeg" orientation="left" domain={[0, 60]} unit="C"
                tick={{ fill: "#f9731699", fontSize: 9 }} tickLine={false} axisLine={false} width={38} />

              {/* Y gauche  % (2me axe gauche) */}
              <YAxis yAxisId="yPct" orientation="left" domain={[0, 100]} unit="%"
                tick={{ fill: "#38bdf899", fontSize: 9 }} tickLine={false} axisLine={false} width={30} />

              {/* Y droite  ppm */}
              <YAxis yAxisId="yPpm" orientation="right" domain={[300, 1023]} unit="ppm"
                tick={{ fill: "#c084fc99", fontSize: 9 }} tickLine={false} axisLine={false} width={44} />

              {/* Y droite  lux */}
              <YAxis yAxisId="yLux" orientation="right" domain={[0, 100000]}
                tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                tick={{ fill: "#facc1599", fontSize: 9 }} tickLine={false} axisLine={false} width={36} />

              {/* Y droite  mS/cm */}
              <YAxis yAxisId="yEc" orientation="right" domain={[0, 5]} unit="mS"
                tick={{ fill: "#2dd4bf99", fontSize: 9 }} tickLine={false} axisLine={false} width={34} />

              <Tooltip content={<MultiTooltip />} cursor={{ stroke: "#4ade8018", strokeWidth: 1 }} />

              {SENSORS.map((s) =>
                !hidden.has(s.key) ? (
                  <Line key={s.key} yAxisId={s.yAxis} type="monotone" dataKey={s.key}
                    stroke={s.color} strokeWidth={2} dot={false}
                    activeDot={{ r: 4, strokeWidth: 0, fill: s.color }}
                    connectNulls isAnimationActive={false}
                  />
                ) : null
              )}
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div style={{
            height: "100%", display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", color: "#3a6a3a", gap: 8,
          }}>
            <span style={{ fontSize: 26 }}></span>
            <span style={{ fontSize: 12 }}>En attente des donnes ESP32</span>
          </div>
        )}
      </div>
    </div>
  );
}

// 
//  PANEL ALERTES
// 
// JURY-FUNC: Orchestre la logique metier pour: alerts panel.
export function AlertsPanel({ alerts, onClear }) {
  return (
    <div style={{
      background: "#0e1a0b", border: "1px solid #0f2040",
      borderRadius: 14, padding: "14px",
      display: "flex", flexDirection: "column", gap: 7,
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}> Alertes rcentes</div>
        <div style={{ display: "flex", gap: 5 }}>
          {[{ t: "danger", c: "#ef4444" }, { t: "warning", c: "#f59e0b" }, { t: "success", c: "#4ade80" }].map((x) => (
            <span key={x.t} style={{
              fontSize: 9, padding: "1px 6px", borderRadius: 20,
              background: `${x.c}18`, color: x.c, border: `1px solid ${x.c}28`,
            }}>
              {alerts.filter((a) => a.type === x.t).length}
            </span>
          ))}
          <button onClick={onClear} style={{
            background: "none", border: "1px solid #1e293b",
            color: "#4b6b3e", borderRadius: 20,
            padding: "1px 7px", cursor: "pointer", fontSize: 9,
          }}>Effacer</button>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5, overflowY: "auto", maxHeight: 185 }}>
        {alerts.length === 0
          ? <div style={{ color: "#4b6b3e", textAlign: "center", padding: "20px 0", fontSize: 12 }}>Aucune alerte </div>
          : alerts.slice(0, 8).map((a) => <AlertRow key={a.id} {...a} />)
        }
      </div>
    </div>
  );
}

// 
//  MINI SPARKLINE (COURBE SANS AXES)
// 
// JURY-FUNC: Orchestre la logique metier pour: mini sparkline.
export function MiniSparkline({ data, dataKey, color, height = 30 }) {
  if (!data || data.length === 0) return <div style={{ height, width: "100%" }} />;
  const gradientId = `grad-${dataKey}-${Math.random().toString(36).substr(2, 5)}`;
  // Ensure we don't start from 0 if it's a large value, making trends visible
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.4} />
            <stop offset="100%" stopColor={color} stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
          baseValue="dataMin"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// 
//  VRAIE COURBE DTAILLE (AVEC AXES ET GRILLES)
// 
// JURY-FUNC: Orchestre la logique metier pour: real time curve.
export function RealTimeCurve({ data, dataKey, color, height = "100%" }) {
  if (!data || data.length === 0) return <div style={{ height, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.2)" }}>En attente de donnes...</div>;
  const gradientId = `grad-real-${dataKey}-${Math.random().toString(36).substr(2, 5)}`;
  
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.7} />
            <stop offset="100%" stopColor={color} stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
        <XAxis dataKey="time" stroke="rgba(255,255,255,0.3)" fontSize={10} tickMargin={8} minTickGap={30} />
        <YAxis stroke="rgba(255,255,255,0.3)" fontSize={10} tickFormatter={(val) => Math.round(val)} domain={['auto', 'auto']} />
        <Tooltip
          contentStyle={{ backgroundColor: "rgba(10,20,13,0.95)", borderColor: "rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 13, color: "#fff", boxShadow: "0 4px 12px rgba(0,0,0,0.5)" }}
          itemStyle={{ color: color, fontWeight: "bold" }}
          labelStyle={{ color: "rgba(255,255,255,0.6)", marginBottom: 4 }}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={3}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// 
//  COURBE MIXTE (PLUSIEURS LIGNES SUR LE MME AXE)
// 
// JURY-FUNC: Orchestre la logique metier pour: multi line curve.
export function MultiLineCurve({ data, lines, height = "100%" }) {
  if (!data || data.length === 0) return <div style={{ height, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.2)" }}>En attente de donnes...</div>;
  const hasRightAxis = lines.some((line) => line.yAxis === 'right');

  // JURY-FUNC: Transforme/formate les donnees pour: format tick.
  const formatTick = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return '--';
    if (Math.abs(num) >= 1000) return Math.round(num).toString();
    return Number(num.toFixed(1)).toString();
  };
  
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
        <defs>
          {lines.map((line, idx) => {
            const gradientId = `grad-multi-${line.dataKey}-${idx}`;
            return (
              <linearGradient key={idx} id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={line.color} stopOpacity={0.4} />
                <stop offset="100%" stopColor={line.color} stopOpacity={0.0} />
              </linearGradient>
            );
          })}
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
        <XAxis dataKey="time" stroke="rgba(255,255,255,0.3)" fontSize={10} tickMargin={8} minTickGap={30} />
        <YAxis yAxisId="left" stroke="rgba(255,255,255,0.3)" fontSize={10} tickFormatter={formatTick} domain={['auto', 'auto']} />
        {hasRightAxis ? (
          <YAxis yAxisId="right" orientation="right" stroke="rgba(255,255,255,0.3)" fontSize={10} tickFormatter={formatTick} domain={['auto', 'auto']} />
        ) : null}
        
        <Tooltip
          contentStyle={{ backgroundColor: "rgba(10,20,13,0.95)", borderColor: "rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 13, color: "#fff", boxShadow: "0 4px 12px rgba(0,0,0,0.5)" }}
          labelStyle={{ color: "rgba(255,255,255,0.6)", marginBottom: 4 }}
          formatter={(value, name, props) => {
            const line = lines.find((l) => l.dataKey === props?.dataKey);
            const num = Number(value);
            if (!Number.isFinite(num)) return ['--', name];
            const digits = Math.abs(num) >= 100 ? 0 : 1;
            return [`${num.toFixed(digits)} ${line?.unit || ''}`.trim(), line?.label || name];
          }}
        />
        
        {lines.map((line, idx) => {
          const gradientId = `grad-multi-${line.dataKey}-${idx}`;
          return (
            <Area
              key={idx}
              yAxisId={line.yAxis === 'right' ? 'right' : 'left'}
              type="monotone"
              dataKey={line.dataKey}
              name={line.label || line.dataKey}
              stroke={line.color}
              strokeWidth={3}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
            />
          );
        })}
      </AreaChart>
    </ResponsiveContainer>
  );
}



