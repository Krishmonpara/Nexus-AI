export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

export interface ApiResponse<T> {
  data: T | null;
  meta: Record<string, unknown> | null;
  error: { code: string; message: string } | null;
}

async function request<T>(
  path: string,
  init?: RequestInit
): Promise<ApiResponse<T>> {
  const token = typeof window !== "undefined" ? localStorage.getItem("nexus_token") : null;

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok && res.status !== 400 && res.status !== 404) {
    return {
      data: null,
      meta: null,
      error: { code: `HTTP_${res.status}`, message: res.statusText },
    };
  }

  try {
    return (await res.json()) as ApiResponse<T>;
  } catch {
    return { data: null, meta: null, error: { code: "PARSE_ERROR", message: "Invalid JSON" } };
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

// Typed API surface
export const nexusApi = {
  auth: {
    login: (email: string, password: string) =>
      api.post<{ access_token: string; refresh_token: string; user: User }>(
        "/api/v1/auth/login",
        { email, password }
      ),
    signup: (email: string, password: string, full_name: string) =>
      api.post<{ access_token: string; refresh_token: string; user: User }>(
        "/api/v1/auth/signup",
        { email, password, full_name }
      ),
  },
  plants: {
    list: () => api.get<Plant[]>("/api/v1/plants"),
    assets: (plantId: number) => api.get<Asset[]>(`/api/v1/plants/${plantId}/assets`),
  },
  assets: {
    list: (params?: { plant_id?: number; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.plant_id) q.set("plant_id", String(params.plant_id));
      if (params?.status) q.set("status", params.status);
      const suffix = q.toString() ? `?${q}` : "";
      return api.get<Asset[]>(`/api/v1/assets${suffix}`);
    },
    detail: (id: number) => api.get<AssetDetail>(`/api/v1/assets/${id}`),
    sensors: (id: number) => api.get<Sensor[]>(`/api/v1/assets/${id}/sensors`),
  },
  telemetry: {
    query: (sensorId: number, from?: Date, to?: Date, agg = "1m") => {
      const q = new URLSearchParams({ agg });
      if (from) q.set("from", from.toISOString());
      if (to) q.set("to", to.toISOString());
      return api.get<{ sensor_id: number; points: { t: string; v: number }[]; count: number; aggregation: string }>(
        `/api/v1/telemetry/${sensorId}?${q}`
      );
    },
    stats: (sensorId: number, from?: Date, to?: Date) => {
      const q = new URLSearchParams();
      if (from) q.set("from", from.toISOString());
      if (to) q.set("to", to.toISOString());
      return api.get<TelemetryStats>(`/api/v1/telemetry/${sensorId}/stats?${q}`);
    },
  },
  labels: {
    list: (sensorId: number) => api.get<Label[]>(`/api/v1/labels/${sensorId}`),
    create: (body: CreateLabelBody) => api.post<Label>("/api/v1/labels", body),
    update: (id: number, body: Partial<Label>) => api.put<Label>(`/api/v1/labels/${id}`, body),
    delete: (id: number) => api.del<{ deleted: number }>(`/api/v1/labels/${id}`),
  },
  features: {
    list: (sensorId: number) => api.get<FeatureSet[]>(`/api/v1/features/${sensorId}`),
    generate: (body: unknown) => api.post<FeatureSet>("/api/v1/features/generate", body),
    preview: (id: number) =>
      api.get<{ feature_set: FeatureSet; rows: Record<string, number>[] }>(
        `/api/v1/features/preview/${id}`
      ),
  },
  models: {
    list: () => api.get<MLModelRow[]>("/api/v1/models"),
    detail: (id: number) => api.get<MLModelRow>(`/api/v1/models/${id}`),
    train: (body: unknown) => api.post<{ experiment: Experiment; model: MLModelRow }>("/api/v1/models/train", body),
    deploy: (id: number) => api.post<{ deployed: number }>(`/api/v1/models/${id}/deploy`),
    predict: (id: number, values: number[]) =>
      api.post<{ predictions: number[]; anomaly_scores: number[] }>(
        `/api/v1/models/${id}/predict`,
        { values }
      ),
  },
  alerts: {
    list: (params?: { severity?: string; status?: string; plant_id?: number }) => {
      const q = new URLSearchParams();
      if (params?.severity) q.set("severity", params.severity);
      if (params?.status) q.set("status", params.status);
      if (params?.plant_id) q.set("plant_id", String(params.plant_id));
      return api.get<Alert[]>(`/api/v1/alerts?${q}`);
    },
    resolve: (id: number) => api.post<{ resolved: number }>(`/api/v1/alerts/${id}/resolve`),
    rules: () => api.get<AlertRule[]>("/api/v1/alerts/rules"),
    createRule: (body: unknown) => api.post<AlertRule>("/api/v1/alerts/rules", body),
  },
  ai: {
    query: (query: string) => api.post<AIQueryResponse>("/api/v1/ai/query", { query }),
    history: () => api.get<AIHistoryItem[]>("/api/v1/ai/history"),
  },
};

// ───────── Types ─────────
export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
}

