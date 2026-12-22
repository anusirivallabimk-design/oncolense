import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  ScrollText,
  FileCheck2,
  RefreshCw,
  Download,
  Save,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { api, API_BASE } from '../services/api';
import { useApp } from '../context';
import { Badge, Btn, Card, Empty, PageHead } from '../components/ui';
import type { ActivityLog, Report, UserProfile } from '../types';

const MODULE_META: { key: string; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'dataset', label: 'Dataset' },
  { key: 'preprocessing', label: 'Preprocessing' },
  { key: 'training', label: 'Training' },
  { key: 'comparison', label: 'Comparison' },
  { key: 'predict', label: 'Prediction' },
  { key: 'shap', label: 'SHAP' },
  { key: 'biomarkers', label: 'Biomarkers' },
  { key: 'reports', label: 'Reports' },
  { key: 'about', label: 'About' },
];

const ROLES = [
  'Administrator',
  'Lead Researcher',
  'Researcher',
  'Bioinformatician',
  'Data Scientist',
  'Clinician (Research)',
  'Student',
];

type Tab = 'users' | 'logs' | 'reports';

const reviewBadge = (status?: string) => {
  if (status === 'approved') return <Badge color="#34D399"><CheckCircle2 size={11} />Approved</Badge>;
  if (status === 'needs_revision') return <Badge color="#FB7185"><AlertCircle size={11} />Needs Revision</Badge>;
  return <Badge color="#9B7CF6"><Clock size={11} />Pending Review</Badge>;
};

