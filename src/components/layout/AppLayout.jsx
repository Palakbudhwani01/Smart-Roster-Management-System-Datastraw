import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Store,
  Workflow,
  Network,
  CalendarOff,
  CalendarRange,
  AlertTriangle,
  BarChart3,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  ChevronDown,
  HardDrive,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { APP_NAME, APP_SUBTITLE } from '../../lib/constants';
import { getInitials, formatDisplayDate } from '../../lib/dateUtils';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useTheme } from '../../context/ThemeContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, subtitle: 'Real-time workforce & coverage overview' },
  { to: '/employees', label: 'Employees', icon: Users, subtitle: 'Manage workforce, skills & multi-brand assignments' },
  { to: '/brands', label: 'Brands', icon: Store, subtitle: 'Client brand calendars & staffing models' },
  { to: '/processes', label: 'Processes', icon: Workflow, subtitle: 'Process rules, SLAs & working schedules' },
  { to: '/pods', label: 'Pods & Teams', icon: Network, subtitle: 'Operational pod leads, members & brand ownership' },
  { to: '/availability', label: 'Availability & Leaves', icon: CalendarOff, subtitle: 'Weekly offs, leaves, comp-offs & holidays' },
  { to: '/roster', label: 'Monthly Roster', icon: CalendarRange, subtitle: 'Constraint-based generation & 5 organizational views' },
  { to: '/conflicts', label: 'Conflict Management', icon: AlertTriangle, subtitle: 'Detect gaps, assign backups & revalidate constraints' },
  { to: '/ai-copilot', label: 'AI Copilot', icon: Sparkles, subtitle: 'Natural-language ops assistant, risk forecast & auto-resolver' },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, subtitle: 'Workload analytics, coverage KPIs & CSV exports' },
  { to: '/settings', label: 'Settings', icon: Settings, subtitle: 'Appearance, workspace summary & scheduling rules' },
];

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, signOut, isSupabaseConfigured } = useAuth();
  const { db, activeRoster } = useData();
  const { isDark, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to))) ||
    NAV_ITEMS[0];

  const { criticalConflicts, pendingLeaves } = useMemo(() => {
    if (!db) return { criticalConflicts: [], pendingLeaves: [] };
    const rId = activeRoster?.id;
    const crit = (db.scheduling_conflicts || []).filter(
      (c) => (!rId || c.roster_id === rId) && c.severity === 'critical' && c.status === 'open'
    );
    const pend = (db.leave_requests || []).filter((l) => l.status === 'pending');
    return { criticalConflicts: crit, pendingLeaves: pend };
  }, [db, activeRoster]);

  const totalNotifs = criticalConflicts.length + pendingLeaves.length;

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/80">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-[#e8eaf0] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1f40cb] flex items-center justify-center shadow-sm shrink-0">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M8 2v4M16 2v4M3 10h18" />
              <path d="M8 15l2.5 2.5L16 12" />
            </svg>
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold text-[#191c1d] tracking-tight leading-none truncate">
              {APP_NAME}
            </h1>
            <p className="text-[10px] font-medium text-[#5e5e5e] mt-1 truncate">
              {APP_SUBTITLE}
            </p>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Operations Console
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const badgeCount =
            item.to === '/conflicts'
              ? criticalConflicts.length
              : item.to === '/availability'
              ? pendingLeaves.length
              : 0;
          const badgeTone =
            item.to === '/conflicts'
              ? 'bg-rose-100 text-rose-700'
              : 'bg-amber-100 text-amber-800';

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `group flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-all ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {badgeCount > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${badgeTone}`}>
                      {badgeCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom org info */}
      <div className="p-3 border-t border-slate-100 shrink-0">
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
          <p className="text-[11px] font-semibold text-slate-700">Datastraw Technologies</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isSupabaseConfigured ? 'Operations Console · v1.0' : 'Local Demo Storage'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-[272px] max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 glass-panel border-b border-[#e8eaf0] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate leading-tight">
                {currentNav.label}
              </h2>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{currentNav.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Current Date */}
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs font-medium text-slate-600">
              {todayFormatted}
            </div>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors border border-slate-200/80"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {totalNotifs > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-rose-600 text-[10px] font-bold text-white flex items-center justify-center ring-2 ring-white">
                    {totalNotifs > 9 ? '9+' : totalNotifs}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-slate-200 shadow-dropdown z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">Operational Alerts</span>
                      <span className="text-xs font-medium text-slate-500">{totalNotifs} open</span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {criticalConflicts.slice(0, 4).map((c) => (
                        <button
                          key={c.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate('/conflicts');
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                            <span className="text-xs font-semibold text-rose-700">Critical Coverage Gap</span>
                            <span className="text-[11px] text-slate-400 ml-auto">
                              {formatDisplayDate(c.conflict_date)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{c.explanation}</p>
                        </button>
                      ))}
                      {pendingLeaves.slice(0, 3).map((l) => {
                        const emp = db?.employees.find((e) => e.id === l.employee_id);
                        return (
                          <button
                            key={l.id}
                            onClick={() => {
                              setNotifOpen(false);
                              navigate('/availability');
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                              <span className="text-xs font-semibold text-amber-800">
                                Pending {l.leave_type === 'comp_off' ? 'Comp-Off' : 'Leave'}
                              </span>
                              <span className="text-[11px] text-slate-400 ml-auto">
                                {formatDisplayDate(l.start_date)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">
                              {emp?.full_name || l.employee_id} — {l.reason}
                            </p>
                          </button>
                        );
                      })}
                      {totalNotifs === 0 && (
                        <div className="px-4 py-8 text-center text-sm text-slate-500">
                          All clear — zero open critical alerts.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-[#e2e8f0]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#1f40cb] text-white text-xs font-bold flex items-center justify-center">
                    {getInitials(profile?.full_name || 'Operations Manager')}
                  </div>
                )}
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-slate-800 leading-none">
                    {profile?.full_name || 'Operations Manager'}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-wide">
                    {profile?.role || 'Admin'}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              </button>

              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-slate-200 shadow-dropdown z-40 py-1.5">
                    <div className="px-3.5 py-2 border-b border-slate-100">
                      <p className="text-xs font-semibold text-slate-900 truncate">{profile?.full_name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{profile?.email}</p>
                    </div>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Settings className="w-4 h-4 text-slate-400" /> Workspace Settings
                    </button>
                    <button
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Honest fallback mode notice when Supabase env vars are not set */}
        {!isSupabaseConfigured && (
          <div className="bg-amber-50/90 border-b border-amber-200/80 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <p className="flex items-center gap-2">
              <HardDrive className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                <strong>Local Demo Mode:</strong> Changes persist locally in browser storage (<code className="font-mono bg-amber-100 text-amber-900 px-1 rounded">localStorage</code>) and are not synced to the cloud.
              </span>
            </p>
            <span className="text-[11px] font-medium text-amber-800">
              See README.md for cloud setup
            </span>
          </div>
        )}

        {/* Active page */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
