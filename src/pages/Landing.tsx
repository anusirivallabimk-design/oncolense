import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Dna,
  Brain,
  Sparkles,
  FlaskConical,
  BarChart3,
  ArrowRight,
  LogIn,
  ShieldCheck,
  Cpu,
  Download,
  Smartphone,
  Monitor,
  X,
} from 'lucide-react';
import { Btn, Card } from '../components/ui';
import { useApp } from '../context';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const F = [
  [
    Brain,
    'AI subtype prediction',
    'Logistic Regression, SVM and Random Forest classify LumA, LumB, Basal, HER2 and Normal subtypes.',
    'from-lilac to-lavender/50 text-accent',
  ],
  [
    Sparkles,
    'SHAP explainability',
    'See which genes push a prediction toward or away from each subtype.',
    'from-blush to-babypink/60 text-pink',
  ],
  [
    Dna,
    'Biomarker discovery',
    'Rank candidate genes with SHAP importance, ANOVA F-statistics and p-values.',
    'from-ice to-lightblue/60 text-cyan',
  ],
  [
    BarChart3,
    'Genomic analytics',
    'Inspect dataset, preprocessing, PCA and model performance in one workspace.',
    'from-lilac via-blush to-ice text-accent',
  ],
] as const;

export default function Landing() {
  const { user, toast } = useApp();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        toast('OncoLens app installed!', 'ok');
      }
      setDeferredPrompt(null);
      return;
    }
    setShowInstallHelp(true);
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2.5 font-display text-xl font-bold text-ink">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-accent via-pink/85 to-cyan text-white shadow-pastel">
            <Dna size={18} />
          </span>
          <span className="bg-gradient-to-r from-accent via-pink to-cyan bg-clip-text text-transparent">
            OncoLens
          </span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-mut sm:flex">
          {['Home', 'Features', 'Technology', 'About'].map((n) => (
            <a
              key={n}
              href={n === 'Home' ? '#top' : '#' + n.toLowerCase()}
              className="transition hover:text-ink"
            >
              {n}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleInstall}
            title="Download OncoLens App"
            aria-label="Download OncoLens App"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-lavender/50 bg-card/80 text-accent shadow-sm backdrop-blur transition hover:border-accent hover:bg-lilac/60"
          >
            <Download size={16} />
          </button>
          {user ? (
            <Link to="/app">
              <Btn className="px-3.5 py-2 text-xs sm:text-sm">
                Open Workspace
                <ArrowRight size={15} />
              </Btn>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Btn v="ghost" className="px-3.5 py-2 text-xs sm:text-sm">
                  <LogIn size={14} />
                  Sign In
                </Btn>
              </Link>
              <Link to="/signup" className="hidden sm:inline-flex">
                <Btn className="px-3.5 py-2 text-sm">Get Started</Btn>
              </Link>
            </>
          )}
        </div>
      </header>

      <section id="top" className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-12 md:grid-cols-[1.25fr_1fr]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-lavender/45 bg-card/80 px-4 py-1.5 text-xs font-semibold text-accent shadow-sm backdrop-blur">
            <Sparkles size={13} className="text-pink" />
            TCGA-BRCA Breast Cancer Genomics AI
          </span>
          <h1 className="mt-5 font-display text-4xl font-bold leading-tight text-ink md:text-6xl">
            See the Cancer Prediction.{' '}
            <span className="bg-gradient-to-r from-accent via-pink to-cyan bg-clip-text text-transparent">
              Understand the Biology.
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-mut">
            OncoLens is a research workspace for AI-powered breast cancer molecular subtype classification. Train models on gene expression data, then trace every prediction back to the genes behind it.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={user ? '/app' : '/login'}>
              <Btn>
                Launch Research Workspace
                <ArrowRight size={16} />
              </Btn>
            </Link>
            <a href="#features">
              <Btn v="ghost">Explore Features</Btn>
            </a>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-5 text-xs text-mut">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-ok" />
              Leakage-free CV Pipeline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Cpu size={14} className="text-accent" />
              Tree / Linear / Kernel SHAP
            </span>
          </div>
        </div>
        <div className="relative flex justify-center">
          <div className="absolute inset-6 rounded-full bg-gradient-to-tr from-lavender/45 via-babypink/45 to-lightblue/45 blur-3xl" />
          <motion.img
            src="/images/dna-helix-3d.jpg"
            alt="3D glassmorphic pastel DNA double helix"
            className="animate-float-slow relative z-10 max-h-[430px] w-full max-w-[330px] rounded-[2rem] border border-white/80 object-cover shadow-pastel-lg"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
          />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {F.map(([I, t, d, grad]) => (
            <Card key={t}>
              <div className={`mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br ${grad} shadow-sm`}>
                <I size={20} />
              </div>
              <h3 className="font-display font-bold text-ink">{t}</h3>
              <p className="mt-1 text-sm text-mut">{d}</p>
            </Card>
          ))}
        </div>
      </section>

      <section id="technology" className="mx-auto max-w-6xl px-6 py-10">
        <h2 className="mb-4 font-display text-2xl font-bold text-ink">Technology</h2>
        <div className="flex flex-wrap gap-2">
          {[
            'React 19',
            'TypeScript',
            'Vite',
            'Tailwind CSS',
            'Framer Motion',
            'Recharts',
            'Python FastAPI',
            'SQLite Auth + JWT',
            'scikit-learn',
            'SHAP',
          ].map((x) => (
            <span
              key={x}
              className="rounded-full border border-lavender/45 bg-card/80 px-4 py-1.5 text-sm text-ink shadow-sm backdrop-blur"
            >
              {x}
            </span>
          ))}
        </div>
      </section>

      <footer id="about" className="mx-auto max-w-6xl px-6 py-12 text-xs text-mut">
        <div className="flex items-center gap-2 rounded-2xl border border-lavender/35 bg-card/70 px-4 py-3 backdrop-blur">
          <FlaskConical size={15} className="shrink-0 text-accent" />
          <span>
            OncoLens is an academic research tool. It is not a medical device and must not be used for diagnosis or treatment decisions.
          </span>
        </div>
      </footer>

      {showInstallHelp && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-ink/35 p-4 backdrop-blur-sm">
          <div role="dialog" className="w-full max-w-md rounded-3xl border border-lavender/45 bg-card/95 p-6 shadow-pastel-lg">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/icon-192.png"
                  alt="OncoLens App Icon"
                  className="h-10 w-10 rounded-xl border border-lavender/40 object-cover shadow-sm"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">Install OncoLens App</h3>
                  <p className="text-xs text-mut">Add to your phone or desktop monitor</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallHelp(false)}
                className="rounded-xl p-1 text-mut hover:bg-lilac/50"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs text-ink">
              <div className="rounded-2xl border border-lavender/35 bg-lilac/30 p-3.5">
                <p className="mb-1 flex items-center gap-1.5 font-semibold text-accent">
                  <Monitor size={14} /> Desktop / Monitor (Chrome or Edge)
                </p>
                <p className="text-mut">
                  Click the <b>Install</b> icon in the browser address bar (or Menu → <b>Install OncoLens</b>) to pin it as a standalone app.
                </p>
              </div>
              <div className="rounded-2xl border border-babypink/50 bg-blush/50 p-3.5">
                <p className="mb-1 flex items-center gap-1.5 font-semibold text-pink">
                  <Smartphone size={14} /> Phone (Android & iPhone)
                </p>
                <p className="text-mut">
                  <b>Android (Chrome):</b> Tap Menu (⋮) → <b>Add to Home screen</b> / <b>Install app</b>.<br />
                  <b>iPhone (Safari):</b> Tap Share → <b>Add to Home Screen</b>.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <Btn v="ghost" onClick={() => setShowInstallHelp(false)} className="text-xs">
                Got it
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
