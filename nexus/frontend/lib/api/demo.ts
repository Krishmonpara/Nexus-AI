/**
 * Demo mode — serves the entire app from baked-in fixtures so the frontend
 * works as a fully populated, no-login public demo with zero backend.
 *
 * Enabled by default; set NEXT_PUBLIC_DEMO_MODE="false" (as docker-compose does)
 * to talk to a real backend instead. Data mirrors the seeded backend; the
 * time-series, KPIs and forecasts are generated at runtime so charts look live.
 */
import type { ApiResponse } from "./client";

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";

export const DEMO_USER = {
  id: 1,
  email: "admin@nexus.io",
  full_name: "NEXUS Admin",
  role: "admin",
};

// ───────────────────────── Static fixtures (real seeded data) ─────────────────────────

const PLANTS = [
  { id: 1, name: "Lakeview Manufacturing Plant", industry_type: "manufacturing", location: "Cleveland, OH", timezone: "America/New_York", created_at: "2026-04-09T06:01:22.121150Z" },
  { id: 2, name: "Coastal Wind Farm", industry_type: "energy", location: "San Luis Obispo, CA", timezone: "America/Los_Angeles", created_at: "2026-04-09T06:01:22.121150Z" },
];

const ASSETS = [
  { id: 1, plant_id: 1, name: "Turbine A1", asset_type: "turbine", model_number: "GE-T500", health_score: 94.2, status: "operational", location_x: 80, location_y: 120 },
  { id: 2, plant_id: 1, name: "Turbine A2", asset_type: "turbine", model_number: "GE-T500", health_score: 87.5, status: "operational", location_x: 160, location_y: 120 },
  { id: 3, plant_id: 1, name: "Compressor B1", asset_type: "compressor", model_number: "Siemens-C200", health_score: 72.1, status: "degraded", location_x: 240, location_y: 120 },
  { id: 4, plant_id: 1, name: "Compressor B2", asset_type: "compressor", model_number: "Siemens-C200", health_score: 96.4, status: "operational", location_x: 320, location_y: 120 },
  { id: 5, plant_id: 1, name: "Motor M1", asset_type: "motor", model_number: "ABB-M800", health_score: 88.9, status: "operational", location_x: 80, location_y: 240 },
  { id: 6, plant_id: 1, name: "Motor M2", asset_type: "motor", model_number: "ABB-M800", health_score: 34.2, status: "fault", location_x: 160, location_y: 240 },
  { id: 7, plant_id: 1, name: "Pump P1", asset_type: "pump", model_number: "Grundfos-X9", health_score: 92.3, status: "operational", location_x: 240, location_y: 240 },
  { id: 8, plant_id: 1, name: "Pump P2", asset_type: "pump", model_number: "Grundfos-X9", health_score: 78.4, status: "operational", location_x: 320, location_y: 240 },
  { id: 9, plant_id: 2, name: "Wind Turbine W1", asset_type: "turbine", model_number: "Vestas-V150", health_score: 91.7, status: "operational", location_x: 80, location_y: 120 },
  { id: 10, plant_id: 2, name: "Wind Turbine W2", asset_type: "turbine", model_number: "Vestas-V150", health_score: 85.0, status: "operational", location_x: 160, location_y: 120 },
  { id: 11, plant_id: 2, name: "Wind Turbine W3", asset_type: "turbine", model_number: "Vestas-V150", health_score: 69.3, status: "degraded", location_x: 240, location_y: 120 },
  { id: 12, plant_id: 2, name: "Wind Turbine W4", asset_type: "turbine", model_number: "Vestas-V150", health_score: 97.1, status: "operational", location_x: 320, location_y: 120 },
  { id: 13, plant_id: 2, name: "Generator G1", asset_type: "generator", model_number: "ABB-G2000", health_score: 93.5, status: "operational", location_x: 80, location_y: 240 },
  { id: 14, plant_id: 2, name: "Generator G2", asset_type: "generator", model_number: "ABB-G2000", health_score: 45.8, status: "fault", location_x: 160, location_y: 240 },
  { id: 15, plant_id: 2, name: "Substation S1", asset_type: "substation", model_number: "Siemens-SS1", health_score: 89.2, status: "operational", location_x: 240, location_y: 240 },
  { id: 16, plant_id: 2, name: "Substation S2", asset_type: "substation", model_number: "Siemens-SS1", health_score: 95.6, status: "operational", location_x: 320, location_y: 240 },
];