export default function Admin() {
  const { toast, guard, user: currentUser, refreshUser } = useApp();
  const [tab, setTab] = useState<Tab>('users');

  // Users state
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [drafts, setDrafts] = useState<Record<number, { role: string; modules: string[] }>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Logs state
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [logModule, setLogModule] = useState('all');
  const [logQ, setLogQ] = useState('');
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Reports state
  const [reports, setReports] = useState<Report[]>([]);
  const [revDrafts, setRevDrafts] = useState<Record<string, { status: 'pending' | 'approved' | 'needs_revision'; notes: string }>>({});
  const [savingRep, setSavingRep] = useState<string | null>(null);
  const [loadingReps, setLoadingReps] = useState(false);

  const loadUsers = async () => {
    if (guard()) return;
    setLoadingUsers(true);
    try {
      const list = await api.adminUsers();
      setUsers(list);
      const next: Record<number, { role: string; modules: string[] }> = {};
      for (const u of list) {
        next[u.id] = { role: u.role, modules: [...(u.allowed_modules ?? [])] };
      }
      setDrafts(next);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setLoadingUsers(false);
    }
  };

  const loadLogs = async () => {
    if (guard()) return;
    setLoadingLogs(true);
    try {
      const res = await api.adminLogs({ module: logModule, q: logQ, limit: 200 });
      setLogs(res.items);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setLoadingLogs(false);
    }
  };

  const loadReports = async () => {
    if (guard()) return;
    setLoadingReps(true);
    try {
      const res = await api.adminReports();
      setReports(res.items);
      const next: Record<string, { status: 'pending' | 'approved' | 'needs_revision'; notes: string }> = {};
      for (const r of res.items) {
        next[r.id] = { status: r.review_status ?? 'pending', notes: r.review_notes ?? '' };
      }
      setRevDrafts(next);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setLoadingReps(false);
    }
  };

  useEffect(() => {
    if (tab === 'users') loadUsers();
    if (tab === 'logs') loadLogs();
    if (tab === 'reports') loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const toggleMod = (uid: number, key: string) => {
    setDrafts((prev) => {
      const cur = prev[uid] ?? { role: 'Researcher', modules: [] };
      const has = cur.modules.includes(key);
      const nextMods = has ? cur.modules.filter((m) => m !== key) : [...cur.modules, key];
      return { ...prev, [uid]: { ...cur, modules: nextMods } };
    });
  };

  const saveUser = async (u: UserProfile) => {
    const d = drafts[u.id];
    if (!d) return;
    setSavingId(u.id);
    try {
      const upd = await api.adminUpdatePermissions(u.id, {
        role: d.role,
        allowed_modules: d.modules,
        is_admin: d.role === 'Administrator',
      });
      setUsers((list) => list.map((x) => (x.id === u.id ? upd : x)));
      setDrafts((prev) => ({
        ...prev,
        [u.id]: { role: upd.role, modules: [...(upd.allowed_modules ?? [])] },
      }));
      if (currentUser?.id === u.id) await refreshUser();
      toast(`Permissions updated for ${u.name}`, 'ok');
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setSavingId(null);
    }
  };

  const saveReview = async (rid: string) => {
    const d = revDrafts[rid];
    if (!d) return;
    setSavingRep(rid);
    try {
      await api.adminReviewReport(rid, { status: d.status, notes: d.notes });
      toast(`Review saved for ${rid}`, 'ok');
      await loadReports();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setSavingRep(null);
    }
  };

  const exportLogsCsv = () => {
    const h = 'id,created_at,user_name,user_email,module,action,status,details';
    const body = logs.map((l) =>
      [l.id, l.created_at, `"${l.user_name ?? ''}"`, l.user_email ?? '', l.module, `"${l.action}"`, l.status, `"${(l.details ?? '').replace(/"/g, '""')}"`].join(',')
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[h, ...body].join('\n')], { type: 'text/csv' }));
    a.download = 'oncolens_activity_logs.csv';
    a.click();
    toast('Activity logs CSV exported', 'ok');
  };

  return (
    <>
      <PageHead
        title="Admin Control Panel"
        sub="Manage user module permissions, monitor system activity logs, and review generated research reports."
        icon={<ShieldCheck size={22} />}
      />

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { key: 'users', label: 'User Permissions', icon: Users },
          { key: 'logs', label: 'Activity Logs', icon: ScrollText },
          { key: 'reports', label: 'Report Reviews', icon: FileCheck2 },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as Tab)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
              tab === t.key
                ? 'bg-gradient-to-r from-accent via-pink/90 to-cyan text-white shadow-pastel'
                : 'border border-lavender/45 bg-card/80 text-ink hover:bg-lilac/45'
            }`}
          >
            <t.icon size={15} />
            {t.label}
          </button>
        ))}
      </div>

      {/* USERS & PERMISSIONS */}
      {tab === 'users' && (
        <Card>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-ink">Accounts & Module Access</h3>
              <p className="text-xs text-mut">
                Toggle which features each user (Researcher, Student, Scientist, Clinician) can access.
              </p>
            </div>
            <Btn v="ghost" onClick={loadUsers} disabled={loadingUsers}>
              <RefreshCw size={14} className={loadingUsers ? 'animate-spin' : ''} />
              Refresh
            </Btn>
          </div>
          {users.length ? (
            <div className="space-y-4">
              {users.map((u) => {
                const d = drafts[u.id] ?? { role: u.role, modules: u.allowed_modules ?? [] };
                const isAdminRow = d.role === 'Administrator' || u.is_admin;
                return (
                  <div
                    key={u.id}
                    className="rounded-2xl border border-lavender/35 bg-bg/50 p-4 transition hover:border-accent/45"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{u.name}</span>
                          {u.is_admin && <Badge color="#F472B6">Admin</Badge>}
                          <span className="text-xs text-mut">{u.email}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-mut">
                          {u.institution} · Last login: {u.last_login ? new Date(u.last_login).toLocaleString() : 'Never'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={d.role}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [u.id]: { ...d, role: e.target.value },
                            }))
                          }
                          className="text-xs"
                          disabled={u.email === 'admin@oncolens.ai'}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <Btn
                          onClick={() => saveUser(u)}
                          disabled={savingId === u.id}
                          className="py-1.5 text-xs"
                        >
                          <Save size={13} />
                          {savingId === u.id ? 'Saving…' : 'Save access'}
                        </Btn>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {MODULE_META.map((m) => {
                        const active = isAdminRow || d.modules.includes(m.key);
                        return (
                          <button
                            key={m.key}
                            type="button"
                            disabled={isAdminRow && u.email === 'admin@oncolens.ai'}
                            onClick={() => toggleMod(u.id, m.key)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                              active
                                ? 'border-accent/50 bg-gradient-to-r from-lilac via-blush to-ice text-ink shadow-sm dark:from-accent/30 dark:to-cyan/25'
                                : 'border-lavender/30 bg-card/50 text-mut hover:border-accent/40 hover:text-ink'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty msg={loadingUsers ? 'Loading accounts…' : 'No accounts found.'} />
          )}
        </Card>
      )}

      {/* ACTIVITY LOGS */}
      {tab === 'logs' && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-1 flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
                <input
                  value={logQ}
                  onChange={(e) => setLogQ(e.target.value)}
                  placeholder="Search user, action, details…"
                  className="w-full pl-9 text-xs"
                />
              </div>
              <select value={logModule} onChange={(e) => setLogModule(e.target.value)} className="text-xs">
                <option value="all">All modules</option>
                {['auth', 'admin', 'preprocessing', 'training', 'predict', 'shap', 'reports'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <Btn v="ghost" onClick={loadLogs} disabled={loadingLogs} className="text-xs">
                <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} />
                Apply
              </Btn>
            </div>
            <Btn v="ghost" onClick={exportLogsCsv} disabled={!logs.length} className="text-xs">
              <Download size={13} />
              Export CSV
            </Btn>
          </div>
          {logs.length ? (
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-mut">
                  <tr>
                    <th className="py-2">Time</th>
                    <th>User</th>
                    <th>Module</th>
                    <th>Action</th>
                    <th>Details</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-t border-lavender/25">
                      <td className="whitespace-nowrap py-2 text-mut">{new Date(l.created_at).toLocaleString()}</td>
                      <td className="pr-2">
                        <div className="font-medium text-ink">{l.user_name || 'Guest'}</div>
                        <div className="text-[11px] text-mut">{l.user_email || ''}</div>
                      </td>
                      <td>
                        <Badge color="#9B7CF6">{l.module}</Badge>
                      </td>
                      <td className="pr-2 font-medium text-ink">{l.action}</td>
                      <td className="max-w-xs truncate text-mut" title={l.details ?? ''}>
                        {l.details || '—'}
                      </td>
                      <td>
                        <Badge color={l.status === 'ok' ? '#34D399' : '#FB7185'}>{l.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty msg={loadingLogs ? 'Loading logs…' : 'No activity logs recorded yet.'} />
          )}
        </Card>
      )}

      {/* REPORT REVIEWS */}
      {tab === 'reports' && (
        <Card>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-ink">Generated Reports Review Queue</h3>
              <p className="text-xs text-mut">Inspect PDF reports, approve findings, or request revisions with notes.</p>
            </div>
            <Btn v="ghost" onClick={loadReports} disabled={loadingReps}>
              <RefreshCw size={14} className={loadingReps ? 'animate-spin' : ''} />
              Refresh
            </Btn>
          </div>
          {reports.length ? (
            <div className="space-y-4">
              {reports.map((r) => {
                const d = revDrafts[r.id] ?? { status: r.review_status ?? 'pending', notes: r.review_notes ?? '' };
                return (
                  <div key={r.id} className="rounded-2xl border border-lavender/35 bg-bg/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-accent">{r.id}</span>
                        {reviewBadge(r.review_status)}
                        <span className="text-xs text-mut">{new Date(r.created_at).toLocaleString()}</span>
                        {r.generated_by && <span className="text-xs text-mut">· by {r.generated_by}</span>}
                      </div>
                      {r.url && (
                        <a href={r.url.startsWith('http') ? r.url : API_BASE + r.url} target="_blank" rel="noreferrer">
                          <Btn v="pink" className="py-1.5 text-xs">
                            <Download size={13} />
                            View / Download PDF
                          </Btn>
                        </a>
                      )}
                    </div>
                    {r.summary && (
                      <p className="mt-2 whitespace-pre-wrap rounded-xl bg-lilac/25 p-3 text-xs text-ink">{r.summary}</p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select
                        value={d.status}
                        onChange={(e) =>
                          setRevDrafts((prev) => ({
                            ...prev,
                            [r.id]: { ...d, status: e.target.value as 'pending' | 'approved' | 'needs_revision' },
                          }))
                        }
                        className="text-xs"
                      >
                        <option value="pending">Pending Review</option>
                        <option value="approved">Approved</option>
                        <option value="needs_revision">Needs Revision</option>
                      </select>
                      <input
                        value={d.notes}
                        onChange={(e) =>
                          setRevDrafts((prev) => ({
                            ...prev,
                            [r.id]: { ...d, notes: e.target.value },
                          }))
                        }
                        placeholder="Add review notes for the researcher…"
                        className="min-w-[220px] flex-1 text-xs"
                      />
                      <Btn onClick={() => saveReview(r.id)} disabled={savingRep === r.id} className="py-1.5 text-xs">
                        <Save size={13} />
                        {savingRep === r.id ? 'Saving…' : 'Save review'}
                      </Btn>
                    </div>
                    {r.reviewer_name && r.reviewed_at && (
                      <p className="mt-2 text-[11px] text-mut">
                        Last reviewed by {r.reviewer_name} on {new Date(r.reviewed_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty msg={loadingReps ? 'Loading reports…' : 'No generated reports yet.'} />
          )}
        </Card>
      )}
    </>
  );
}
