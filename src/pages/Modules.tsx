import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
  ScatterChart,
  Scatter,
  CartesianGrid,
} from 'recharts';
import {
  Users,
  Dna,
  Filter,
  Trophy,
  Upload,
  Play,
  Download,
  ExternalLink,
  FileText,
  Search,
  Sparkles,
  LayoutDashboard,
  Database,
  FlaskConical,
  GitCompare,
  Crosshair,
  Info,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Activity,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { api, API_BASE } from '../services/api';
import { S } from '../data/sample';
import { useApp, useData } from '../context';
import { Badge, Btn, Card, COLORS, DataState, Empty, PageHead, Stat, pct, tip } from '../components/ui';
import ShapAssistant from '../components/ShapAssistant';
import type {
  ModelKey,
  Prediction,
  ShapLocal,
  TrainStatus,
  PreprocessResult,
  ValidationReport,
} from '../types';

const dist = (d: Record<string, number>) => Object.entries(d).map(([name, value]) => ({ name, value }));

const MODELS: readonly [string, ModelKey][] = [
  ['Logistic Regression', 'logistic_regression'],
  ['SVM', 'svm'],
  ['Random Forest', 'random_forest'],
] as const;

const best = (c: { models: { model: string; f1: number }[]; best_model?: string }) =>
  c.best_model ?? [...c.models].sort((a, b) => b.f1 - a.f1)[0]?.model ?? '—';

const axisStroke = '#8B81B5';

const SubPie = ({ d }: { d: Record<string, number> }) => (
  <div className="h-64">
    <ResponsiveContainer>
      <PieChart>
        <Pie
          data={dist(d)}
          dataKey="value"
          nameKey="name"
          innerRadius={55}
          outerRadius={90}
          paddingAngle={3}
          stroke="none"
        >
          {dist(d).map((x) => (
            <Cell key={x.name} fill={COLORS[x.name] ?? '#C4B5FD'} />
          ))}
        </Pie>
        <Tooltip {...tip} />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  </div>
);

export function Overview() {
  const ds = useData(api.datasetSummary, S.dataset);
  const cmp = useData(api.compare, S.compare);
  const { log, user } = useApp();
  const m = cmp.data?.models.find((x) => x.model === (cmp.data && best(cmp.data)));

  return (
    <>
      <PageHead
        title="Overview Dashboard"
        sub={user ? `Welcome back, ${user.name}. Your research command center.` : 'Research command center.'}
        icon={<LayoutDashboard size={22} />}
      />

      {/* Subtle pastel visual welcome strip with 3D cell illustration */}
      <Card className="mb-4 overflow-hidden bg-gradient-to-r from-lilac/65 via-blush/55 to-ice/70 p-0 dark:from-accent/15 dark:via-pink/10 dark:to-cyan/15">
        <div className="flex flex-col items-center justify-between gap-4 p-5 sm:flex-row">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/75 px-3 py-1 text-xs font-semibold text-accent dark:bg-card/60">
              <Sparkles size={12} className="text-pink" />
              TCGA-BRCA Molecular Subtyping
            </span>
            <h2 className="mt-2 font-display text-lg font-bold text-ink">
              Explainable AI Breast Cancer Genomics Pipeline
            </h2>
            <p className="mt-1 max-w-xl text-sm text-mut">
              Explore gene expression profiles, run leakage-free cross-validation, inspect SHAP gene attributions, and export publication-ready reports.
            </p>
          </div>
          <img
            src="/images/ai-cells-3d.jpg"
            alt="3D translucent pastel cell orb illustration"
            className="h-24 w-24 shrink-0 rounded-2xl border border-white/80 object-cover shadow-pastel animate-float-slow"
          />
        </div>
      </Card>

      <DataState st={ds}>
        {(d) => (
          <>
            {d.artifacts_stale && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl border border-babypink bg-blush/80 px-4 py-2.5 text-xs text-ink">
                <AlertTriangle size={15} className="text-pink" />
                Dataset files changed since preprocessing. Re-run Preprocessing and Training to refresh results.
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Total samples"
                value={
                  <>
                    {d.total_samples.toLocaleString()}
                    {d.analysis_samples ? (
                      <div className="text-xs font-normal text-mut">{d.analysis_samples} labelled cohort</div>
                    ) : null}
                  </>
                }
                icon={<Users size={18} />}
                tone="purple"
              />
              <Stat
                label="Total genes"
                value={
                  <>
                    {d.total_genes.toLocaleString()}
                    {d.analysis_genes ? (
                      <div className="text-xs font-normal text-mut">{d.analysis_genes} selected features</div>
                    ) : null}
                  </>
                }
                icon={<Dna size={18} />}
                tone="pink"
              />
              <Stat
                label="Preprocessing"
                value={d.preprocessed ? 'Done' : 'Pending'}
                icon={<Filter size={18} />}
                tone="blue"
              />
              <Stat
                label="Best model"
                value={
                  <>
                    <span className="text-xl">{cmp.data ? best(cmp.data) : '—'}</span>
                    <div className="text-xs font-normal text-mut">
                      {m
                        ? `Acc ${pct(m.accuracy)} · F1 ${pct(m.f1)}${m.roc_auc_ovr_macro ? ` · AUC ${pct(m.roc_auc_ovr_macro)}` : ''
                        }`
                        : cmp.error
                          ? 'Metrics unavailable'
                          : ''}
                    </div>
                  </>
                }
                icon={<Trophy size={18} />}
                tone="mint"
              />
            </div>
          </>
        )}
      </DataState>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-ink">
            <Activity size={16} className="text-accent" />
            Subtype distribution
          </h3>
          <DataState st={ds}>{(d) => <SubPie d={d.subtype_distribution} />}</DataState>
        </Card>
        <Card>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-ink">
            <Sparkles size={16} className="text-pink" />
            Recent activity (this session)
          </h3>
          {log.length ? (
            log.slice(0, 6).map((l, i) => (
              <p key={i} className="border-t border-lavender/25 py-2 text-sm text-ink">
                <span className="mr-2 rounded-md bg-lilac/60 px-1.5 py-0.5 text-xs text-mut">{l.t}</span>
                {l.msg}
              </p>
            ))
          ) : (
            <p className="text-sm text-mut">No actions yet. Use a quick action below.</p>
          )}
        </Card>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {[
          ['Explore dataset', '/app/dataset', Database],
          ['Train models', '/app/training', FlaskConical],
          ['Predict a sample', '/app/predict', Crosshair],
          ['Discover biomarkers', '/app/biomarkers', Dna],
        ].map(([l, to, Icon]) => {
          const I = Icon as typeof Dna;
          return (
            <Link key={to as string} to={to as string}>
              <Btn v="ghost">
                <I size={15} className="text-accent" />
                {l as string}
              </Btn>
            </Link>
          );
        })}
      </div>
    </>
  );
}

export function Dataset() {
  const ds = useData(api.datasetSummary, S.dataset);
  const sm = useData(() => api.datasetSamples({ limit: 50 }), S.sampleRows);
  const mat = useData(() => api.datasetPreview(6, 6), S.previewMatrix);
  const pca = useData(api.pca, S.pca);
  const { guard, confirm, toast, preview } = useApp();
  const [q, setQ] = useState('');
  const [sub, setSub] = useState('All');
  const [valReport, setValReport] = useState<ValidationReport | null>(null);
  const [validating, setValidating] = useState(false);
  const f = useRef<HTMLInputElement>(null);

  const rows = (sm.data?.items ?? []).filter(
    (r) => r.id.toLowerCase().includes(q.toLowerCase()) && (sub === 'All' || r.subtype === sub)
  );

  const up = async (file?: File) => {
    if (!file || guard()) return;
    if (!(await confirm(`Upload ${file.name} to the backend?`))) return;
    try {
      await api.upload(file);
      toast('Dataset uploaded', 'ok');
      ds.retry();
      sm.retry();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const runValidate = async () => {
    if (guard()) return;
    setValidating(true);
    try {
      const r = await api.validateDataset();
      setValReport(r);
      toast(r.ok ? 'Dataset validation passed' : 'Validation found issues', r.ok ? 'ok' : 'err');
      ds.retry();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setValidating(false);
    }
  };

  const pcaGroups = useMemo(() => {
    const out: Record<string, { pc1: number; pc2: number; id: string; subtype: string }[]> = {};
    for (const pt of pca.data?.points ?? []) {
      (out[pt.subtype] ??= []).push(pt);
    }
    return out;
  }, [pca.data]);

  return (
    <>
      <PageHead
        title="Dataset Explorer"
        sub="Dataset statistics, validation, upload, expression preview, PCA and sample browser."
        icon={<Database size={22} />}
      >
        <div className="flex flex-wrap gap-2">
          <Btn v="ghost" onClick={runValidate} disabled={validating}>
            <RefreshCw size={15} className={validating ? 'animate-spin' : ''} />
            Re-validate
          </Btn>
          <input ref={f} type="file" accept=".gz,.tsv,.txt,.csv" hidden onChange={(e) => up(e.target.files?.[0])} />
          <Btn onClick={() => f.current?.click()}>
            <Upload size={16} />
            Upload dataset
          </Btn>
        </div>
      </PageHead>

      {valReport && (
        <Card className={`mb-4 ${valReport.ok ? 'border-ok/40' : 'border-rose/50'}`}>
          <div className="flex items-center gap-2 text-sm font-medium text-ink">
            {valReport.ok ? <CheckCircle2 size={17} className="text-ok" /> : <AlertTriangle size={17} className="text-rose" />}
            Validation {valReport.ok ? 'passed' : 'failed'}
            {valReport.expression?.scale?.verdict && (
              <span className="ml-2 text-xs text-mut">Scale: {valReport.expression.scale.verdict}</span>
            )}
          </div>
          {valReport.errors?.length ? (
            <ul className="mt-2 list-disc pl-5 text-xs text-rose">{valReport.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          ) : null}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <DataState st={ds}>
            {(d) => (
              <>
                <div className="grid grid-cols-3 gap-3 text-center">
                  {[
                    ['Samples', d.total_samples.toLocaleString()],
                    ['Genes', d.total_genes.toLocaleString()],
                    ['Processed', d.preprocessed ? 'Ready' : 'Not yet'],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-lilac/40 p-2.5">
                      <div className="text-xs text-mut">{k}</div>
                      <div className="font-display text-xl font-bold text-ink">{v}</div>
                    </div>
                  ))}
                </div>
                {d.source && <p className="mt-3 text-xs text-mut">{d.source}</p>}
                <SubPie d={d.subtype_distribution} />
              </>
            )}
          </DataState>
        </Card>

        <Card>
          <div className="mb-3 flex gap-2">
            <div className="relative flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
              <input
                className="w-full pl-9"
                placeholder="Search sample ID"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select value={sub} onChange={(e) => setSub(e.target.value)}>
              {['All', ...Object.keys(COLORS)].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <DataState st={sm}>
            {() =>
              rows.length ? (
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-mut">
                      <tr>
                        <th className="py-1.5">Sample</th>
                        <th>Subtype</th>
                        <th>Split</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id} className="border-t border-lavender/25">
                          <td className="py-2 font-mono text-xs text-ink">{r.id}</td>
                          <td>
                            {r.subtype ? (
                              <Badge color={COLORS[r.subtype] ?? '#9B7CF6'}>{r.subtype}</Badge>
                            ) : (
                              <span className="text-mut">—</span>
                            )}
                          </td>
                          <td className="text-xs capitalize text-mut">{r.split ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty msg="No samples match the filter." />
              )
            }
          </DataState>
        </Card>
      </div>

      {/* Expression matrix preview & PCA scatter plot */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-ink">
            <Dna size={16} className="text-pink" />
            Expression matrix preview {preview && <span className="text-xs font-normal text-mut">(snapshot)</span>}
          </h3>
          <DataState st={mat}>
            {(m) => (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-left text-mut">
                    <tr>
                      <th className="py-1.5 pr-2">Sample</th>
                      {m.genes.map((g) => (
                        <th key={g} className="px-2 py-1.5">
                          {g}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {m.samples.map((s, ri) => (
                      <tr key={s.id} className="border-t border-lavender/25">
                        <td className="whitespace-nowrap py-2 pr-2 font-mono text-ink">{s.id}</td>
                        {m.values[ri].map((val, ci) => (
                          <td key={ci} className="px-2 py-2 text-mut">
                            {val.toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-[11px] text-mut">Units: {m.units}</p>
              </div>
            )}
          </DataState>
        </Card>

        <Card>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-ink">
            <Sparkles size={16} className="text-cyan" />
            PCA Cohort Projection
          </h3>
          <DataState st={pca}>
            {(d) => (
              <>
                <div className="h-60">
                  <ResponsiveContainer>
                    <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(196 181 253 / 0.35)" />
                      <XAxis type="number" dataKey="pc1" name="PC1" stroke={axisStroke} fontSize={11} />
                      <YAxis type="number" dataKey="pc2" name="PC2" stroke={axisStroke} fontSize={11} />
                      <Tooltip contentStyle={tip.contentStyle} cursor={{ strokeDasharray: '3 3' }} />
                      <Legend />
                      {Object.entries(pcaGroups).map(([st, pts]) => (
                        <Scatter key={st} name={st} data={pts} fill={COLORS[st] ?? '#9B7CF6'} />
                      ))}
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-1 text-[11px] text-mut">
                  PC1: {(d.explained_variance[0] * 100).toFixed(1)}% · PC2: {(d.explained_variance[1] * 100).toFixed(1)}% variance ({d.n_genes_used} top-variance genes)
                </p>
              </>
            )}
          </DataState>
        </Card>
      </div>
    </>
  );
}

export function Preprocessing() {
  const { guard, confirm, toast, preview } = useApp();
  const [p, setP] = useState({
    variance_threshold: 0.1,
    exclude_pam50: true,
    top_k_features: 500,
    include_normal_like: true,
    min_detect_fraction: 0.05,
    test_size: 0.2,
  });
  const [run, setRun] = useState(false);
  const [r, setR] = useState<PreprocessResult | null>(preview ? S.pre : null);

  useEffect(() => {
    if (preview) setR(S.pre);
  }, [preview]);

  const go = async () => {
    if (guard() || !(await confirm('Run preprocessing with these settings?'))) return;
    setRun(true);
    try {
      setR(await api.preprocess(p));
      toast('Preprocessing finished', 'ok');
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setRun(false);
    }
  };

  return (
    <>
      <PageHead
        title="Genomic Preprocessing"
        sub="Configure quality filtering, PAM50 exclusion, and leakage-free ANOVA feature selection."
        icon={<Filter size={22} />}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4">
          <label className="block text-sm">
            Variance threshold: <b className="text-accent">{p.variance_threshold}</b>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={p.variance_threshold}
              onChange={(e) => setP({ ...p, variance_threshold: +e.target.value })}
              className="mt-1 w-full accent-accent"
            />
          </label>
          <label className="block text-sm">
            Top-K features: <b className="text-pink">{p.top_k_features}</b>
            <input
              type="range"
              min={50}
              max={5000}
              step={50}
              value={p.top_k_features}
              onChange={(e) => setP({ ...p, top_k_features: +e.target.value })}
              className="mt-1 w-full accent-pink"
            />
          </label>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label>
              Min detect fraction
              <input
                type="number"
                step={0.01}
                min={0}
                max={0.5}
                value={p.min_detect_fraction}
                onChange={(e) => setP({ ...p, min_detect_fraction: +e.target.value })}
                className="mt-1 w-full"
              />
            </label>
            <label>
              Test split size
              <input
                type="number"
                step={0.05}
                min={0.1}
                max={0.5}
                value={p.test_size}
                onChange={(e) => setP({ ...p, test_size: +e.target.value })}
                className="mt-1 w-full"
              />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={p.exclude_pam50}
              onChange={(e) => setP({ ...p, exclude_pam50: e.target.checked })}
              className="accent-accent"
            />
            Exclude PAM50 signature genes (prevents circularity)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={p.include_normal_like}
              onChange={(e) => setP({ ...p, include_normal_like: e.target.checked })}
              className="accent-accent"
            />
            Include Normal-like subtype
          </label>
          <Btn onClick={go} disabled={run}>
            <Play size={16} />
            {run ? 'Running…' : 'Run preprocessing'}
          </Btn>
          {run && (
            <div className="h-2 overflow-hidden rounded-full bg-lilac">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-accent via-pink to-cyan" />
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-3 font-semibold text-ink">Before and after</h3>
          {r?.before && r.after ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              {(['before', 'after'] as const).map((k) => (
                <div
                  key={k}
                  className={`rounded-2xl border p-4 ${k === 'before'
                    ? 'border-lavender/35 bg-lilac/40'
                    : 'border-lightblue/50 bg-ice/55'
                    }`}
                >
                  <div className="text-xs font-semibold uppercase tracking-wide text-mut">{k}</div>
                  <div className="mt-1 font-display text-lg font-bold text-ink">
                    {r[k]!.samples.toLocaleString()} samples
                  </div>
                  <div className="text-sm text-mut">{r[k]!.genes.toLocaleString()} genes</div>
                </div>
              ))}
            </div>
          ) : (
            <Empty msg="Run preprocessing to see statistics from your backend." />
          )}
          {r?.split && (
            <p className="mt-3 text-xs text-ink">
              Stratified split: <b>{r.split.train}</b> train / <b>{r.split.test}</b> held-out test
            </p>
          )}
          {r?.message && <p className="mt-2 text-xs text-mut">{r.message}</p>}
        </Card>
      </div>

      {r?.stages && r.stages.length > 0 && (
        <Card className="mt-4">
          <h3 className="mb-3 font-semibold text-ink">Pipeline stages breakdown</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-mut">
                <tr>
                  <th className="py-2">Stage</th>
                  <th>Samples</th>
                  <th>Genes</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {r.stages.map((s, i) => (
                  <tr key={i} className="border-t border-lavender/25">
                    <td className="py-2 font-medium text-ink">{s.name}</td>
                    <td className="text-accent font-medium">{s.samples.toLocaleString()}</td>
                    <td className="text-pink font-medium">{s.genes.toLocaleString()}</td>
                    <td className="text-xs text-mut">{s.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

export function Training() {
  const { guard, confirm, toast } = useApp();
  const [sel, setSel] = useState<ModelKey[]>(['logistic_regression', 'svm', 'random_forest']);
  const [ts, setTs] = useState(0.2);
  const [cvFolds, setCvFolds] = useState(5);
  const [tune, setTune] = useState(true);
  const [computeShap, setComputeShap] = useState(true);
  const [prm, setPrm] = useState({ lr_C: 1, svm_kernel: 'rbf', rf_estimators: 200 });
  const [st, setSt] = useState<TrainStatus | null>(null);
  const [id, setId] = useState('');

  useEffect(() => {
    if (!id) return;
    const i = setInterval(async () => {
      try {
        const s = await api.trainStatus(id);
        setSt(s);
        if (s.state === 'done' || s.state === 'failed') {
          clearInterval(i);
          toast(`Training ${s.state}`, s.state === 'done' ? 'ok' : 'err');
        }
      } catch (e) {
        clearInterval(i);
        toast((e as Error).message, 'err');
      }
    }, 1500);
    return () => clearInterval(i);
  }, [id, toast]);

  const go = async () => {
    if (guard() || !sel.length || !(await confirm('Start training the selected models?'))) return;
    try {
      setSt(null);
      setId(
        (
          await api.train({
            models: sel,
            test_size: ts,
            tune,
            cv_folds: cvFolds,
            compute_shap: computeShap,
            params: prm,
          })
        ).id
      );
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  return (
    <>
      <PageHead
        title="Model Training Lab"
        sub="Configure cross-validated classifiers with optional tuning and SHAP computation."
        icon={<FlaskConical size={22} />}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-mut">Models</p>
            {MODELS.map(([l, k]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl border border-lavender/25 bg-lilac/25 px-3 py-2 text-sm text-ink">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={sel.includes(k)}
                  onChange={(e) => setSel(e.target.checked ? [...sel, k] : sel.filter((x) => x !== k))}
                />
                {l}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label>
              Test size
              <input
                type="number"
                step={0.05}
                min={0.1}
                max={0.5}
                value={ts}
                onChange={(e) => setTs(+e.target.value)}
                className="mt-1 w-full"
              />
            </label>
            <label>
              CV folds
              <input
                type="number"
                step={1}
                min={2}
                max={10}
                value={cvFolds}
                onChange={(e) => setCvFolds(+e.target.value)}
                className="mt-1 w-full"
              />
            </label>
            <label>
              LR C
              <input
                type="number"
                step={0.1}
                value={prm.lr_C}
                onChange={(e) => setPrm({ ...prm, lr_C: +e.target.value })}
                className="mt-1 w-full"
              />
            </label>
            <label>
              SVM kernel
              <select
                value={prm.svm_kernel}
                onChange={(e) => setPrm({ ...prm, svm_kernel: e.target.value })}
                className="mt-1 w-full"
              >
                {['rbf', 'linear', 'poly'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="col-span-2">
              RF trees
              <input
                type="number"
                step={50}
                value={prm.rf_estimators}
                onChange={(e) => setPrm({ ...prm, rf_estimators: +e.target.value })}
                className="mt-1 w-full"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2 text-ink">
              <input type="checkbox" checked={tune} onChange={(e) => setTune(e.target.checked)} className="accent-accent" />
              Hyperparameter grid search
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={computeShap}
                onChange={(e) => setComputeShap(e.target.checked)}
                className="accent-pink"
              />
              Compute SHAP values
            </label>
          </div>
          <Btn onClick={go} disabled={!sel.length}>
            <Play size={16} />
            Start training
          </Btn>
        </Card>

        <Card>
          <h3 className="mb-2 font-semibold text-ink">Progress and logs</h3>
          {st ? (
            <>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span>
                  Status: <b className="capitalize text-accent">{st.state}</b>
                </span>
                <span className="text-xs text-mut">{st.progress}%</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-lilac/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent via-pink to-cyan transition-all"
                  style={{ width: `${st.progress}%` }}
                />
              </div>
              {st.error && <p className="mt-2 text-xs text-rose">{st.error}</p>}
              <pre className="mt-3 max-h-60 overflow-auto rounded-2xl border border-lavender/30 bg-bg/80 p-3 text-xs text-mut">
                {st.logs.join('\n') || 'No log output.'}
              </pre>
            </>
          ) : (
            <Empty msg="No training run yet." />
          )}
        </Card>
      </div>
    </>
  );
}

export function Comparison() {
  const c = useData(api.compare, S.compare);
  return (
    <>
      <PageHead
        title="Model Comparison"
        sub="Metrics, per-class breakdown and confusion matrices from the comparison endpoint."
        icon={<GitCompare size={22} />}
      />
      <DataState st={c} empty="No trained models to compare.">
        {(d) => {
          const b = best(d);
          const bestEntry = d.models.find((m) => m.model === b);
          return (
            <>
              <Card>
                {d.selection_basis && <p className="mb-3 text-xs text-mut">{d.selection_basis}</p>}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-mut">
                      <tr>
                        <th className="py-2">Model</th>
                        <th>CV F1</th>
                        <th>Accuracy</th>
                        <th>Bal. Acc</th>
                        <th>Precision</th>
                        <th>Recall</th>
                        <th>Macro F1</th>
                        <th>ROC-AUC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.models.map((m) => (
                        <tr
                          key={m.model}
                          className={`border-t border-lavender/25 ${m.model === b ? 'bg-lilac/30 font-medium text-ink' : 'text-ink'
                            }`}
                        >
                          <td className="py-2.5 font-semibold">
                            {m.model}
                            {m.model === b && (
                              <span className="ml-2 rounded-full bg-gradient-to-r from-accent to-pink px-2 py-0.5 text-[10px] font-bold text-white">
                                ★ Best
                              </span>
                            )}
                          </td>
                          <td>{m.cv_f1_macro !== undefined ? pct(m.cv_f1_macro) : '—'}</td>
                          <td>{pct(m.accuracy)}</td>
                          <td>{m.balanced_accuracy !== undefined ? pct(m.balanced_accuracy) : '—'}</td>
                          <td>{pct(m.precision)}</td>
                          <td>{pct(m.recall)}</td>
                          <td>{pct(m.f1)}</td>
                          <td>{m.roc_auc_ovr_macro ? pct(m.roc_auc_ovr_macro) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="mt-4">
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={d.models}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(196 181 253 / 0.3)" />
                      <XAxis dataKey="model" stroke={axisStroke} fontSize={12} />
                      <YAxis domain={[0, 1]} stroke={axisStroke} fontSize={12} />
                      <Tooltip {...tip} />
                      <Legend />
                      <Bar dataKey="accuracy" fill="#9B7CF6" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="precision" fill="#60BDF8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="recall" fill="#34D399" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="f1" fill="#F472B6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {d.models
                  .filter((m) => m.confusion_matrix)
                  .map((m) => {
                    const cm = m.confusion_matrix!;
                    const mx = Math.max(...cm.flat(), 1);
                    const lbls = m.classes ?? d.labels ?? [];
                    return (
                      <Card key={m.model}>
                        <h4 className="mb-2 text-sm font-semibold text-ink">{m.model}: confusion matrix</h4>
                        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cm.length}, 1fr)` }}>
                          {cm.flat().map((v, i) => {
                            const intensity = 0.08 + (0.78 * v) / mx;
                            return (
                              <div
                                key={i}
                                className="grid h-10 place-items-center rounded-lg text-xs font-medium"
                                style={{
                                  background: `rgb(155 124 246 / ${intensity})`,
                                  color: intensity > 0.5 ? '#ffffff' : 'rgb(var(--text))',
                                }}
                              >
                                {v}
                              </div>
                            );
                          })}
                        </div>
                        <p className="mt-2 text-[11px] text-mut">
                          Rows: actual · Columns: predicted{lbls.length ? ` (${lbls.join(', ')})` : ''}
                        </p>
                      </Card>
                    );
                  })}
              </div>

              {bestEntry?.per_class && (
                <Card className="mt-4">
                  <h4 className="mb-3 text-sm font-semibold text-ink">
                    Per-subtype test metrics ({bestEntry.model})
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-left text-mut">
                        <tr>
                          <th className="py-1.5">Subtype</th>
                          <th>Precision</th>
                          <th>Recall</th>
                          <th>F1</th>
                          <th>ROC-AUC</th>
                          <th>Support</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(bestEntry.per_class).map(([cls, val]) => (
                          <tr key={cls} className="border-t border-lavender/25">
                            <td className="py-2">
                              <Badge color={COLORS[cls] ?? '#9B7CF6'}>{cls}</Badge>
                            </td>
                            <td>{pct(val.precision)}</td>
                            <td>{pct(val.recall)}</td>
                            <td>{pct(val.f1)}</td>
                            <td>{val.roc_auc ? pct(val.roc_auc) : '—'}</td>
                            <td className="text-mut">{val.support}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </>
          );
        }}
      </DataState>
    </>
  );
}

function SamplePick({
  onPick,
  defaultModel = 'logistic_regression',
}: {
  onPick: (id: string, model: string) => void;
  defaultModel?: string;
}) {
  const [source, setSource] = useState<'unlabeled' | 'test'>('test');
  const sm = useData(
    () => (source === 'unlabeled' ? api.unlabeledSamples(250) : api.testSamples()),
    S.samples.map((s) => ({ id: s.id })),
    [source]
  );
  const [id, setId] = useState('');
  const [model, setModel] = useState(defaultModel);
  useEffect(() => {
    setId('');
  }, [source]);
  return (
    <Card className="flex flex-wrap items-end gap-3">
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-mut">Cohort</span>
        <select value={source} onChange={(e) => setSource(e.target.value as 'unlabeled' | 'test')} className="block">
          <option value="test">Test samples (IDs only)</option>
          <option value="unlabeled">Unlabeled samples (no subtype)</option>
        </select>
      </label>
      <DataState st={sm} empty="No samples returned.">
        {(d) => (
          <>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-mut">Sample</span>
              <select value={id} onChange={(e) => setId(e.target.value)} className="block min-w-[200px]">
                <option value="">Select…</option>
                {d.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-mut">Model</span>
              <select value={model} onChange={(e) => setModel(e.target.value)} className="block">
                {MODELS.map(([l, k]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <Btn disabled={!id} onClick={() => onPick(id, model)}>
              <Play size={16} />
              Run
            </Btn>
          </>
        )}
      </DataState>
    </Card>
  );
}

export function Predict() {
  const { guard, toast, preview } = useApp();
  const [r, setR] = useState<Prediction | null>(null);
  const [revealActual, setRevealActual] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customJson, setCustomJson] = useState('');

  useEffect(() => {
    setR(preview ? S.pred : null);
  }, [preview]);

  const go = async (id: string, model: string) => {
    if (guard()) return;
    try {
      setRevealActual(false);
      setR(await api.predict({ sample_id: id, model }));
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const goCustom = async () => {
    if (guard()) return;
    try {
      const expr = JSON.parse(customJson);
      setR(await api.predict({ expression: expr }));
      toast('Custom prediction finished', 'ok');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  return (
    <>
      <PageHead
        title="Cancer Subtype Prediction"
        sub="Predict PAM50 molecular subtypes with calibrated probabilities and gene-level explanations."
        icon={<Crosshair size={22} />}
      >
        <Btn v="ghost" onClick={() => setShowCustom(!showCustom)}>
          {showCustom ? 'Hide custom JSON' : 'Custom expression JSON'}
        </Btn>
      </PageHead>

      <SamplePick onPick={go} />

      {showCustom && (
        <Card className="mt-4">
          <p className="mb-2 text-xs text-mut">Paste a JSON object mapping gene symbols to log2(RSEM+1) expression values.</p>
          <textarea
            rows={4}
            value={customJson}
            onChange={(e) => setCustomJson(e.target.value)}
            placeholder='{"KRT6B": 3.4, "CRYAB": 6.1, ...}'
            className="w-full font-mono text-xs"
          />
          <Btn className="mt-2" onClick={goCustom} disabled={!customJson.trim()}>
            <Play size={15} />
            Predict custom sample
          </Btn>
        </Card>
      )}

      {r ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <div className="text-xs font-semibold uppercase tracking-wide text-mut">Predicted subtype</div>
            <div className="mt-1 font-display text-4xl font-bold" style={{ color: COLORS[r.subtype] ?? '#9B7CF6' }}>
              {r.subtype}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink">
              <span>
                Confidence: <b>{pct(r.confidence)}</b>
              </span>
              {r.actual ? (
                revealActual ? (
                  <>
                    <span>
                      · Actual: <b>{r.actual}</b>
                    </span>
                    <Badge color={r.actual === r.subtype ? '#34D399' : '#FB7185'}>
                      {r.actual === r.subtype ? 'match' : 'mismatch'}
                    </Badge>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealActual(true)}
                    className="rounded-full border border-lavender/50 bg-lilac/40 px-2.5 py-0.5 text-xs font-medium text-accent hover:bg-lilac"
                  >
                    Reveal ground-truth label
                  </button>
                )
              ) : (
                <Badge color="#60BDF8">Unlabeled sample</Badge>
              )}
            </div>
            {r.explanation && (
              <p className="mt-3 rounded-xl border border-lavender/30 bg-lilac/30 p-3 text-xs leading-relaxed text-ink">
                {r.explanation}
              </p>
            )}
            {r.warnings?.length ? (
              <div className="mt-2 text-xs text-pink">{r.warnings.join(' ')}</div>
            ) : null}
            {r.top_genes && r.top_genes.length > 0 && (
              <div className="mt-4 text-sm">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-mut">Top contributing genes</div>
                {r.top_genes.map((g) => (
                  <div key={g.gene} className="flex justify-between border-t border-lavender/25 py-1.5">
                    <span className="font-medium text-ink">{g.gene}</span>
                    <span className={g.contribution >= 0 ? 'font-semibold text-ok' : 'font-semibold text-rose'}>
                      {g.contribution >= 0 ? '+' : ''}
                      {g.contribution.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h3 className="mb-2 font-semibold text-ink">Probability distribution</h3>
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={dist(r.probabilities)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(196 181 253 / 0.3)" />
                  <XAxis dataKey="name" stroke={axisStroke} fontSize={12} />
                  <YAxis domain={[0, 1]} stroke={axisStroke} fontSize={12} />
                  <Tooltip {...tip} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {dist(r.probabilities).map((x) => (
                      <Cell key={x.name} fill={COLORS[x.name] ?? '#C4B5FD'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      ) : (
        <div className="mt-4">
          <Empty msg="Pick a sample and model, then run a prediction." />
        </div>
      )}
    </>
  );
}

export function Shap() {
  const [gModel, setGModel] = useState<string>('');
  const [stacked, setStacked] = useState(false);
  const g = useData(() => api.explainGlobal(gModel || undefined, 15), S.shapG, [gModel]);
  const { guard, toast, preview, theme } = useApp();
  const [l, setL] = useState<ShapLocal | null>(null);
  const [targetClass, setTargetClass] = useState('');

  useEffect(() => {
    setL(preview ? S.shapL : null);
  }, [preview]);

  const go = async (id: string, model: string) => {
    if (guard()) return;
    try {
      setL(await api.explain({ sample_id: id, model, target_class: targetClass || undefined }));
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const loc = l ? [...l.contributions].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) : [];

  return (
    <>
      <PageHead
        title="SHAP Explainability Studio"
        sub="Global feature importance and per-sample gene attributions."
        icon={<Sparkles size={22} />}
      >
        <div className="flex flex-wrap items-center gap-2">
          <select value={gModel} onChange={(e) => setGModel(e.target.value)} className="text-xs">
            <option value="">Best model</option>
            {MODELS.map(([lbl, k]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <Btn v="ghost" onClick={() => setStacked(!stacked)} className="text-xs">
            {stacked ? 'Total bar view' : 'Per-class stacked view'}
          </Btn>
        </div>
      </PageHead>

      <Card>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-ink">Global feature importance</h3>
          {g.data?.explainer && (
            <Badge color="#9B7CF6">
              {g.data.explainer} {g.data.approximate ? '(approx.)' : '(exact)'}
            </Badge>
          )}
        </div>
        <DataState st={g}>
          {(d) => {
            const chartData = d.features.map((f) => ({
              gene: f.gene,
              importance: f.importance,
              ...(f.per_class ?? {}),
            }));
            const classes = d.classes ?? Object.keys(COLORS);
            return (
              <>
                <div className="h-72">
                  <ResponsiveContainer>
                    <BarChart data={chartData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(196 181 253 / 0.28)" />
                      <XAxis type="number" stroke={axisStroke} fontSize={11} />
                      <YAxis type="category" dataKey="gene" width={78} stroke={axisStroke} fontSize={11} />
                      <Tooltip {...tip} />
                      {stacked && d.features[0]?.per_class ? (
                        <>
                          <Legend />
                          {classes.map((cls) => (
                            <Bar key={cls} dataKey={cls} stackId="a" fill={COLORS[cls] ?? '#C4B5FD'} />
                          ))}
                        </>
                      ) : (
                        <Bar dataKey="importance" fill="#9B7CF6" radius={[0, 6, 6, 0]} />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {d.units && <p className="mt-2 text-xs text-mut">Units: {d.units}</p>}
              </>
            );
          }}
        </DataState>
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1">
          <SamplePick onPick={go} />
        </div>
        <label className="text-xs text-mut">
          Target class
          <select value={targetClass} onChange={(e) => setTargetClass(e.target.value)} className="ml-2">
            <option value="">Predicted</option>
            {Object.keys(COLORS).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card className="mt-4">
        <h3 className="mb-2 font-semibold text-ink">
          Local explanation (positive in mint, negative in rose)
          {l?.base_value !== undefined && (
            <span className="ml-2 text-xs font-normal text-mut">base value {l.base_value.toFixed(3)}</span>
          )}
        </h3>
        {l ? (
          <div style={{ height: Math.max(200, loc.length * 36) }}>
            <ResponsiveContainer>
              <BarChart data={loc} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(196 181 253 / 0.28)" />
                <XAxis type="number" stroke={axisStroke} fontSize={11} />
                <YAxis type="category" dataKey="gene" width={78} stroke={axisStroke} fontSize={11} />
                <Tooltip {...tip} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {loc.map((x) => (
                    <Cell key={x.gene} fill={x.value >= 0 ? '#34D399' : '#FB7185'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty msg="Select a sample to explain." />
        )}
        {!preview && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-lavender/25 pt-3 text-xs">
            <a
              href={api.explainPlotUrl('bar', gModel || undefined, undefined, theme)}
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:underline"
            >
              Open SHAP bar plot PNG <ExternalLink size={11} className="inline" />
            </a>
          </div>
        )}
      </Card>
      <ShapAssistant model={gModel || undefined} localShap={l} />
    </>
  );
}

export function Biomarkers() {
  const [model, setModel] = useState('');
  const b = useData(() => api.biomarkers(model || undefined, 100), S.bio, [model]);
  const { toast, preview } = useApp();
  const [q, setQ] = useState('');
  const [sub, setSub] = useState('All');
  const [k, setK] = useState<'importance' | 'f_statistic' | 'p_value'>('importance');

  const rows = useMemo(
    () =>
      (b.data ?? [])
        .filter((r) => r.gene.toLowerCase().includes(q.toLowerCase()) && (sub === 'All' || r.subtype === sub))
        .sort((x, y) => (k === 'p_value' ? x.p_value - y.p_value : y[k] - x[k])),
    [b.data, q, sub, k]
  );

  const csv = () => {
    const h = 'gene,subtype,shap_subtype,importance,f_statistic,p_value,q_value,test_p_value,direction,function';
    const body = rows.map((r) =>
      [
        r.gene,
        r.subtype,
        r.shap_subtype ?? '',
        r.importance,
        r.f_statistic,
        r.p_value,
        r.q_value ?? '',
        r.test_p_value ?? '',
        `"${r.direction ?? ''}"`,
        `"${r.function ?? ''}"`,
      ].join(',')
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[h, ...body].join('\n')], { type: 'text/csv' }));
    a.download = 'oncolens_biomarkers.csv';
    a.click();
    toast('CSV exported (current view)', 'ok');
  };

  return (
    <>
      <PageHead
        title="Biomarker Discovery"
        sub="Candidate predictive genes ranked by global SHAP importance and descriptive ANOVA statistics."
        icon={<Dna size={22} />}
      >
        <div className="flex flex-wrap gap-2">
          {!preview && (
            <a href={api.biomarkersCsvUrl(model || undefined, 100)}>
              <Btn v="ghost">
                <Download size={15} />
                Server CSV
              </Btn>
            </a>
          )}
          <Btn onClick={csv} disabled={!rows.length}>
            <Download size={16} />
            Export CSV
          </Btn>
        </div>
      </PageHead>

      {/* Subtle 3D biomarker visual banner */}
      <Card className="mb-4 flex flex-col items-center justify-between gap-4 bg-gradient-to-r from-ice/70 via-lilac/55 to-blush/65 sm:flex-row">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Research Discovery Notice</p>
          <p className="mt-1 max-w-2xl text-sm text-mut">
            These genes are computational predictors ranked by SHAP importance for the selected model — not clinically validated biomarkers. Use NCBI, GeneCards, PubMed, or Protein Atlas links to inspect biological function.
          </p>
        </div>
        <img
          src="/images/biomarker-3d.jpg"
          alt="3D crystalline biomarker molecule and magnifying glass"
          className="h-20 w-20 shrink-0 rounded-2xl border border-white/80 object-cover shadow-pastel animate-float-slow"
        />
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
            <input placeholder="Search gene" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <select value={sub} onChange={(e) => setSub(e.target.value)}>
            {['All', ...Object.keys(COLORS)].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Best model</option>
            {MODELS.map(([l, key]) => (
              <option key={key} value={key}>
                {l}
              </option>
            ))}
          </select>
          <select value={k} onChange={(e) => setK(e.target.value as typeof k)}>
            <option value="importance">Sort: importance</option>
            <option value="f_statistic">Sort: F-statistic</option>
            <option value="p_value">Sort: p-value</option>
          </select>
        </div>
        <DataState st={b} empty="No biomarkers returned.">
          {() =>
            rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-mut">
                    <tr>
                      <th className="py-2">Gene</th>
                      <th>Subtype</th>
                      <th>Importance</th>
                      <th>F</th>
                      <th>p-value</th>
                      <th>Function / Direction</th>
                      <th>Links</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.gene} className="border-t border-lavender/25">
                        <td className="py-2.5 font-semibold text-ink">{r.gene}</td>
                        <td>
                          <Badge color={COLORS[r.subtype] ?? '#9B7CF6'}>{r.subtype}</Badge>
                        </td>
                        <td>{r.importance.toFixed(3)}</td>
                        <td>{r.f_statistic.toFixed(1)}</td>
                        <td className="font-mono text-xs">{r.p_value.toExponential(1)}</td>
                        <td className="text-xs text-mut">
                          <div>{r.function || '—'}</div>
                          {r.direction && <div className="text-[11px] opacity-80">{r.direction}</div>}
                        </td>
                        <td className="space-x-2 whitespace-nowrap text-xs">
                          <a
                            className="font-medium text-accent hover:underline"
                            target="_blank"
                            rel="noreferrer"
                            href={`https://www.ncbi.nlm.nih.gov/gene/?term=${r.gene}`}
                          >
                            NCBI
                            <ExternalLink size={11} className="ml-0.5 inline" />
                          </a>
                          <a
                            className="font-medium text-pink hover:underline"
                            target="_blank"
                            rel="noreferrer"
                            href={`https://www.genecards.org/cgi-bin/carddisp.pl?gene=${r.gene}`}
                          >
                            GeneCards
                            <ExternalLink size={11} className="ml-0.5 inline" />
                          </a>
                          <a
                            className="font-medium text-cyan hover:underline"
                            target="_blank"
                            rel="noreferrer"
                            href={`https://pubmed.ncbi.nlm.nih.gov/?term=${r.gene}+AND+%22breast+cancer%22+AND+subtype`}
                          >
                            PubMed
                            <ExternalLink size={11} className="ml-0.5 inline" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty msg="No genes match the filters." />
            )
          }
        </DataState>
      </Card>
    </>
  );
}

export function Reports() {
  const list = useData(api.reports, [S.report]);
  const { guard, confirm, toast } = useApp();
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (guard() || !(await confirm('Generate a new research report?'))) return;
    setBusy(true);
    try {
      await api.generateReport();
      toast('Report generated', 'ok');
      list.retry();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (status?: string) => {
    if (status === 'approved') return <Badge color="#34D399"><CheckCircle2 size={11} />Approved</Badge>;
    if (status === 'needs_revision') return <Badge color="#FB7185"><AlertCircle size={11} />Needs Revision</Badge>;
    return <Badge color="#9B7CF6"><Clock size={11} />Pending Review</Badge>;
  };

  return (
    <>
      <PageHead
        title="Research Reports"
        sub="Generate and download structured PDF research reports with administrator review status."
        icon={<FileText size={22} />}
      >
        <Btn onClick={go} disabled={busy}>
          <FileText size={16} />
          {busy ? 'Generating…' : 'Generate report'}
        </Btn>
      </PageHead>
      <DataState st={list} empty="No report generated yet. Click Generate report above.">
        {(items) =>
          items.length ? (
            <div className="space-y-4">
              {items.map((d) => (
                <Card key={d.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-mut">
                      <b className="text-accent">{d.id}</b>
                      {statusBadge(d.review_status)}
                      <span>· {new Date(d.created_at).toLocaleString()}</span>
                      {d.generated_by && <span>· by {d.generated_by}</span>}
                    </div>
                    {d.url && (
                      <a href={d.url.startsWith('http') ? d.url : API_BASE + d.url} target="_blank" rel="noreferrer">
                        <Btn v="pink" className="py-1.5 text-xs">
                          <Download size={14} />
                          Download PDF
                        </Btn>
                      </a>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap rounded-2xl border border-lavender/30 bg-lilac/25 p-4 text-sm leading-relaxed text-ink">
                    {d.summary ?? 'No summary text returned.'}
                  </p>
                  {d.review_notes && (
                    <div className="mt-3 rounded-xl border border-lightblue/60 bg-ice/55 px-3 py-2 text-xs text-ink">
                      <b>Admin review note{d.reviewer_name ? ` (${d.reviewer_name})` : ''}:</b> {d.review_notes}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          ) : (
            <Empty msg="No report generated yet. Click Generate report above." />
          )
        }
      </DataState>
    </>
  );
}

export function About() {
  const T = [
    [
      'Overview',
      'OncoLens classifies breast cancer molecular subtypes (LumA, LumB, Basal, HER2, Normal) from TCGA-BRCA gene expression and explains every prediction at gene level.',
      Dna,
      'text-accent bg-lilac',
    ],
    [
      'Architecture',
      'Full-stack React 19 + TypeScript frontend connected to a Python FastAPI backend over REST with SQLite + JWT researcher authentication. Configured via VITE_API_BASE_URL.',
      ShieldCheck,
      'text-cyan bg-ice',
    ],
    [
      'Methodology',
      'Leakage-free preprocessing (variance filtering, PAM50 exclusion, train-only ANOVA feature selection), cross-validated classifiers (Logistic Regression, SVM, Random Forest), SHAP explanations, and biomarker ranking.',
      Sparkles,
      'text-pink bg-blush',
    ],
    [
      'Disclaimer',
      'Academic research use only. Not a medical device. Not for clinical diagnosis or treatment decisions.',
      Info,
      'text-accent bg-lilac/70',
    ],
  ] as const;

  return (
    <>
      <PageHead title="About OncoLens" sub="Platform architecture, methodology and academic research notice." icon={<Info size={22} />} />
      <div className="grid gap-4 md:grid-cols-2">
        {T.map(([t, d, I, cls]) => (
          <Card key={t}>
            <div className={`mb-3 grid h-10 w-10 place-items-center rounded-2xl ${cls}`}>
              <I size={19} />
            </div>
            <h3 className="font-display font-bold text-ink">{t}</h3>
            <p className="mt-1 text-sm text-mut">{d}</p>
          </Card>
        ))}
      </div>
    </>
  );
}
