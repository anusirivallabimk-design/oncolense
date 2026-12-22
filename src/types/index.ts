export type Subtype = 'LumA' | 'LumB' | 'Basal' | 'HER2' | 'Normal';
export type ModelKey = 'logistic_regression' | 'svm' | 'random_forest';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  institution: string;
  role: string;
  is_admin?: boolean;
  allowed_modules?: string[];
  created_at: string;
  last_login?: string | null;
}

export interface ActivityLog {
  id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_email?: string | null;
  action: string;
  module: string;
  details?: string | null;
  status: string;
  created_at: string;
}

export interface LabReportFinding {
  marker: string;
  detected_value?: string | null;
  shap_importance?: number | null;
  subtype_hint?: string | null;
  explanation: string;
}

export interface LabReportAnalysis {
  filename: string;
  image_info?: {
    width: number;
    height: number;
    mode: string;
    mean_brightness: number;
    contrast: number;
    quality: string;
  } | null;
  ocr_used: boolean;
  ocr_available: boolean;
  extracted_text: string;
  model: string;
  findings: LabReportFinding[];
  subtypes_mentioned: string[];
  summary: string;
  spoken_summary: string;
  top_model_genes: string[];
}

export interface ShapAskResponse {
  question: string;
  answer: string;
  model: string;
  facts: string[];
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfile;
}

export interface Health {
  status: string;
  version?: string;
  data_files_found?: boolean;
  trained_models?: string[];
}

export interface DatasetSummary {
  dataset_name?: string;
  source?: string;
  files?: { expression?: string | null; clinical?: string | null };
  total_samples: number;
  total_genes: number;
  analysis_samples?: number | null;
  analysis_genes?: number | null;
  analysis_genes_after_cleanup?: number | null;
  preprocessed: boolean;
  artifacts_stale?: boolean;
  subtype_distribution: Record<string, number>;
  classes?: string[];
  missing_values?: number;
  validation_ok?: boolean;
  scale?: string;
  trained_models?: string[];
  sample_types?: Record<string, number>;
  label_availability?: {
    column?: string;
    labelled_all_samples?: number;
    labelled_primary_tumours_in_expression?: number | null;
    distribution_all?: Record<string, number>;
  };
}

export interface DatasetSampleRow {
  id: string;
  sample_type?: string | null;
  subtype?: string | null;
  in_cohort: boolean;
  split?: string | null;
}

export interface DatasetSamplesResponse {
  total: number;
  items: DatasetSampleRow[];
}

export interface DatasetPreview {
  genes: string[];
  samples: { id: string; subtype?: string | null }[];
  values: number[][];
  missing_values_total: number;
  shape: number[];
  units: string;
}

export interface ValidationReport {
  ok: boolean;
  errors?: string[];
  warnings?: string[];
  expression?: { samples: number; genes: number; missing_values: number; scale?: { verdict?: string } };
  clinical?: { samples: number; columns?: number };
  matching?: { matched: number; sample_types_matched?: Record<string, number> };
}

export interface PreprocessParams {
  variance_threshold: number;
  exclude_pam50: boolean;
  top_k_features: number;
  include_normal_like?: boolean;
  min_detect_fraction?: number;
  test_size?: number;
}

export interface PreprocessStage {
  name: string;
  samples: number;
  genes: number;
  detail: string;
}

export interface PreprocessResult {
  before?: { samples: number; genes: number };
  after?: { samples: number; genes: number };
  stages?: PreprocessStage[];
  class_counts?: Record<string, number>;
  classes?: string[];
  pam50_excluded?: string[];
  split?: { train: number; test: number; train_class_counts?: Record<string, number>; test_class_counts?: Record<string, number> };
  seconds?: number;
  message?: string;
}

export interface TrainRequest {
  models: ModelKey[];
  test_size: number;
  tune?: boolean;
  cv_folds?: number;
  compute_shap?: boolean;
  params: { lr_C: number; svm_kernel: string; rf_estimators: number };
}

export interface TrainStatus {
  id: string;
  state: 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  logs: string[];
  error?: string | null;
}

export interface PerClassMetric {
  precision: number;
  recall: number;
  f1: number;
  support: number;
  roc_auc?: number | null;
}

export interface ModelMetric {
  key?: ModelKey;
  model: string;
  accuracy: number;
  balanced_accuracy?: number;
  precision: number;
  recall: number;
  f1: number;
  precision_weighted?: number;
  recall_weighted?: number;
  f1_weighted?: number;
  cv_f1_macro?: number;
  cv_f1_macro_std?: number;
  cv_balanced_accuracy?: number;
  roc_auc_ovr_macro?: number | null;
  n_features_selected?: number;
  n_train?: number;
  n_test?: number;
  train_seconds?: number;
  best_params?: Record<string, unknown>;
  classes?: string[];
  confusion_matrix?: number[][];
  per_class?: Record<string, PerClassMetric>;
}

export interface CompareResult {
  created_at?: string;
  models: ModelMetric[];
  best_model?: string;
  best_key?: ModelKey;
  labels?: string[];
  selection_basis?: string;
}

export interface TestSample {
  id: string;
  actual?: string | null;
}

export interface Prediction {
  sample_id?: string;
  model?: string;
  model_key?: string;
  subtype: string;
  confidence: number;
  probabilities: Record<string, number>;
  actual?: string | null;
  in_training_set?: boolean | null;
  explanation?: string;
  top_genes?: { gene: string; contribution: number }[];
  warnings?: string[];
}

export interface ShapGlobalFeature {
  gene: string;
  importance: number;
  per_class?: Record<string, number>;
}

export interface ShapGlobal {
  model?: string;
  key?: string;
  n_samples_explained?: number;
  n_features?: number;
  classes?: string[];
  units?: string;
  approximate?: boolean;
  explainer?: string;
  features: ShapGlobalFeature[];
}

export interface ShapLocal {
  model?: string;
  key?: string;
  class?: string;
  predicted?: string;
  probabilities?: Record<string, number>;
  base_value?: number;
  units?: string;
  approximate?: boolean;
  positive_total?: number;
  negative_total?: number;
  contributions: { gene: string; value: number; feature_value?: number }[];
}

export interface Biomarker {
  rank?: number;
  gene: string;
  subtype: string;
  shap_subtype?: string;
  importance: number;
  f_statistic: number;
  p_value: number;
  q_value?: number;
  test_p_value?: number | null;
  direction?: string;
  function?: string | null;
  links?: { ncbi?: string; genecards?: string; pubmed?: string; protein_atlas?: string };
  model?: string;
}

export interface PcaResult {
  explained_variance: number[];
  n_genes_used: number;
  points: { id: string; pc1: number; pc2: number; subtype: string; split?: string | null }[];
}

export interface HeatmapResult {
  model: string;
  genes: string[];
  samples: { id: string; subtype: string }[];
  z: number[][];
  note?: string;
}

export interface Report {
  id: string;
  created_at: string;
  generated_by?: string;
  summary?: string | null;
  url?: string | null;
  review_status?: 'pending' | 'approved' | 'needs_revision';
  review_notes?: string;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
}
