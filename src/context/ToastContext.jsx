import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

let toastIdCounter = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'info', duration = 4200, title = '') => {
      const id = toastIdCounter++;
      setToasts((prev) => [...prev.slice(-4), { id, message, type, title }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [removeToast]
  );

  const toast = {
    success: (msg, title = 'Success') => addToast(msg, 'success', 4000, title),
    error: (msg, title = 'Error') => addToast(msg, 'error', 5500, title),
    warning: (msg, title = 'Attention') => addToast(msg, 'warning', 5200, title),
    info: (msg, title = 'Info') => addToast(msg, 'info', 4000, title),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => {
          const styles = {
            success: {
              border: 'border-emerald-200 bg-white',
              icon: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
              titleColor: 'text-emerald-900',
            },
            error: {
              border: 'border-rose-200 bg-white',
              icon: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
              titleColor: 'text-rose-900',
            },
            warning: {
              border: 'border-amber-200 bg-white',
              icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
              titleColor: 'text-amber-900',
            },
            info: {
              border: 'border-indigo-200 bg-white',
              icon: <Info className="w-5 h-5 text-indigo-500 shrink-0" />,
              titleColor: 'text-indigo-900',
            },
          }[t.type] || {
            border: 'border-slate-200 bg-white',
            icon: <Info className="w-5 h-5 text-slate-500 shrink-0" />,
            titleColor: 'text-slate-900',
          };

          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${styles.border} p-3.5 shadow-dropdown`}
            >
              {styles.icon}
              <div className="flex-1 min-w-0">
                {t.title && <p className={`text-xs font-semibold ${styles.titleColor}`}>{t.title}</p>}
                <p className="text-sm text-slate-700 leading-snug mt-0.5">{t.message}</p>
              </div>
              <button
                onClick={() => removeToast(t.id)}
                className="text-slate-400 hover:text-slate-600 rounded p-0.5 transition-colors"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