export interface Plant {
  id: number;
  name: string;
  industry_type: string;
  location: string | null;
  timezone: string;
  created_at: string;
}

export interface Asset {
  id: number;
  plant_id: number;
  name: string;
  asset_type: string;
  model_number: string | null;
  health_score: number;
  status: "operational" | "degraded" | "fault" | string;
  location_x: number;
  location_y: number;
}

export interface AssetDetail extends Asset {
  sensor_count: number;
  active_alerts: number;
}

export interface Sensor {
  id: number;
  asset_id: number;
  name: string;
  signal_type: string;
  unit: string;
  sample_rate_hz: number;
  min_val: number;
  max_val: number;
  is_active: boolean;
}

export interface TelemetryStats {
  sensor_id: number;
  mean: number;
  std: number;
  min: number;
  max: number;
  last_value: number;
  sample_count: number;
}

export interface Label {
  id: number;
  session_id: number;
  t_start: string;
  t_end: string;
  event_type: string;
  severity: string;
  confidence: number;
  notes: string | null;
  version: number;
}

export interface CreateLabelBody {
  session_id: number;
  t_start: string;
  t_end: string;
  event_type: string;
  severity: string;
  confidence?: number;
  notes?: string;
}

export interface FeatureSet {
  id: number;
  sensor_id: number;
  name: string;
  config_json: Record<string, unknown>;
  feature_count: number;
  created_at: string;
}

export interface Experiment {
  id: number;
  name: string;
  model_type: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  hyperparams_json: Record<string, unknown>;
  created_at: string;
}

export interface MLModelRow {
  id: number;
  experiment_id: number;
  version: string;
  artifact_path: string | null;
  metrics_json: {
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1?: number;
    roc_auc?: number;
    confusion_matrix?: number[][];
    loss_curve?: number[];
    val_loss_curve?: number[];
  };
  is_deployed: boolean;
  deployed_at: string | null;
  experiment?: Experiment;
}

export interface Alert {
  id: number;
  asset_id: number;
  sensor_id: number | null;
  model_id: number | null;
  severity: "P1" | "P2" | "P3" | "P4" | string;
  title: string;
  message: string;
  status: "open" | "resolved" | string;
  created_at: string;
  resolved_at: string | null;
}

export interface AlertRule {
  id: number;
  sensor_id: number;
  rule_type: string;
  threshold_value: number;
  comparison_op: string;
  is_active: boolean;
}

export interface AIQueryResponse {
  answer: string;
  structured_data: unknown;
  sources: string[];
  mock: boolean;
  timestamp: string;
}

export interface AIHistoryItem {
  query: string;
  answer: string;
  timestamp: string;
  mock: boolean;
}
