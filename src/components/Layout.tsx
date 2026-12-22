import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Database,
  Filter,
  FlaskConical,
  GitCompare,
  Crosshair,
  Sparkles,
  Dna,
  FileText,
  Info,
  Bell,
  Search,
  Sun,
  Moon,
  Menu,
  ChevronsLeft,
  ChevronsRight,
  User,
  LogOut,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context';
import { api, API_BASE } from '../services/api';

export const NAV = [
  { key: 'overview', to: '/app', label: 'Overview Dashboard', icon: LayoutDashboard },
  { key: 'dataset', to: '/app/dataset', label: 'Dataset Explorer', icon: Database },
  { key: 'preprocessing', to: '/app/preprocessing', label: 'Genomic Preprocessing', icon: Filter },
  { key: 'training', to: '/app/training', label: 'Model Training Lab', icon: FlaskConical },
  { key: 'comparison', to: '/app/comparison', label: 'Model Comparison', icon: GitCompare },
  { key: 'predict', to: '/app/predict', label: 'Cancer Subtype Prediction', icon: Crosshair },
  { key: 'shap', to: '/app/shap', label: 'SHAP Explainability Studio', icon: Sparkles },
  { key: 'biomarkers', to: '/app/biomarkers', label: 'Biomarker Discovery', icon: Dna },
  { key: 'reports', to: '/app/reports', label: 'Research Reports', icon: FileText },
  { key: 'about', to: '/app/about', label: 'About OncoLens', icon: Info },
];

