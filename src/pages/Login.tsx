import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Dna,
  Mail,
  Lock,
  User,
  Building2,
  Briefcase,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context';
import { api } from '../services/api';
import { Btn } from '../components/ui';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

export default function Login({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const { login, register, demoSignIn } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const redirectTo = (loc.state as { from?: string } | null)?.from ?? '/app';

  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [institution, setInstitution] = useState('');
  const [role, setRole] = useState('Researcher');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);

  // Forgot / Reset password
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Please enter both your email and password.');
        return;
      }
      setBusy(true);
      try {
        await login(email.trim(), password, remember);
        nav(redirectTo, { replace: true });
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!email.includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPw) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      try {
        await register({
          name: name.trim(),
          email: email.trim(),
          password,
          institution: institution.trim() || 'OncoLens Research Lab',
          role: role.trim() || 'Researcher',
        });
        nav(redirectTo, { replace: true });
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'forgot') {
      if (!email.includes('@')) {
        setError('Please enter the email associated with your account.');
        return;
      }
      setBusy(true);
      try {
        const res = await api.forgotPassword(email.trim());
        setNotice(res.message);
        if (res.reset_token) {
          setResetToken(res.reset_token);
          setMode('reset');
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!resetToken.trim() || newPassword.length < 6) {
        setError('Provide your reset token and a new password (at least 6 characters).');
        return;
      }
      setBusy(true);
      try {
        const res = await api.resetPassword(resetToken.trim(), newPassword);
        setNotice(res.message);
        setPassword('');
        setNewPassword('');
        setMode('login');
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
    }
  };

  const handleDemo = async () => {
    setError(null);
    setBusy(true);
    try {
      await demoSignIn();
      nav(redirectTo, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-6 md:px-8">
      {/* Top minimal bar */}
      <div className="mx-auto mb-6 flex max-w-6xl items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 font-display text-xl font-bold text-ink">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-accent via-pink/85 to-cyan text-white shadow-pastel">
            <Dna size={18} />
          </span>
          <span className="bg-gradient-to-r from-accent via-pink to-cyan bg-clip-text text-transparent">
            OncoLens
          </span>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-lavender/45 bg-card/80 px-4 py-1.5 text-sm text-ink shadow-sm backdrop-blur transition hover:bg-lilac/50"
        >
          <ArrowLeft size={14} />
          Back to Home
        </Link>
      </div>

      {/* Main 2-column auth shell */}
      <div className="mx-auto grid max-w-6xl items-stretch overflow-hidden rounded-[2rem] border border-lavender/40 bg-card/75 shadow-pastel-lg backdrop-blur-xl lg:grid-cols-[1.08fr_1fr]">
        {/* Left 3D Illustration Showcase */}
        <div className="relative hidden flex-col justify-between bg-gradient-to-br from-lilac/75 via-blush/70 to-ice/80 p-10 lg:flex dark:from-accent/20 dark:via-pink/15 dark:to-cyan/15">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-3.5 py-1 text-xs font-semibold text-accent shadow-sm backdrop-blur dark:bg-card/60">
              <Sparkles size={13} className="text-pink" />
              Explainable AI Genomics Platform
            </span>
            <h2 className="mt-5 font-display text-3xl font-bold leading-tight text-ink">
              Precision Cancer Research,
              <span className="block bg-gradient-to-r from-accent via-pink to-cyan bg-clip-text text-transparent">
                Made Transparent.
              </span>
            </h2>
            <p className="mt-3 max-w-md text-sm text-mut">
              Sign in to access TCGA-BRCA datasets, train ML classifiers, explore SHAP explanations, and discover candidate biomarkers.
            </p>
          </div>

          <div className="relative my-6 flex items-center justify-center">
            <div className="absolute h-64 w-64 rounded-full bg-gradient-to-tr from-lavender/50 via-babypink/50 to-lightblue/50 blur-3xl" />
            <motion.img
              src="/images/login-hero-3d.jpg"
              alt="3D pastel laboratory microscope and DNA helix illustration"
              className="animate-float-slow relative z-10 w-full max-w-[360px] rounded-3xl border border-white/80 object-cover shadow-pastel-lg"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
            />
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              ['1,218', 'RNA-seq Samples', 'text-accent'],
              ['20,530', 'Genes Profiled', 'text-pink'],
              ['5', 'PAM50 Subtypes', 'text-cyan'],
            ].map(([val, lbl, cls]) => (
              <div
                key={lbl}
                className="rounded-2xl border border-white/70 bg-white/65 px-3 py-2.5 backdrop-blur dark:bg-card/60"
              >
                <div className={`font-display text-lg font-bold ${cls}`}>{val}</div>
                <div className="text-[11px] text-mut">{lbl}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center p-6 sm:p-10 md:p-12">
          {/* Mobile mini 3D image */}
          <div className="mb-5 flex justify-center lg:hidden">
            <img
              src="/images/login-hero-3d.jpg"
              alt="3D pastel laboratory illustration"
              className="h-28 w-28 rounded-3xl border border-lavender/40 object-cover shadow-pastel"
            />
          </div>

          {/* Mode Tabs */}
          {(mode === 'login' || mode === 'register') && (
            <div className="mb-6 grid grid-cols-2 rounded-2xl border border-lavender/35 bg-lilac/40 p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-xl py-2 text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'bg-card text-ink shadow-sm ring-1 ring-lavender/40'
                    : 'text-mut hover:text-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-xl py-2 text-sm font-semibold transition ${
                  mode === 'register'
                    ? 'bg-card text-ink shadow-sm ring-1 ring-lavender/40'
                    : 'text-mut hover:text-ink'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold text-ink">
              {mode === 'login' && 'Welcome back'}
              {mode === 'register' && 'Create your researcher account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Set a new password'}
            </h1>
            <p className="mt-1 text-sm text-mut">
              {mode === 'login' && 'Enter your credentials to enter your OncoLens research workspace.'}
              {mode === 'register' && 'Join OncoLens to run subtype predictions and save your reports.'}
              {mode === 'forgot' && 'Enter your email and we will generate a reset token.'}
              {mode === 'reset' && 'Enter the token below along with your new password.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose/40 bg-blush/80 px-4 py-3 text-sm text-ink">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-ok/40 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-ok/15 dark:text-ink">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-ok" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-ink">Full name</span>
                  <div className="relative">
                    <User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Dr. Ananya Sharma"
                      className="w-full pl-9"
                      autoComplete="name"
                      required
                    />
                  </div>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1.5 block font-medium text-ink">Institution</span>
                    <div className="relative">
                      <Building2 size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-pink" />
                      <input
                        type="text"
                        value={institution}
                        onChange={(e) => setInstitution(e.target.value)}
                        placeholder="BioAI Lab"
                        className="w-full pl-9"
                      />
                    </div>
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1.5 block font-medium text-ink">Role</span>
                    <div className="relative">
                      <Briefcase size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cyan" />
                      <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full pl-9">
                        <option>Researcher</option>
                        <option>Bioinformatician</option>
                        <option>Data Scientist</option>
                        <option>Student</option>
                        <option>Clinician (Research)</option>
                      </select>
                    </div>
                  </label>
                </div>
              </>
            )}

            {mode !== 'reset' && (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-ink">Email address</span>
                <div className="relative">
                  <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="researcher@oncolens.ai"
                    className="w-full pl-9"
                    autoComplete="email"
                    required
                  />
                </div>
              </label>
            )}

            {(mode === 'login' || mode === 'register') && (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-ink">Password</span>
                <div className="relative">
                  <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-pink" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-10"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-mut hover:text-ink"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            )}

            {mode === 'register' && (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-ink">Confirm password</span>
                <div className="relative">
                  <ShieldCheck size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cyan" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-9"
                    autoComplete="new-password"
                    required
                  />
                </div>
              </label>
            )}

            {mode === 'reset' && (
              <>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-ink">Reset token</span>
                  <div className="relative">
                    <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent" />
                    <input
                      type="text"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full pl-9 font-mono text-xs"
                      required
                    />
                  </div>
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-ink">New password</span>
                  <div className="relative">
                    <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-pink" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full pl-9"
                      required
                    />
                  </div>
                </label>
              </>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-mut">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="accent-accent"
                  />
                  Remember me for 30 days
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="font-medium text-accent hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <Btn type="submit" disabled={busy} className="w-full py-2.5 text-sm">
              {busy
                ? 'Please wait…'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : mode === 'forgot'
                ? 'Generate Reset Token'
                : 'Update Password'}
              {!busy && <ArrowRight size={16} />}
            </Btn>
          </form>

          {(mode === 'login' || mode === 'register') && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-mut">
                <span className="h-px flex-1 bg-lavender/35" />
                <span>OR</span>
                <span className="h-px flex-1 bg-lavender/35" />
              </div>

              <Btn v="ghost" type="button" onClick={handleDemo} disabled={busy} className="w-full py-2.5">
                <Sparkles size={15} className="text-pink" />
                Continue with Demo Researcher Account
              </Btn>

              <p className="mt-3 text-center text-[11px] text-mut">
                Demo researcher: <code className="rounded bg-lilac/60 px-1.5 py-0.5 text-ink">researcher@oncolens.ai</code> /{' '}
                <code className="rounded bg-blush/80 px-1.5 py-0.5 text-ink">OncoLens@2026</code>
                <br />
                Admin login: <code className="rounded bg-ice px-1.5 py-0.5 text-ink">admin@oncolens.ai</code> /{' '}
                <code className="rounded bg-lilac/60 px-1.5 py-0.5 text-ink">Admin@2026</code>
              </p>
            </>
          )}

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mt-5 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-accent hover:underline"
            >
              <ArrowLeft size={14} />
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