// Alert timestamps are re-based to "recent" at load so the feed always looks fresh.
const NOW = Date.now();
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const ALERTS_RAW = [
  { id: 3, asset_id: 3, sensor_id: 3, severity: "P3", title: "Power output dip observed", message: "Output dropped 8% below baseline", status: "open", h: 2 },
  { id: 14, asset_id: 14, sensor_id: 14, severity: "P2", title: "Pressure oscillation detected", message: "Discharge pressure unstable", status: "open", h: 6 },
  { id: 11, asset_id: 11, sensor_id: 11, severity: "P1", title: "Critical vibration anomaly detected", message: "Vibration exceeded 18 mm/s for 45s", status: "open", h: 9 },
  { id: 6, asset_id: 6, sensor_id: 6, severity: "P1", title: "Critical vibration anomaly detected", message: "Vibration exceeded 18 mm/s for 45s", status: "open", h: 11 },
  { id: 15, asset_id: 15, sensor_id: 15, severity: "P4", title: "Routine inspection recommended", message: "Maintenance window due", status: "open", h: 16 },
  { id: 9, asset_id: 9, sensor_id: 9, severity: "P2", title: "Pressure oscillation detected", message: "Discharge pressure unstable", status: "open", h: 20 },
  { id: 2, asset_id: 2, sensor_id: 2, severity: "P2", title: "Bearing temperature rising", message: "Temperature trending up over 30 min", status: "open", h: 27 },
  { id: 8, asset_id: 8, sensor_id: 8, severity: "P3", title: "Power output dip observed", message: "Output dropped 8% below baseline", status: "open", h: 33 },
  { id: 12, asset_id: 12, sensor_id: 12, severity: "P2", title: "Bearing temperature rising", message: "Temperature trending up over 30 min", status: "open", h: 41 },
  { id: 5, asset_id: 5, sensor_id: 5, severity: "P4", title: "Routine inspection recommended", message: "Maintenance window due", status: "open", h: 49 },
  { id: 16, asset_id: 16, sensor_id: 16, severity: "P1", title: "Critical vibration anomaly detected", message: "Vibration exceeded 18 mm/s for 45s", status: "resolved", h: 28 },
  { id: 7, asset_id: 7, sensor_id: 7, severity: "P2", title: "Bearing temperature rising", message: "Temperature trending up over 30 min", status: "resolved", h: 31 },
  { id: 1, asset_id: 1, sensor_id: 1, severity: "P1", title: "Critical vibration anomaly detected", message: "Vibration exceeded 18 mm/s for 45s", status: "resolved", h: 34 },
  { id: 10, asset_id: 10, sensor_id: 10, severity: "P4", title: "Routine inspection recommended", message: "Maintenance window due", status: "resolved", h: 38 },
  { id: 4, asset_id: 4, sensor_id: 4, severity: "P2", title: "Pressure oscillation detected", message: "Discharge pressure unstable", status: "resolved", h: 44 },
  { id: 13, asset_id: 13, sensor_id: 13, severity: "P3", title: "Power output dip observed", message: "Output dropped 8% below baseline", status: "resolved", h: 52 },
];
const ALERTS = ALERTS_RAW.map((a) => ({
  id: a.id, asset_id: a.asset_id, sensor_id: a.sensor_id, model_id: null,
  severity: a.severity, title: a.title, message: a.message, status: a.status,
  created_at: hoursAgo(a.h), resolved_at: a.status === "resolved" ? hoursAgo(Math.max(0, a.h - 6)) : null,
}));

