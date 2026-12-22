import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from 'react';
import { api, getStoredToken, setStoredToken } from './services/api';
import { DEMO_USER } from './data/sample';
import type { UserProfile } from './types';

type Kind = 'ok' | 'err' | 'info';
interface Toast {
  id: number;
  kind: Kind;
  msg: string;
}
interface Ctx {
  preview: boolean;
  setPreview: (b: boolean) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  toast: (m: string, k?: Kind) => void;
  log: { t: string; msg: string }[];
  confirm: (m: string) => Promise<boolean>;
  guard: () => boolean;
  // Auth
  user: UserProfile | null;
  token: string | null;
  authLoading: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<UserProfile>;
  register: (payload: { name: string; email: string; password: string; institution?: string; role?: string }) => Promise<UserProfile>;
  demoSignIn: () => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);

const USER_KEY = 'ol-user';
const ls = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};

function readStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

function writeStoredUser(u: UserProfile | null, remember = true) {
  try {
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_KEY);
    if (u) (remember ? localStorage : sessionStorage).setItem(USER_KEY, JSON.stringify(u));
  } catch {
    // ignore
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [preview, setP] = useState(ls('ol-preview', '1') === '1');
  // Default to the dreamy pastel light theme (white, light purple, baby pink, light blue)
  const [theme, setT] = useState<'dark' | 'light'>(ls('ol-theme', 'light') === 'dark' ? 'dark' : 'light');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [log, setLog] = useState<Ctx['log']>([]);
  const [dlg, setDlg] = useState<{ m: string } | null>(null);
  const res = useRef<((b: boolean) => void) | undefined>(undefined);

  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<UserProfile | null>(() => readStoredUser());
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('ol-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setPreview = (b: boolean) => {
    setP(b);
    try {
      localStorage.setItem('ol-preview', b ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const toast = useCallback((msg: string, kind: Kind = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, msg }]);
    setLog((l) => [{ t: new Date().toLocaleTimeString(), msg }, ...l].slice(0, 30));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const confirm = (m: string) =>
    new Promise<boolean>((r) => {
      res.current = r;
      setDlg({ m });
    });

  const close = (b: boolean) => {
    res.current?.(b);
    res.current = undefined;
    setDlg(null);
  };

  const guard = () => {
    if (preview) toast('Sample preview is on. Turn it off in the top bar to call your live API.', 'info');
    return preview;
  };

  // Validate existing token on app mount
  useEffect(() => {
    let active = true;
    const tok = getStoredToken();
    if (!tok) {
      setAuthLoading(false);
      return;
    }
    if (tok.startsWith('demo-local-')) {
      if (active) {
        setUser(readStoredUser() ?? DEMO_USER);
        setAuthLoading(false);
      }
      return;
    }
    api
      .me()
      .then((u) => {
        if (!active) return;
        setUser(u);
        writeStoredUser(u, Boolean(localStorage.getItem('ol-token')));
      })
      .catch(() => {
        if (!active) return;
        setStoredToken(null);
        writeStoredUser(null);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password: string, remember = true): Promise<UserProfile> => {
    try {
      const resp = await api.login({ email, password, remember_me: remember });
      setStoredToken(resp.access_token, remember);
      writeStoredUser(resp.user, remember);
      setToken(resp.access_token);
      setUser(resp.user);
      toast(`Welcome back, ${resp.user.name}!`, 'ok');
      return resp.user;
    } catch (err) {
      const msg = (err as Error).message;
      // Seamless local demo login when backend isn't running
      if (
        msg.includes('Cannot reach API') &&
        email.trim().toLowerCase() === DEMO_USER.email &&
        password === 'OncoLens@2026'
      ) {
        const demoTok = 'demo-local-' + Date.now();
        setStoredToken(demoTok, remember);
        writeStoredUser(DEMO_USER, remember);
        setToken(demoTok);
        setUser(DEMO_USER);
        setPreview(true);
        toast('Signed in locally (preview mode — backend offline).', 'info');
        return DEMO_USER;
      }
      throw err;
    }
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    institution?: string;
    role?: string;
  }): Promise<UserProfile> => {
    const resp = await api.register(payload);
    setStoredToken(resp.access_token, true);
    writeStoredUser(resp.user, true);
    setToken(resp.access_token);
    setUser(resp.user);
    toast(`Account created! Welcome, ${resp.user.name}.`, 'ok');
    return resp.user;
  };

  const demoSignIn = async (): Promise<UserProfile> => {
    return login(DEMO_USER.email, 'OncoLens@2026', true);
  };

  const logout = async () => {
    try {
      if (token && !token.startsWith('demo-local-')) {
        await api.logout();
      }
    } catch {
      // ignore offline logout
    }
    setStoredToken(null);
    writeStoredUser(null);
    setToken(null);
    setUser(null);
    toast('You have been signed out.', 'info');
  };

  const refreshUser = async () => {
    if (!token || token.startsWith('demo-local-')) return;
    const u = await api.me();
    setUser(u);
    writeStoredUser(u, Boolean(localStorage.getItem('ol-token')));
  };

  return (
    <C.Provider
      value={{
        preview,
        setPreview,
        theme,
        toggleTheme: () => setT((t) => (t === 'dark' ? 'light' : 'dark')),
        toast,
        log,
        confirm,
        guard,
        user,
        token,
        authLoading,
        login,
        register,
        demoSignIn,
        logout,
        refreshUser,
      }}
    >
      {children}
      <div className="fixed bottom-4 right-4 z-[60] space-y-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`rounded-2xl border px-4 py-3 text-sm shadow-pastel backdrop-blur-md bg-card/95 ${
              t.kind === 'ok'
                ? 'border-ok/60 text-ink'
                : t.kind === 'err'
                ? 'border-rose/70 text-ink'
                : 'border-lavender/70 text-ink'
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
      {dlg && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-ink/25 p-4 backdrop-blur-sm">
          <div role="dialog" className="w-full max-w-sm rounded-3xl border border-lavender/40 bg-card/95 p-6 shadow-pastel-lg">
            <p className="mb-5 text-sm text-ink">{dlg.m}</p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => close(false)}
                className="rounded-xl border border-line/30 px-4 py-2 text-sm text-ink transition hover:bg-lilac/60"
              >
                Cancel
              </button>
              <button
                onClick={() => close(true)}
                className="rounded-xl bg-gradient-to-r from-accent via-pink/90 to-cyan px-4 py-2 text-sm font-medium text-white shadow-pastel transition hover:brightness-105"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </C.Provider>
  );
}

export function useData<T>(fn: () => Promise<T>, sample: T, deps: unknown[] = []) {
  const { preview } = useApp();
  const [s, set] = useState<{ data?: T; loading: boolean; error?: string }>({ loading: !preview });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (preview) {
      set({ data: sample, loading: false });
      return;
    }
    let on = true;
    set({ loading: true });
    fn()
      .then((d) => on && set({ data: d, loading: false }))
      .catch((e) => on && set({ loading: false, error: (e as Error).message }));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, n, ...deps]);
  return { ...s, retry: () => setN((x) => x + 1) };
}
