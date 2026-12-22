import type * as T from '../types';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8000';

const TOKEN_KEY = 'ol-token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, remember = true) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (token) {
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore storage quota / privacy mode issues
  }
}

async function req<R>(path: string, init?: RequestInit): Promise<R> {
  const token = getStoredToken();
  const headers = new Headers(init?.headers ?? {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  let res: Response;
  try {
    res = await fetch(API_BASE + path, { ...init, headers });
  } catch {
    throw new Error(`Cannot reach API at ${API_BASE}. Check VITE_API_BASE_URL and that the backend is running.`);
  }
  if (!res.ok) {
    let detail = `API ${res.status} ${res.statusText} on ${path}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // keep default error text
    }
    throw new Error(detail);
  }
  return res.json() as Promise<R>;
}

const post = <R,>(p: string, b: unknown) =>
  req<R>(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

const put = <R,>(p: string, b: unknown) =>
  req<R>(p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

export const api = {
  health: () => req<T.Health>('/api/health'),

  // Auth
  login: (b: { email: string; password: string; remember_me?: boolean }) =>
    post<T.AuthResponse>('/api/auth/login', b),
  register: (b: { name: string; email: string; password: string; institution?: string; role?: string }) =>
    post<T.AuthResponse>('/api/auth/register', b),
  me: () => req<T.UserProfile>('/api/auth/me'),
  updateProfile: (b: { name?: string; institution?: string; role?: string }) =>
    put<T.UserProfile>('/api/auth/profile', b),
  logout: () => post<{ message: string }>('/api/auth/logout', {}),
  forgotPassword: (email: string) =>
    post<{ message: string; reset_token?: string | null }>('/api/auth/forgot-password', { email }),
  resetPassword: (token: string, new_password: string) =>
    post<{ message: string }>('/api/auth/reset-password', { token, new_password }),
  logEvent: (b: { action: string; module: string; details?: string; status?: string }) =>
    post<{ ok: boolean }>('/api/auth/log', b),

  // Admin (RBAC, Logs, Report Reviews)
  adminUsers: () => req<T.UserProfile[]>('/api/admin/users'),
  adminUpdatePermissions: (userId: number, b: { allowed_modules?: string[]; role?: string; is_admin?: boolean }) =>
    put<T.UserProfile>(`/api/admin/users/${userId}/permissions`, b),
  adminLogs: (params: { module?: string; q?: string; limit?: number } = {}) => {
    const sp = new URLSearchParams();
    if (params.module) sp.set('module', params.module);
    if (params.q) sp.set('q', params.q);
    if (params.limit) sp.set('limit', String(params.limit));
    return req<{ items: T.ActivityLog[] }>(`/api/admin/logs?${sp.toString()}`);
  },
  adminReports: () => req<{ items: T.Report[] }>('/api/admin/reports'),
  adminReviewReport: (reportId: string, b: { status: 'pending' | 'approved' | 'needs_revision'; notes: string }) =>
    put<{ report_id: string; status: string; notes: string }>(`/api/admin/reports/${reportId}/review`, b),

  // Dataset
  datasetSummary: () => req<T.DatasetSummary>('/api/dataset/summary'),
  datasetValidation: () => req<T.ValidationReport>('/api/dataset/validation'),
  validateDataset: () => post<T.ValidationReport>('/api/dataset/validate', {}),
  datasetSamples: (params: { q?: string; subtype?: string; sample_type?: string; limit?: number; offset?: number } = {}) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.subtype) sp.set('subtype', params.subtype);
    if (params.sample_type) sp.set('sample_type', params.sample_type);
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.offset) sp.set('offset', String(params.offset));
    return req<T.DatasetSamplesResponse>(`/api/dataset/samples?${sp.toString()}`);
  },
  datasetPreview: (n_samples = 8, n_genes = 10, gene_query = '') => {
    const sp = new URLSearchParams({ n_samples: String(n_samples), n_genes: String(n_genes) });
    if (gene_query) sp.set('gene_query', gene_query);
    return req<T.DatasetPreview>(`/api/dataset/preview?${sp.toString()}`);
  },
  datasetGenes: (q = '', limit = 40) => {
    const sp = new URLSearchParams({ limit: String(limit) });
    if (q) sp.set('q', q);
    return req<{ total: number; genes: string[] }>(`/api/dataset/genes?${sp.toString()}`);
  },
  preprocess: (p: T.PreprocessParams) => post<T.PreprocessResult>('/api/dataset/preprocess', p),
  upload: (f: File) => {
    const fd = new FormData();
    fd.append('file', f);
    return req<{ message?: string; role?: string }>('/api/dataset/upload', { method: 'POST', body: fd });
  },

  // Models & Metrics
  train: (b: T.TrainRequest) => post<{ id: string }>('/api/models/train', b),
  trainStatus: (id: string) => req<T.TrainStatus>(`/api/models/train/status/${id}`),
  compare: () => req<T.CompareResult>('/api/models/compare'),
  metrics: () => req<T.CompareResult>('/api/models/metrics'),
  bestModel: () => req<{ model: string; key: T.ModelKey; selection_basis: string; metrics: T.ModelMetric }>('/api/models/best'),

  // Prediction
  predict: (b: { sample_id?: string; model?: string; expression?: Record<string, number> }) =>
    post<T.Prediction>('/api/predict', b),
  testSamples: (model?: string) =>
    req<T.TestSample[]>(model ? `/api/predict/test-samples?model=${encodeURIComponent(model)}` : '/api/predict/test-samples'),
  unlabeledSamples: (limit = 250) =>
    req<T.TestSample[]>(`/api/predict/unlabeled-samples?limit=${limit}`),

  // Explainability
  explainGlobal: (model?: string, top = 20) => {
    const sp = new URLSearchParams({ top: String(top) });
    if (model) sp.set('model', model);
    return req<T.ShapGlobal>(`/api/explain/global?${sp.toString()}`);
  },
  explain: (b: { sample_id?: string; model?: string; target_class?: string; top_n?: number; expression?: Record<string, number> }) =>
    post<T.ShapLocal>('/api/explain', b),
  explainLabReport: (file: File | null, text: string, model?: string) => {
    const fd = new FormData();
    if (file) fd.append('file', file);
    fd.append('text', text);
    if (model) fd.append('model', model);
    return req<T.LabReportAnalysis>('/api/explain/lab-report', { method: 'POST', body: fd });
  },
  askShap: (b: { question: string; sample_id?: string; model?: string; lab_report_context?: string; local_shap_context?: unknown }) =>
    post<T.ShapAskResponse>('/api/explain/ask', b),
  explainPlotUrl: (kind: 'bar' | 'summary', model?: string, subtype?: string, theme: 'light' | 'dark' = 'light') => {
    const sp = new URLSearchParams({ kind, theme });
    if (model) sp.set('model', model);
    if (subtype) sp.set('subtype', subtype);
    return `${API_BASE}/api/explain/plot?${sp.toString()}`;
  },

  // Biomarkers
  biomarkers: (model?: string, top = 100) => {
    const sp = new URLSearchParams({ top: String(top) });
    if (model) sp.set('model', model);
    return req<T.Biomarker[]>(`/api/biomarkers?${sp.toString()}`);
  },
  biomarkersCsvUrl: (model?: string, top = 100) => {
    const sp = new URLSearchParams({ top: String(top) });
    if (model) sp.set('model', model);
    return `${API_BASE}/api/biomarkers/export-csv?${sp.toString()}`;
  },

  // Visualizations
  pca: () => req<T.PcaResult>('/api/visualizations/pca'),
  heatmap: (model?: string, genes = 25) => {
    const sp = new URLSearchParams({ genes: String(genes) });
    if (model) sp.set('model', model);
    return req<T.HeatmapResult>(`/api/visualizations/heatmap?${sp.toString()}`);
  },

  // Reports
  reports: () => req<T.Report[]>('/api/reports'),
  generateReport: () => post<T.Report>('/api/reports/generate', {}),
  latestReport: () => req<T.Report>('/api/reports/latest'),
};