export default function Layout() {
  const { preview, setPreview, theme, toggleTheme, log, user, logout } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [col, setCol] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState('');
  const [panel, setPanel] = useState<'' | 'n' | 'u'>('');
  const [api_ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    setDrawer(false);
    setPanel('');
  }, [loc.pathname]);

  useEffect(() => {
    if (preview) {
      setOk(null);
      return;
    }
    let on = true;
    const f = () =>
      api
        .health()
        .then(() => on && setOk(true))
        .catch(() => on && setOk(false));
    f();
    const i = setInterval(f, 15000);
    return () => {
      on = false;
      clearInterval(i);
    };
  }, [preview]);

  const allowedSet = new Set(user?.allowed_modules ?? NAV.map((n) => n.key));
  const visibleNav = [
    ...NAV.filter((n) => user?.is_admin || allowedSet.has(n.key)),
    ...(user?.is_admin ? [{ key: 'admin', to: '/app/admin', label: 'Admin Control Panel', icon: ShieldCheck }] : []),
  ];
  const hits = q ? visibleNav.filter((n) => n.label.toLowerCase().includes(q.toLowerCase())) : [];
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'OL';

  const handleLogout = async () => {
    setPanel('');
    await logout();
    nav('/login');
  };

  const side = (
    <nav className="flex h-full flex-col gap-1 p-3">
      <Link to="/" className="mb-4 flex items-center gap-2.5 px-2 py-1 font-display text-lg font-bold text-ink">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent via-pink/80 to-cyan text-white shadow-pastel">
          <Dna size={18} />
        </span>
        {!col && (
          <span className="bg-gradient-to-r from-accent via-pink to-cyan bg-clip-text text-transparent">
            OncoLens
          </span>
        )}
      </Link>
      {visibleNav.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.to === '/app'}
          title={n.label}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
              isActive
                ? 'bg-gradient-to-r from-lilac/90 via-blush/85 to-ice/90 text-ink font-medium ring-1 ring-accent/40 shadow-sm dark:from-accent/25 dark:via-pink/20 dark:to-cyan/20'
                : 'text-mut hover:bg-lilac/40 hover:text-ink'
            }`
          }
        >
          <n.icon size={18} className="shrink-0" />
          {!col && <span className="truncate">{n.label}</span>}
        </NavLink>
      ))}
      <button
        onClick={() => setCol(!col)}
        className="mt-auto hidden items-center gap-3 rounded-xl px-3 py-2 text-sm text-mut transition hover:bg-lilac/40 hover:text-ink md:flex"
        aria-label="Collapse sidebar"
      >
        {col ? <ChevronsRight size={18} /> : <><ChevronsLeft size={18} />Collapse</>}
      </button>
    </nav>
  );

  const pill = preview
    ? ['Sample preview', 'bg-blush text-pink border border-babypink/70']
    : api_ok === null
    ? ['Checking API…', 'bg-lilac/70 text-mut border border-lavender/40']
    : api_ok
    ? ['API reachable', 'bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-ok/15 dark:text-ok']
    : ['API unreachable', 'bg-rose/10 text-rose border border-rose/30'];

  return (
    <div className="min-h-screen">
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-lavender/30 bg-side/90 backdrop-blur-md shadow-pastel transition-[width] md:block ${
          col ? 'w-[72px]' : 'w-64'
        }`}
      >
        {side}
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-ink/25 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="relative h-full w-64 bg-side shadow-pastel-lg">{side}</aside>
        </div>
      )}
      <div className={`transition-[padding] ${col ? 'md:pl-[72px]' : 'md:pl-64'}`}>
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-lavender/25 bg-card/75 px-4 py-3 backdrop-blur-md">
          <button
            className="rounded-xl p-1.5 text-ink hover:bg-lilac/50 md:hidden"
            onClick={() => setDrawer(true)}
            aria-label="Open menu"
          >
            <Menu />
          </button>
          <div className="relative max-w-sm flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hits[0]) {
                  nav(hits[0].to);
                  setQ('');
                }
              }}
              placeholder="Search modules…"
              className="w-full pl-9"
              aria-label="Global search"
            />
            {hits.length > 0 && (
              <div className="absolute mt-1 w-full rounded-2xl border border-lavender/40 bg-card/95 p-1.5 shadow-pastel-lg backdrop-blur-md">
                {hits.map((h) => (
                  <button
                    key={h.to}
                    onClick={() => {
                      nav(h.to);
                      setQ('');
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-ink hover:bg-lilac/50"
                  >
                    <h.icon size={14} className="text-accent" />
                    {h.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className={`hidden rounded-full px-3 py-1 text-xs font-medium sm:inline ${pill[1]}`} title={API_BASE}>
            {pill[0]}
          </span>
          <label className="hidden cursor-pointer items-center gap-2 text-xs text-mut lg:flex">
            <input
              type="checkbox"
              checked={preview}
              onChange={(e) => setPreview(e.target.checked)}
              className="accent-accent"
            />
            Sample preview
          </label>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={toggleTheme}
              className="rounded-xl p-2 text-ink transition hover:bg-lilac/50"
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to light pastel theme' : 'Switch to twilight lavender theme'}
            >
              {theme === 'dark' ? <Sun size={18} className="text-amber-300" /> : <Moon size={18} className="text-accent" />}
            </button>
            <div className="relative">
              <button
                onClick={() => setPanel(panel === 'n' ? '' : 'n')}
                className="relative rounded-xl p-2 text-ink transition hover:bg-lilac/50"
                aria-label="Notifications"
              >
                <Bell size={18} />
                {log.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-pink ring-2 ring-card" />}
              </button>
              {panel === 'n' && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-lavender/40 bg-card/95 p-3 shadow-pastel-lg backdrop-blur-md">
                  <p className="mb-2 text-sm font-semibold text-ink">Notifications</p>
                  {log.length ? (
                    log.map((l, i) => (
                      <p key={i} className="border-t border-lavender/25 py-2 text-xs text-mut">
                        <b className="text-ink">{l.t}</b> {l.msg}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-mut">Nothing yet.</p>
                  )}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                onClick={() => setPanel(panel === 'u' ? '' : 'u')}
                className="flex items-center gap-2 rounded-xl border border-lavender/35 bg-gradient-to-r from-lilac/60 via-blush/50 to-ice/60 px-2.5 py-1.5 text-sm text-ink transition hover:border-accent/50"
                aria-label="Profile"
              >
                {user ? (
                  <>
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-accent via-pink to-cyan text-[11px] font-bold text-white">
                      {initials}
                    </span>
                    <span className="hidden max-w-[110px] truncate text-xs font-medium sm:inline">
                      {user.name}
                    </span>
                  </>
                ) : (
                  <User size={16} />
                )}
              </button>
              {panel === 'u' && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-lavender/40 bg-card/95 p-2 text-sm shadow-pastel-lg backdrop-blur-md">
                  {user ? (
                    <>
                      <div className="border-b border-lavender/25 px-3 py-2.5">
                        <p className="font-semibold text-ink">{user.name}</p>
                        <p className="truncate text-xs text-mut">{user.email}</p>
                        <p className="mt-1 inline-block rounded-full bg-lilac/70 px-2 py-0.5 text-[11px] font-medium text-accent">
                          {user.role}
                        </p>
                      </div>
                      <Link to="/app/about" className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-ink hover:bg-lilac/45">
                        <Info size={14} className="text-accent" />
                        About OncoLens
                      </Link>
                      <Link to="/" className="flex items-center gap-2 rounded-xl px-3 py-2 text-ink hover:bg-lilac/45">
                        <Dna size={14} className="text-pink" />
                        Landing page
                      </Link>
                      <button
                        onClick={handleLogout}
                        className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-rose hover:bg-blush"
                      >
                        <LogOut size={14} />
                        Sign out
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="px-3 py-2 text-mut">Guest researcher</p>
                      <Link to="/login" className="flex items-center gap-2 rounded-xl px-3 py-2 text-accent hover:bg-lilac/45">
                        <LogIn size={14} />
                        Sign in
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        {preview && (
          <div className="border-b border-babypink/60 bg-gradient-to-r from-lilac/55 via-blush/65 to-ice/65 px-4 py-2 text-xs text-ink">
            <span className="font-semibold text-pink">PREVIEW MODE:</span> Displaying saved TCGA-BRCA snapshot values for offline exploration. Turn off Sample preview to call the live API at {API_BASE}.
          </div>
        )}
        <motion.main key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="mx-auto max-w-7xl p-4 md:p-8">
          <Outlet />
        </motion.main>
      </div>
    </div>
  );
}
