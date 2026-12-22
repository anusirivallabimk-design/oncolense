import { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppProvider, useApp } from './context';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Admin from './pages/Admin';
import { Btn, Card } from './components/ui';
import {
  Overview,
  Dataset,
  Preprocessing,
  Training,
  Comparison,
  Predict,
  Shap,
  Biomarkers,
  Reports,
  About,
} from './pages/Modules';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, authLoading } = useApp();
  const loc = useLocation();
  if (authLoading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-lavender border-t-pink" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  }
  return <>{children}</>;
}

function ModuleGuard({ moduleKey, adminOnly = false, children }: { moduleKey: string; adminOnly?: boolean; children: ReactNode }) {
  const { user } = useApp();
  const allowed = adminOnly
    ? Boolean(user?.is_admin)
    : Boolean(user?.is_admin || !user?.allowed_modules || user.allowed_modules.includes(moduleKey));

  if (!allowed) {
    return (
      <Card className="mx-auto max-w-lg py-10 text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-blush text-rose">
          <ShieldAlert size={24} />
        </div>
        <h2 className="font-display text-xl font-bold text-ink">Access Restricted</h2>
        <p className="mt-2 text-sm text-mut">
          Your current role (<b>{user?.role}</b>) does not have permission to access this module. Contact your Administrator to request access.
        </p>
        <Link to="/app" className="mt-5 inline-block">
          <Btn v="ghost">Back to Overview</Btn>
        </Link>
      </Card>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login initialMode="login" />} />
          <Route path="/signup" element={<Login initialMode="register" />} />
          <Route path="/register" element={<Login initialMode="register" />} />
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<ModuleGuard moduleKey="overview"><Overview /></ModuleGuard>} />
            <Route path="dataset" element={<ModuleGuard moduleKey="dataset"><Dataset /></ModuleGuard>} />
            <Route path="preprocessing" element={<ModuleGuard moduleKey="preprocessing"><Preprocessing /></ModuleGuard>} />
            <Route path="training" element={<ModuleGuard moduleKey="training"><Training /></ModuleGuard>} />
            <Route path="comparison" element={<ModuleGuard moduleKey="comparison"><Comparison /></ModuleGuard>} />
            <Route path="predict" element={<ModuleGuard moduleKey="predict"><Predict /></ModuleGuard>} />
            <Route path="shap" element={<ModuleGuard moduleKey="shap"><Shap /></ModuleGuard>} />
            <Route path="biomarkers" element={<ModuleGuard moduleKey="biomarkers"><Biomarkers /></ModuleGuard>} />
            <Route path="reports" element={<ModuleGuard moduleKey="reports"><Reports /></ModuleGuard>} />
            <Route path="about" element={<ModuleGuard moduleKey="about"><About /></ModuleGuard>} />
            <Route path="admin" element={<ModuleGuard moduleKey="admin" adminOnly><Admin /></ModuleGuard>} />
          </Route>
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </AppProvider>
    </BrowserRouter>
  );
}