const xgbExp = (id: number, name: string, type: string, d: number) => ({
  id, name, model_type: type, status: "complete",
  started_at: hoursAgo(d), finished_at: hoursAgo(d), hyperparams_json: {}, created_at: hoursAgo(d),
});
const FEATURE_NAMES = ["rms", "kurtosis", "peak_to_peak", "crest_factor", "spectral_centroid", "band_energy", "skewness", "zero_crossing"];
const MODELS = [
  { id: 2, experiment_id: 2, version: "v2", artifact_path: "/artifacts/lakeview-anomaly/v2/model.pkl",
    metrics_json: { accuracy: 0.948, precision: 0.961, recall: 0.944, f1: 0.961, roc_auc: 0.972, confusion_matrix: [[118, 4], [5, 91]], feature_importances: [0.24, 0.19, 0.14, 0.12, 0.1, 0.08, 0.07, 0.06], feature_names: FEATURE_NAMES },
    is_deployed: true, deployed_at: hoursAgo(30), experiment: xgbExp(2, "Lakeview — Anomaly Detector", "isolation_forest", 30) },
  { id: 1, experiment_id: 1, version: "v1", artifact_path: "/artifacts/coastal-anomaly/v1/model.pkl",
    metrics_json: { accuracy: 0.903, precision: 0.911, recall: 0.897, f1: 0.903, roc_auc: 0.941, confusion_matrix: [[109, 8], [7, 84]], feature_importances: [0.21, 0.18, 0.16, 0.11, 0.1, 0.09, 0.08, 0.07], feature_names: FEATURE_NAMES },
    is_deployed: true, deployed_at: hoursAgo(48), experiment: xgbExp(1, "Coastal — Anomaly Detector", "isolation_forest", 48) },
  { id: 6, experiment_id: 6, version: "v1", artifact_path: "/artifacts/anomaly-detector-v1/v1/model.pkl",
    metrics_json: { accuracy: 0.857, precision: 0.932, recall: 0.905, f1: 0.899, roc_auc: 0.879, confusion_matrix: [[114, 5], [9, 86]], feature_importances: [0.22, 0.17, 0.15, 0.12, 0.11, 0.09, 0.08, 0.06], feature_names: FEATURE_NAMES },
    is_deployed: false, deployed_at: null, experiment: xgbExp(6, "anomaly-detector-v1", "xgboost", 50) },
  { id: 5, experiment_id: 5, version: "v1", artifact_path: "/artifacts/anomaly-detector-v1/v1/model.pkl",
    metrics_json: { accuracy: 0.932, precision: 0.881, recall: 0.833, f1: 0.899, roc_auc: 0.885, confusion_matrix: [[98, 8], [9, 104]], feature_importances: [0.2, 0.18, 0.14, 0.13, 0.1, 0.09, 0.08, 0.08], feature_names: FEATURE_NAMES },
    is_deployed: false, deployed_at: null, experiment: xgbExp(5, "anomaly-detector-v1", "xgboost", 51) },
  { id: 4, experiment_id: 4, version: "v1", artifact_path: "/artifacts/anomaly-detector-v1/v1/model.pkl",
    metrics_json: { accuracy: 0.843, precision: 0.8, recall: 0.8, f1: 0.85, roc_auc: 0.946, confusion_matrix: [[111, 8], [10, 118]], feature_importances: [0.19, 0.17, 0.15, 0.12, 0.11, 0.1, 0.09, 0.07], feature_names: FEATURE_NAMES },
    is_deployed: false, deployed_at: null, experiment: xgbExp(4, "anomaly-detector-v1", "xgboost", 70) },
  { id: 3, experiment_id: 3, version: "v1", artifact_path: "/artifacts/anomaly-detector-v1/v1/model.pkl",
    metrics_json: { accuracy: 0.885, precision: 0.866, recall: 0.87, f1: 0.877, roc_auc: 0.928, confusion_matrix: [[102, 5], [2, 97]], feature_importances: [0.23, 0.16, 0.14, 0.12, 0.11, 0.1, 0.08, 0.06], feature_names: FEATURE_NAMES },
    is_deployed: false, deployed_at: null, experiment: xgbExp(3, "anomaly-detector-v1", "random_forest", 96) },
];

