import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { BrandsPage } from './pages/BrandsPage';
import { ProcessesPage } from './pages/ProcessesPage';
import { PodsPage } from './pages/PodsPage';
import { AvailabilityPage } from './pages/AvailabilityPage';
import { RosterPage } from './pages/RosterPage';
import { ConflictsPage } from './pages/ConflictsPage';
import { AICopilotPage } from './pages/AICopilotPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

function ProtectedRoute({ children }) {
  const { user, loading: authLoading } = useAuth();
  const { loading: dataLoading, syncError, refreshData } = useData();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (dataLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
        <p className="text-sm font-medium text-slate-600">Loading RosterFlow workspace…</p>
      </div>
    );
  }

  if (syncError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="card max-w-md w-full p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-rose-700">Database Sync Error</h2>
          <p className="text-xs text-slate-600">{syncError}</p>
          <p className="text-xs text-slate-500">
            Verify that <code className="bg-slate-100 px-1 rounded">supabase/schema.sql</code> has been executed in your Supabase project.
          </p>
          <button onClick={refreshData} className="btn-primary mx-auto">
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return children;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="brands" element={<BrandsPage />} />
        <Route path="processes" element={<ProcessesPage />} />
        <Route path="pods" element={<PodsPage />} />
        <Route path="availability" element={<AvailabilityPage />} />
        <Route path="roster" element={<RosterPage />} />
        <Route path="conflicts" element={<ConflictsPage />} />
        <Route path="ai-copilot" element={<AICopilotPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <DataProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </DataProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
