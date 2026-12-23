import React, { useState } from 'react';
import { Sun, Moon, RotateCcw, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useTheme } from '../context/ThemeContext';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function SettingsPage() {
  const { db, isSupabaseConfigured, resetDemoData } = useData();
  const { theme, setTheme } = useTheme();
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Appearance: Light & Dark Mode Toggle */}
      <div className="card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Appearance</h3>
            <p className="text-xs text-slate-500 mt-1">
              Choose between light and dark mode for the RosterFlow operations console.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sun className="w-4 h-4" /> Light
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                theme === 'dark'
                  ? 'bg-[#1f40cb] text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Moon className="w-4 h-4" /> Dark
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`rounded-xl border p-4 text-left transition-all flex items-center justify-between ${
              theme === 'light'
                ? 'border-[#1f40cb] ring-2 ring-[#1f40cb]/20 bg-indigo-50/40'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-amber-500">
                <Sun className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Light Theme</p>
                <p className="text-[11px] text-slate-500">Clean daytime enterprise interface</p>
              </div>
            </div>
            {theme === 'light' && <CheckCircle2 className="w-4 h-4 text-[#1f40cb]" />}
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`rounded-xl border p-4 text-left transition-all flex items-center justify-between ${
              theme === 'dark'
                ? 'border-[#1f40cb] ring-2 ring-[#1f40cb]/20 bg-indigo-50/40'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-sky-400">
                <Moon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Dark Theme</p>
                <p className="text-[11px] text-slate-500">Low-glare console for extended shifts</p>
              </div>
            </div>
            {theme === 'dark' && <CheckCircle2 className="w-4 h-4 text-[#1f40cb]" />}
          </button>
        </div>
      </div>

      {/* Dataset Snapshot */}
      <div className="card p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600" /> Current Data Footprint
          </h4>
          {!isSupabaseConfigured && (
            <button
              onClick={() => setConfirmReset(true)}
              className="btn-secondary text-xs py-1.5 text-rose-700 hover:bg-rose-50 hover:border-rose-200"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Local Demo Data
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            ['Employees', db?.employees?.length || 0],
            ['Brands', db?.brands?.length || 0],
            ['Processes', db?.processes?.length || 0],
            ['Pods', db?.pods?.length || 0],
            ['Assignments', db?.employee_assignments?.length || 0],
            ['Leaves / Comp-Off', db?.leave_requests?.length || 0],
            ['Holidays', db?.public_holidays?.length || 0],
            ['Generated Rosters', db?.rosters?.length || 0],
          ].map(([label, count]) => (
            <div key={label} className="rounded-lg bg-slate-50 border border-slate-200/70 p-3">
              <p className="text-slate-500">{label}</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{count}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Scheduling Engine Constraint Summary */}
      <div className="card p-6">
        <h4 className="text-sm font-bold text-slate-900 mb-2">Scheduling Engine Priority Order</h4>
        <p className="text-xs text-slate-500 mb-3">
          Constraint evaluation sequence applied during roster generation and validation:
        </p>
        <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
          {[
            ['1. Mandatory Brand/Process Coverage', 'Hard', 'bg-rose-50 text-rose-700'],
            ['2. Employee Availability Status', 'Hard', 'bg-rose-50 text-rose-700'],
            ['3. Approved Leave & Comp-Off', 'Hard', 'bg-rose-50 text-rose-700'],
            ['4. Minimum Staffing Requirement', 'Hard', 'bg-rose-50 text-rose-700'],
            ['5. Weekly-Off Preferences', 'Soft*', 'bg-amber-50 text-amber-800'],
            ['6. Fair Load & Streak Distribution', 'Soft', 'bg-sky-50 text-sky-700'],
          ].map(([name, kind, cls]) => (
            <div key={name} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <span className="font-medium text-slate-800">{name}</span>
              <span className={`px-2 py-0.5 rounded font-semibold ${cls}`}>{kind}</span>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={resetDemoData}
        title="Reset Local Demo Database"
        message="This will wipe localStorage changes and restore the fresh seed dataset (32 employees, 15 brands, 33 processes, and December 2026 roster)."
        confirmLabel="Reset Data"
        danger
      />
    </div>
  );
}
