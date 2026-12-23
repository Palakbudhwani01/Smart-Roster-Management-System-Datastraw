import React from 'react';

export function StatCard({ label, value, helper, icon: Icon, tone = 'indigo', onClick }) {
  const toneClasses = {
    indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    rose: 'bg-rose-50 text-rose-600 ring-rose-100',
    sky: 'bg-sky-50 text-sky-600 ring-sky-100',
    violet: 'bg-violet-50 text-violet-600 ring-violet-100',
    slate: 'bg-slate-100 text-slate-600 ring-slate-200',
  }[tone] || 'bg-indigo-50 text-indigo-600 ring-indigo-100';

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card p-4 text-left w-full ${onClick ? 'hover:border-indigo-200 hover:shadow-card-hover transition-all cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums tracking-tight">
            {value}
          </p>
          {helper && <p className="text-[11px] text-slate-500 mt-1 leading-snug">{helper}</p>}
        </div>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ring-1 shrink-0 ${toneClasses}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </Wrapper>
  );
}

export function StatusBadge({ children, className = '' }) {
  return <span className={`badge ${className}`}>{children}</span>;
}

export function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div className="card p-10 text-center flex flex-col items-center justify-center">
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <p className="text-sm text-slate-500 mt-1 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
