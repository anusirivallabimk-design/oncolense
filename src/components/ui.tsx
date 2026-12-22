import { ReactNode, ButtonHTMLAttributes } from 'react';
import { AlertTriangle, Inbox, RotateCw } from 'lucide-react';

// Pastel genomic subtype palette (light purple, light blue, baby pink, soft orchid, pastel mint)
export const COLORS: Record<string, string> = {
  LumA: '#9B7CF6',
  LumB: '#60BDF8',
  Basal: '#F472B6',
  HER2: '#C084FC',
  Normal: '#34D399',
};

export const tip = {
  contentStyle: {
    background: 'rgb(var(--card) / 0.96)',
    border: '1px solid rgb(196 181 253 / 0.5)',
    borderRadius: 14,
    color: 'rgb(var(--text))',
    boxShadow: '0 8px 24px -6px rgba(155, 124, 246, 0.2)',
  },
  cursor: { fill: 'rgb(196 181 253 / 0.14)' },
};

export const pct = (n: number) => (n * 100).toFixed(1) + '%';

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div
    className={`rounded-2xl border border-lavender/35 bg-card/85 p-5 shadow-pastel backdrop-blur-md transition-all duration-200 hover:border-accent/55 hover:shadow-pastel-lg ${className}`}
  >
    {children}
  </div>
);

export const PageHead = ({
  title,
  sub,
  icon,
  children,
}: {
  title: string;
  sub?: string;
  icon?: ReactNode;
  children?: ReactNode;
}) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div className="flex items-start gap-3">
      {icon && (
        <div className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-lavender/40 bg-gradient-to-br from-lilac via-blush to-ice text-accent shadow-sm">
          {icon}
        </div>
      )}
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-mut">{sub}</p>}
      </div>
    </div>
    {children}
  </div>
);

export function Btn({
  v = 'primary',
  className = '',
  ...p
}: { v?: 'primary' | 'ghost' | 'pink' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const styles =
    v === 'primary'
      ? 'bg-gradient-to-r from-accent via-pink/90 to-cyan text-white shadow-pastel hover:brightness-105'
      : v === 'pink'
      ? 'bg-gradient-to-r from-pink/90 to-lavender text-white shadow-pastel hover:brightness-105'
      : 'border border-lavender/45 bg-card/75 text-ink hover:bg-lilac/55 hover:border-accent/50';
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export const Stat = ({
  label,
  value,
  icon,
  tone = 'purple',
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: 'purple' | 'pink' | 'blue' | 'mint';
}) => {
  const pill =
    tone === 'pink'
      ? 'bg-blush text-pink border-babypink/60'
      : tone === 'blue'
      ? 'bg-ice text-cyan border-lightblue/70'
      : tone === 'mint'
      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-ok border-emerald-200/70'
      : 'bg-lilac text-accent border-lavender/60';
  return (
    <Card>
      <div className="flex items-center justify-between text-sm text-mut">
        <span>{label}</span>
        <span className={`grid h-9 w-9 place-items-center rounded-xl border ${pill}`}>{icon}</span>
      </div>
      <div className="mt-2 font-display text-2xl font-bold text-ink">{value}</div>
    </Card>
  );
};

export const Badge = ({ children, color }: { children: ReactNode; color?: string }) => (
  <span
    className="inline-flex items-center gap-1 rounded-full border border-lavender/40 px-2.5 py-0.5 text-xs font-medium"
    style={
      color
        ? { backgroundColor: `${color}1F`, borderColor: `${color}55`, color }
        : undefined
    }
  >
    {children}
  </span>
);

export const Skeleton = () => (
  <div className="space-y-3" aria-busy>
    <div className="h-24 animate-pulse rounded-2xl bg-gradient-to-r from-lilac/60 via-blush/60 to-ice/60" />
    <div className="h-48 animate-pulse rounded-2xl bg-gradient-to-r from-ice/60 via-lilac/60 to-blush/60" />
  </div>
);

export const Empty = ({ msg = 'No data yet.' }: { msg?: string }) => (
  <Card className="grid place-items-center py-10 text-center text-mut">
    <div className="mb-2 grid h-11 w-11 place-items-center rounded-2xl bg-lilac/60 text-accent">
      <Inbox size={20} />
    </div>
    <p className="text-sm">{msg}</p>
  </Card>
);

export const ErrorBox = ({ msg, retry }: { msg: string; retry: () => void }) => (
  <Card className="border-rose/50 bg-blush/40">
    <div className="flex items-start gap-3">
      <AlertTriangle className="mt-0.5 shrink-0 text-rose" size={20} />
      <div className="flex-1 text-sm">
        <p className="font-medium text-ink">Request failed</p>
        <p className="mt-0.5 text-mut">{msg}</p>
      </div>
      <Btn v="ghost" onClick={retry}>
        <RotateCw size={14} />
        Retry
      </Btn>
    </div>
  </Card>
);

export function DataState<T>({
  st,
  children,
  empty,
}: {
  st: { data?: T; loading: boolean; error?: string; retry: () => void };
  children: (d: T) => ReactNode;
  empty?: string;
}) {
  if (st.loading) return <Skeleton />;
  if (st.error) return <ErrorBox msg={st.error} retry={st.retry} />;
  if (!st.data) return <Empty msg={empty} />;
  return <>{children(st.data)}</>;
}