// Sensor templates per asset type — 4 sensors each, ids = (assetId-1)*4 + n
const SENSOR_TEMPLATES: Record<string, { name: string; signal_type: string; unit: string; rate: number; min: number; max: number }[]> = {
  turbine:    [ { name: "Vibration X", signal_type: "vibration", unit: "mm/s", rate: 10, min: 0, max: 20 }, { name: "Vibration Y", signal_type: "vibration", unit: "mm/s", rate: 10, min: 0, max: 20 }, { name: "Bearing Temp", signal_type: "temperature", unit: "degC", rate: 1, min: 20, max: 120 }, { name: "Rotor Speed", signal_type: "rpm", unit: "rpm", rate: 1, min: 0, max: 3600 } ],
  compressor: [ { name: "Discharge Pressure", signal_type: "pressure", unit: "bar", rate: 5, min: 0, max: 40 }, { name: "Suction Pressure", signal_type: "pressure", unit: "bar", rate: 5, min: 0, max: 20 }, { name: "Bearing Temp", signal_type: "temperature", unit: "degC", rate: 1, min: 20, max: 120 }, { name: "Vibration", signal_type: "vibration", unit: "mm/s", rate: 10, min: 0, max: 20 } ],
  motor:      [ { name: "Current", signal_type: "current", unit: "A", rate: 10, min: 0, max: 200 }, { name: "Winding Temp", signal_type: "temperature", unit: "degC", rate: 1, min: 20, max: 160 }, { name: "Vibration", signal_type: "vibration", unit: "mm/s", rate: 10, min: 0, max: 20 }, { name: "Speed", signal_type: "rpm", unit: "rpm", rate: 1, min: 0, max: 3000 } ],
  pump:       [ { name: "Flow Rate", signal_type: "flow", unit: "m3/h", rate: 5, min: 0, max: 500 }, { name: "Discharge Pressure", signal_type: "pressure", unit: "bar", rate: 5, min: 0, max: 30 }, { name: "Bearing Temp", signal_type: "temperature", unit: "degC", rate: 1, min: 20, max: 120 }, { name: "Vibration", signal_type: "vibration", unit: "mm/s", rate: 10, min: 0, max: 20 } ],
  generator:  [ { name: "Output Power", signal_type: "power", unit: "MW", rate: 5, min: 0, max: 5 }, { name: "Stator Temp", signal_type: "temperature", unit: "degC", rate: 1, min: 20, max: 150 }, { name: "Vibration", signal_type: "vibration", unit: "mm/s", rate: 10, min: 0, max: 20 }, { name: "Frequency", signal_type: "frequency", unit: "Hz", rate: 1, min: 49, max: 51 } ],
  substation: [ { name: "Load", signal_type: "power", unit: "MW", rate: 5, min: 0, max: 50 }, { name: "Transformer Temp", signal_type: "temperature", unit: "degC", rate: 1, min: 20, max: 110 }, { name: "Voltage", signal_type: "voltage", unit: "kV", rate: 1, min: 220, max: 240 }, { name: "Current", signal_type: "current", unit: "A", rate: 10, min: 0, max: 800 } ],
};

function sensorsForAsset(assetId: number) {
  const asset = ASSETS.find((a) => a.id === assetId);
  const tpl = SENSOR_TEMPLATES[asset?.asset_type ?? "turbine"] ?? SENSOR_TEMPLATES.turbine;
  return tpl.map((t, i) => ({
    id: (assetId - 1) * 4 + i + 1, asset_id: assetId, name: t.name,
    signal_type: t.signal_type, unit: t.unit, sample_rate_hz: t.rate,
    min_val: t.min, max_val: t.max, is_active: true,
  }));
}
function sensorById(sensorId: number) {
  const assetId = Math.floor((sensorId - 1) / 4) + 1;
  return sensorsForAsset(assetId).find((s) => s.id === sensorId) ?? sensorsForAsset(1)[0];
}

// ───────────────────────── Runtime generators ─────────────────────────

// Deterministic pseudo-random so a sensor always looks the same across renders.
function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function baselineFor(signal: string) {
  switch (signal) {
    case "vibration": return { base: 4.5, amp: 1.4, noise: 0.6 };
    case "temperature": return { base: 68, amp: 7, noise: 1.6 };
    case "rpm": return { base: 1820, amp: 140, noise: 30 };
    case "pressure": return { base: 12, amp: 2.4, noise: 0.5 };
    case "current": return { base: 96, amp: 14, noise: 3 };
    case "flow": return { base: 320, amp: 36, noise: 8 };
    case "power": return { base: 3.1, amp: 0.5, noise: 0.12 };
    case "frequency": return { base: 50, amp: 0.06, noise: 0.02 };
    case "voltage": return { base: 231, amp: 1.6, noise: 0.5 };
    default: return { base: 50, amp: 8, noise: 2 };
  }
}

