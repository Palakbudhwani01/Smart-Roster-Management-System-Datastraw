import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  ShieldCheck,
  CalendarRange,
  Layers,
  User,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { APP_NAME, APP_SUBTITLE, ORG_NAME } from '../lib/constants';

export function LoginPage() {
  const { signIn, signUp, resetPassword, isSupabaseConfigured } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'forgot'
  const [email, setEmail] = useState(isSupabaseConfigured ? '' : 'admin@datastraw.example');
  const [password, setPassword] = useState(isSupabaseConfigured ? '' : 'demo1234');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        await resetPassword(email);
        setSuccessMsg('Password reset email sent. Check your inbox to choose a new password.');
      } else if (mode === 'signup' && isSupabaseConfigured) {
        const res = await signUp(email, password, fullName || 'Operations Manager');
        if (res?.needsEmailConfirmation) {
          setSuccessMsg(
            'Account created! Please check your email inbox to confirm your address before signing in.'
          );
          setMode('login');
        } else {
          toast.success(`Account created — welcome to ${APP_NAME}.`);
          navigate('/');
        }
      } else {
        await signIn(email, password);
        toast.success(`Welcome back to ${APP_NAME}.`);
        navigate('/');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen ds-grid-bg flex flex-col">
      {/* Clean Datastraw-style Minimal Topbar */}
      <header className="glass-panel border-b border-[#e8eaf0] px-6 sm:px-10 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#1f40cb] flex items-center justify-center shadow-sm">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M8 2v4M16 2v4M3 10h18" />
              <path d="M8 15l2.5 2.5L16 12" />
            </svg>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-bold tracking-tight text-[#191c1d]">{APP_NAME}</span>
            <span className="hidden sm:inline text-xs font-medium text-[#5e5e5e]">by {ORG_NAME}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-lg border border-[#e2e8f0] bg-white text-[#191c1d] hover:bg-[#f8f9fa] transition-colors"
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>
      </header>

      {/* Main Centered Two-Column Architectural Layout */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Datastraw Typography & Product Pillars */}
          <div className="hidden lg:block lg:col-span-6 space-y-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#e2e8f0] text-[11px] font-semibold text-[#1f40cb] tracking-wide uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1f40cb]" />
              {APP_SUBTITLE}
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl font-bold text-[#191c1d] tracking-tight leading-[1.12]">
                Workforce scheduling engineered for{' '}
                <span className="text-[#1f40cb]">high-density CX</span> operations.
              </h1>
              <p className="text-[15px] text-[#4c4546] leading-relaxed max-w-lg">
                Manage 30+ specialists across client brands, heterogeneous processes, and operational pods with deterministic constraint validation and instant backup resolution.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-lg">
              {[
                ['32+', 'Specialists'],
                ['15', 'Client Brands'],
                ['99.5%', 'SLA Coverage'],
              ].map(([val, lbl]) => (
                <div key={lbl} className="ds-bracket bg-white border border-[#e8eaf0] rounded-lg px-4 py-3">
                  <p className="text-2xl font-bold text-[#191c1d] tracking-tight tabular-nums">{val}</p>
                  <p className="text-[11px] font-medium text-[#5e5e5e] mt-0.5">{lbl}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-1 max-w-lg">
              {[
                { icon: CalendarRange, text: 'Deterministic monthly roster generation across 5 live views' },
                { icon: Layers, text: 'Independent schedules per brand process (365-day CS vs Mon–Sat ACC)' },
                { icon: ShieldCheck, text: 'Incremental leave revalidation with ranked backup recommendations' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3 text-sm text-[#4c4546]">
                  <div className="w-7 h-7 rounded-md bg-[#f0f4ff] text-[#1f40cb] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Clean Architectural Auth Card */}
          <div className="lg:col-span-6 w-full max-w-[440px] mx-auto">
            <div className="ds-bracket bg-white border border-[#e2e8f0] rounded-2xl p-7 sm:p-8 shadow-dropdown">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-[#191c1d] tracking-tight">
                  {mode === 'signup'
                    ? 'Create your account'
                    : mode === 'forgot'
                    ? 'Reset your password'
                    : 'Welcome back'}
                </h2>
                <p className="text-sm text-[#5e5e5e] mt-1">
                  {mode === 'signup'
                    ? 'Get access to the Datastraw RosterFlow operations console.'
                    : mode === 'forgot'
                    ? 'Enter your work email and we will send a reset link.'
                    : 'Sign in with your work email to manage rosters and coverage.'}
                </p>
              </div>

              {!isSupabaseConfigured && (
                <div className="mb-5 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2.5">
                  <HardDrive className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Local Demo Mode:</strong> Supabase keys are missing. Use the pre-filled demo login to explore locally.
                  </span>
                </div>
              )}

              {error && (
                <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{successMsg}</span>
                </div>
              )}

              {isSupabaseConfigured && mode !== 'forgot' && (
                <div className="grid grid-cols-2 p-1 rounded-lg bg-[#f3f4f5] mb-5">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-all ${
                      mode === 'login'
                        ? 'bg-white text-[#191c1d] shadow-sm'
                        : 'text-[#5e5e5e] hover:text-[#191c1d]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-all ${
                      mode === 'signup'
                        ? 'bg-white text-[#191c1d] shadow-sm'
                        : 'text-[#5e5e5e] hover:text-[#191c1d]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && isSupabaseConfigured && (
                  <div>
                    <label className="label-field">Full Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Palak Budhwani"
                        className="input-field pl-9"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="label-field">Work Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@datastraw.in"
                      className="input-field pl-9"
                    />
                  </div>
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="label-field mb-0">Password</label>
                      {mode === 'login' && isSupabaseConfigured && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-[11px] font-semibold text-[#1f40cb] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="input-field pl-9 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#191c1d]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full py-2.5 text-sm font-semibold mt-1"
                >
                  {submitting
                    ? 'Please wait…'
                    : mode === 'signup'
                    ? 'Create Account'
                    : mode === 'forgot'
                    ? 'Send Reset Link'
                    : 'Sign In to Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-center mt-4 text-xs font-semibold text-[#1f40cb] hover:underline"
                >
                  ← Back to Sign In
                </button>
              )}
            </div>

            <p className="text-center text-[11px] text-[#5e5e5e] mt-5">
              Secured with Supabase Auth · {ORG_NAME} © 2026
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