function genSeries(sensorId: number, count = 120, stepMs = 60_000) {
  const s = sensorById(sensorId);
  const { base, amp, noise } = baselineFor(s.signal_type);
  const r = rng(sensorId * 7919 + 13);
  const end = Date.now();
  const points: { t: string; v: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const t = end - i * stepMs;
    const phase = (t / 1000) * 0.02 + sensorId;
    let v = base + amp * Math.sin(phase) + amp * 0.4 * Math.sin(phase * 2.7) + (r() - 0.5) * 2 * noise;
    // occasional anomaly spike for degraded/faulted assets
    const asset = ASSETS.find((a) => a.id === Math.floor((sensorId - 1) / 4) + 1);
    if (asset && asset.health_score < 75 && r() > 0.94) v += amp * (1.6 + r());
    points.push({ t: new Date(t).toISOString(), v: Math.max(s.min_val, Math.round(v * 100) / 100) });
  }
  return points;
}

function statsFromSeries(sensorId: number) {
  const pts = genSeries(sensorId).map((p) => p.v);
  const n = pts.length;
  const mean = pts.reduce((a, b) => a + b, 0) / n;
  const std = Math.sqrt(pts.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  return { sensor_id: sensorId, mean: round(mean), std: round(std), min: round(Math.min(...pts)), max: round(Math.max(...pts)), last_value: round(pts[n - 1]), sample_count: 14400 };
}

const round = (n: number) => Math.round(n * 100) / 100;
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function assetKpis(assetId: number) {
  const a = ASSETS.find((x) => x.id === assetId) ?? ASSETS[0];
  const h = a.health_score / 100;
  const availability = round(82 + h * 16);
  const performance = round(80 + h * 17);
  const quality = round(94 + h * 5);
  const oee = round((availability * performance * quality) / 10000);
  const failures = a.status === "fault" ? 4 : a.status === "degraded" ? 2 : 1;
  return {
    asset_id: assetId, observation_days: 30,
    mtbf_hours: round(720 / failures - (1 - h) * 60), mttr_hours: round(2 + (1 - h) * 8),
    failure_count: failures, availability_pct: availability, downtime_hours: round((1 - availability / 100) * 720),
    uptime_hours: round((availability / 100) * 720), performance_pct: performance, quality_pct: quality,
    oee_pct: oee, computed_at: new Date().toISOString(),
  };
}

function statsOverview() {
  const healths = ASSETS.map((a) => a.health_score);
  const kpis = ASSETS.map((a) => assetKpis(a.id));
  return {
    total_assets: ASSETS.length,
    active_sensors: ASSETS.length * 4,
    open_alerts: ALERTS.filter((a) => a.status === "open").length,
    deployed_models: MODELS.filter((m) => m.is_deployed).length,
    telemetry_24h: 1_244_160,
    avg_health: round(avg(healths)),
    fleet_kpis: {
      asset_count: ASSETS.length,
      avg_oee_pct: round(avg(kpis.map((k) => k.oee_pct))),
      avg_availability_pct: round(avg(kpis.map((k) => k.availability_pct))),
      avg_performance_pct: round(avg(kpis.map((k) => k.performance_pct))),
      avg_quality_pct: round(avg(kpis.map((k) => k.quality_pct))),
      avg_mtbf_hours: round(avg(kpis.map((k) => k.mtbf_hours))),
      avg_mttr_hours: round(avg(kpis.map((k) => k.mttr_hours))),
      total_failure_events: kpis.reduce((s, k) => s + k.failure_count, 0),
    },
  };
}

function plantSummary(plantId: number) {
  const plant = PLANTS.find((p) => p.id === plantId) ?? PLANTS[0];
  const assets = ASSETS.filter((a) => a.plant_id === plantId);
  const kpis = assets.map((a) => assetKpis(a.id));
  const statusCounts: Record<string, number> = {};
  assets.forEach((a) => { statusCounts[a.status] = (statusCounts[a.status] ?? 0) + 1; });
  return {
    plant_id: plantId, plant_name: plant.name, industry_type: plant.industry_type, location: plant.location,
    asset_count: assets.length, sensor_count: assets.length * 4,
    avg_health: round(avg(assets.map((a) => a.health_score))), status_counts: statusCounts,
    open_alerts: ALERTS.filter((a) => a.status === "open" && assets.some((x) => x.id === a.asset_id)).length,
    alerts_7d: ALERTS.filter((a) => assets.some((x) => x.id === a.asset_id)).length,
    kpis: {
      avg_oee_pct: round(avg(kpis.map((k) => k.oee_pct))), avg_availability_pct: round(avg(kpis.map((k) => k.availability_pct))),
      avg_performance_pct: round(avg(kpis.map((k) => k.performance_pct))), avg_quality_pct: round(avg(kpis.map((k) => k.quality_pct))),
      avg_mtbf_hours: round(avg(kpis.map((k) => k.mtbf_hours))), avg_mttr_hours: round(avg(kpis.map((k) => k.mttr_hours))),
      total_failure_events: kpis.reduce((s, k) => s + k.failure_count, 0), total_downtime_hours: round(kpis.reduce((s, k) => s + k.downtime_hours, 0)),
    },
    assets: assets.map((a) => ({ id: a.id, name: a.name, type: a.asset_type, health_score: a.health_score, status: a.status })),
  };
}

function forecast(sensorId: number, horizon: number) {
  const history = genSeries(sensorId, 48, 3600_000);
  const last = history[history.length - 1].v;
  const slope = (last - history[0].v) / history.length;
  const s = sensorById(sensorId);
  const { noise } = baselineFor(s.signal_type);
  const end = Date.now();
  const fc = Array.from({ length: horizon }, (_, i) => {
    const t = new Date(end + (i + 1) * 3600_000).toISOString();
    const yhat = round(last + slope * (i + 1));
    const band = noise * (1 + i * 0.15);
    return { t, yhat, yhat_lo: round(yhat - band), yhat_hi: round(yhat + band) };
  });
  return {
    sensor_id: sensorId, method: "holt_double_exponential", alpha: 0.42, beta: 0.18, horizon_hours: horizon,
    history, forecast: fc,
    trend_direction: slope > 0.02 ? "up" : slope < -0.02 ? "down" : "flat",
    trend_magnitude: round(Math.abs(slope * horizon)),
  };
}

function labelsFor(sensorId: number) {
  const r = rng(sensorId * 31 + 5);
  const types = [["fault", "P3"], ["degradation", "P2"], ["degradation", "P4"], ["anomaly", "P1"], ["fault", "P2"]];
  return types.map((ty, i) => {
    const start = NOW - (i + 1) * 3600_000 - Math.floor(r() * 1800_000);
    return { id: sensorId * 10 + i + 1, session_id: sensorId, t_start: new Date(start).toISOString(), t_end: new Date(start + 600_000).toISOString(), event_type: ty[0], severity: ty[1], confidence: round(0.78 + r() * 0.2), notes: "Auto-seeded demo label", version: 1 };
  });
}

const AI_SUGGESTIONS: Record<string, string> = {
  health: "Across the fleet, **Motor M2** (34.2%) and **Generator G2** (45.8%) have the lowest health scores and are both in FAULT state. **Wind Turbine W3** (69.3%) and **Compressor B1** (72.1%) are degraded. The remaining 12 assets are operational above 78%.",
  oee: "Fleet **OEE is ~76%** (Availability 91% · Performance 88% · Quality 96%). Average **MTBF ≈ 340h**, **MTTR ≈ 4.2h**. The two faulted assets account for most of the downtime.",
  alert: "There are **10 open alerts**, including **3 P1 critical** vibration anomalies on Wind Turbine W3, Motor M2, and Substation S2. Recommend prioritizing the P1s for inspection.",
  fault: "**2 assets are in FAULT**: Motor M2 (vibration anomaly, 34.2% health) and Generator G2 (45.8% health). **2 assets are DEGRADED**: Compressor B1 and Wind Turbine W3.",
};
function aiAnswer(query: string) {
  const q = query.toLowerCase();
  let answer = AI_SUGGESTIONS.health;
  if (q.includes("oee") || q.includes("mtbf") || q.includes("mttr") || q.includes("kpi")) answer = AI_SUGGESTIONS.oee;
  else if (q.includes("alert") || q.includes("p1")) answer = AI_SUGGESTIONS.alert;
  else if (q.includes("fault") || q.includes("degraded")) answer = AI_SUGGESTIONS.fault;
  return {
    answer, structured_data: null, sources: ["get_asset_list", "get_fleet_kpis"],
    tool_calls: [{ tool: "get_asset_list", input: {}, result: `${ASSETS.length} assets` }],
    mock: true, timestamp: new Date().toISOString(),
  };
}

function fleetBrief() {
  const fault = ASSETS.filter((a) => a.status === "fault");
  const degraded = ASSETS.filter((a) => a.status === "degraded");
  const openP1 = ALERTS.filter((a) => a.status === "open" && (a.severity === "P1" || a.severity === "P2"));
  const attention = fault
    .map((a) => `- ${a.name} (#${a.id}, fault, ${a.health_score}%) — inspect now`)
    .concat(degraded.slice(0, 1).map((a) => `- ${a.name} (#${a.id}, degraded, ${a.health_score}%) — monitor`));
  const brief = [
    "## Fleet Intelligence Brief",
    `Fleet OEE **78.2%**, availability 91%. ${fault.length} assets in fault, ${degraded.length} degraded. ${openP1.length} open P1/P2 alerts.`,
    "",
    "## Immediate attention",
    ...attention,
    "",
    "_Generated autonomously by the scheduled Fleet Intelligence agent._",
  ].join("\n");
  return {
    id: 1, scope: "fleet", status: "ok", brief, grounded: true,
    model: "claude-opus-4-8", input_tokens: 1840, output_tokens: 312,
    cost_usd: 0.01572, latency_ms: 2610,
    tool_calls: [
      { tool: "get_asset_list", input: {}, result: `${ASSETS.length} assets` },
      { tool: "get_fleet_kpis", input: {}, result: { oee: 0.782, availability: 0.91 } },
      { tool: "get_recent_alerts", input: { severity: "P1,P2" }, result: `${openP1.length} alerts` },
    ],
    created_at: new Date().toISOString(),
  };
}

// ───────────────────────── Router ─────────────────────────

const ok = <T,>(data: T): ApiResponse<T> => ({ data, meta: null, error: null });

export async function resolveDemo<T>(path: string, method: string, body?: unknown): Promise<ApiResponse<T>> {
  await new Promise((r) => setTimeout(r, 90)); // tiny latency so skeletons flash naturally
  const [p, qs] = path.split("?");
  const q = new URLSearchParams(qs ?? "");
  const seg = p.replace(/^\/api\/v1\//, "").split("/");
  const data = ((): unknown => {
    // auth
    if (p.includes("/auth/")) return { access_token: "demo-token", refresh_token: "demo-refresh", user: DEMO_USER };
    // stats
    if (p === "/api/v1/stats/overview") return statsOverview();
    // plants
    if (p === "/api/v1/plants") return PLANTS;
    if (seg[0] === "plants" && seg[2] === "summary") return plantSummary(Number(seg[1]));
    if (seg[0] === "plants" && seg[2] === "assets") return ASSETS.filter((a) => a.plant_id === Number(seg[1]));
    // assets
    if (p === "/api/v1/assets") {
      let list = ASSETS.slice();
      if (q.get("plant_id")) list = list.filter((a) => a.plant_id === Number(q.get("plant_id")));
      if (q.get("status")) list = list.filter((a) => a.status === q.get("status"));
      return list;
    }
    if (seg[0] === "assets" && seg[2] === "sensors") return sensorsForAsset(Number(seg[1]));
    if (seg[0] === "assets" && seg[2] === "kpis") return assetKpis(Number(seg[1]));
    if (seg[0] === "assets" && seg[2] === "forecast") return forecast(Number(q.get("sensor_id") ?? 1), Number(q.get("horizon_hours") ?? 12));
    if (seg[0] === "assets" && seg.length === 2) {
      const a = ASSETS.find((x) => x.id === Number(seg[1]));
      return a ? { ...a, sensor_count: 4, active_alerts: ALERTS.filter((al) => al.asset_id === a.id && al.status === "open").length } : null;
    }
    // telemetry
    if (seg[0] === "telemetry" && seg[2] === "stats") return statsFromSeries(Number(seg[1]));
    if (seg[0] === "telemetry" && seg[2] === "quality") return { sensor_id: Number(seg[1]), completeness: 0.984, freshness_seconds: 3.2, noise_rate: 0.021, overall_score: 0.943, sample_count: 14400, computed_at: new Date().toISOString() };
    if (seg[0] === "telemetry" && seg.length === 2) { const id = Number(seg[1]); const points = genSeries(id); return { sensor_id: id, points, count: points.length, aggregation: q.get("agg") ?? "1m" }; }
    // labels
    if (seg[0] === "labels" && seg[1] === "sessions") return { id: 1, sensor_id: Number(q.get("sensor_id") ?? 1), name: "demo-session" };
    if (seg[0] === "labels" && method === "POST") return { id: Math.floor(Math.random() * 1e6), session_id: 1, t_start: new Date().toISOString(), t_end: new Date().toISOString(), event_type: "anomaly", severity: "P2", confidence: 0.9, notes: null, version: 1, ...(body as object) };
    if (seg[0] === "labels" && method === "DELETE") return { deleted: 1 };
    if (seg[0] === "labels") return labelsFor(Number(seg[1]));
    // features
    if (seg[0] === "features" && seg[1] === "generate") return { id: Math.floor(Math.random() * 1e6), sensor_id: 1, name: "feature-set", config_json: {}, feature_count: 8, created_at: new Date().toISOString() };
    if (seg[0] === "features" && seg[1] === "preview") return { feature_set: { id: Number(seg[2]), sensor_id: 1, name: "feature-set", config_json: {}, feature_count: 8, created_at: new Date().toISOString() }, rows: Array.from({ length: 8 }, () => Object.fromEntries(FEATURE_NAMES.map((f) => [f, round(Math.random())]))) };
    if (seg[0] === "features") return [];
    // models
    if (p === "/api/v1/models") return MODELS;
    if (seg[0] === "models" && seg[2] === "deploy") return { deployed: Number(seg[1]) };
    if (seg[0] === "models" && seg[2] === "predict") return { predictions: [0, 1, 0], anomaly_scores: [0.12, 0.88, 0.31] };
    if (seg[0] === "models" && seg[1] === "train") return { experiment: xgbExp(99, "new-experiment", "xgboost", 0), model: MODELS[0] };
    if (seg[0] === "models" && seg.length === 2) return MODELS.find((m) => m.id === Number(seg[1])) ?? null;
    // alerts
    if (p === "/api/v1/alerts/rules") return [];
    if (seg[0] === "alerts" && seg[2] === "resolve") return { resolved: Number(seg[1]) };
    if (seg[0] === "alerts" && seg[2] === "narrative") { const a = ALERTS.find((x) => x.id === Number(seg[1])); return { alert_id: Number(seg[1]), root_cause: `Sustained anomaly on ${a?.title.toLowerCase() ?? "the sensor"} consistent with bearing wear and rising thermal load.`, impact: "Elevated risk of unplanned downtime within 48–72h if untreated.", recommended_actions: ["Schedule inspection within the next maintenance window", "Verify lubrication and alignment", "Increase sampling rate on the affected sensor"], urgency: a?.severity === "P1" ? "immediate" : "high", generated_at: new Date().toISOString(), mock: true }; }
    if (p.startsWith("/api/v1/alerts")) {
      let list = ALERTS.slice();
      if (q.get("status")) list = list.filter((a) => a.status === q.get("status"));
      if (q.get("severity")) list = list.filter((a) => a.severity === q.get("severity"));
      if (q.get("plant_id")) { const ids = ASSETS.filter((a) => a.plant_id === Number(q.get("plant_id"))).map((a) => a.id); list = list.filter((a) => ids.includes(a.asset_id)); }
      return list;
    }
    // ai
    if (p === "/api/v1/ai/query") return aiAnswer(String((body as { query?: string })?.query ?? ""));
    if (p === "/api/v1/ai/history") return [];
    if (p === "/api/v1/ai/brief") return fleetBrief();
    if (p === "/api/v1/ai/briefs") return [fleetBrief()];
    return null;
  })();
  return ok(data as T);
}
