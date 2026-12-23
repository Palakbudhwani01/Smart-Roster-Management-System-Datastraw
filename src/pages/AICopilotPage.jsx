import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Send,
  Copy,
  ShieldAlert,
  CalendarClock,
  FileText,
  ArrowRight,
  Users,
  Bot,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { askAICopilot } from '../engine/aiAssistant';
import {
  computePredictiveRiskReport,
  generateShiftHandoverDigest,
} from '../engine/aiResolver';
import { AutoResolveModal } from '../components/ai/AutoResolveModal';
import { formatDisplayDate, formatMonthYear } from '../lib/dateUtils';

const QUICK_PROMPTS = [
  'Auto-resolve conflicts',
  'Who can cover VelvetGlow CS on 28 Dec 2026?',
  'Show pending leave risks',
  'Generate shift handover digest',
  'Who has the highest workload?',
];

function renderInlineFormatting(line) {
  // Pure React JSX parser for **bold** and *italic* — eliminates dangerouslySetInnerHTML completely
  const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return <strong key={idx}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*')) {
      return <em key={idx}>{tok.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{tok}</React.Fragment>;
  });
}

function renderFormattedText(text) {
  return text.split('\n').map((line, i) => (
    <p key={i} className={`text-sm leading-relaxed ${line.trim() === '' ? 'h-2' : ''}`}>
      {renderInlineFormatting(line)}
    </p>
  ));
}

export function AICopilotPage() {
  const { db, activeRoster } = useData();
  const toast = useToast();
  const navigate = useNavigate();
  const endRef = useRef(null);

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [autoResolveOpen, setAutoResolveOpen] = useState(false);
  const [autoResolveBrand, setAutoResolveBrand] = useState('all');

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      title: 'RosterFlow AI Operations Copilot',
      mode: import.meta.env.VITE_ENABLE_REMOTE_LLM === 'true' ? 'remote_llm' : 'local_ai',
      text: 'Ask me about **coverage gaps**, **ranked backup candidates**, **pending leave impact forecasts**, **workload fairness**, or ask me to **auto-resolve conflicts**. Every recommendation is verified against our deterministic constraint engine before anything changes.',
      actions: [
        { type: 'open_auto_resolve', label: 'Preview Auto-Resolve Plan', brandId: 'all' },
      ],
    },
  ]);

  const risk = useMemo(
    () => computePredictiveRiskReport(db, activeRoster),
    [db, activeRoster]
  );

  const sendQuery = async (rawText) => {
    const q = (rawText ?? input).trim();
    if (!q || !db) return;
    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setThinking(true);
    try {
      const reply = await askAICopilot(q, db, activeRoster);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', ...reply },
      ]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } finally {
      setThinking(false);
    }
  };

  const handleAction = (act, msg) => {
    if (act.type === 'open_auto_resolve') {
      setAutoResolveBrand(act.brandId || 'all');
      setAutoResolveOpen(true);
    } else if (act.type === 'navigate' && act.to) {
      navigate(act.to);
    } else if (act.type === 'copy_text') {
      navigator.clipboard?.writeText(msg.copyText || msg.text || '');
      toast.success('Digest copied to clipboard!');
    }
  };

  const handleCopyDigest = () => {
    const digest = generateShiftHandoverDigest(db, activeRoster);
    navigator.clipboard?.writeText(digest.replace(/\*\*/g, ''));
    toast.success('Shift handover digest copied to clipboard!');
  };

  if (!db) return null;

  const critCount = activeRoster
    ? db.scheduling_conflicts.filter(
        (c) => c.roster_id === activeRoster.id && c.severity === 'critical'
      ).length
    : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Main Copilot Chat */}
      <div className="xl:col-span-8 card flex flex-col min-h-[620px] max-h-[78vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1f40cb] text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">AI Operations Copilot</h3>
              <p className="text-[11px] text-slate-500">
                {import.meta.env.VITE_ENABLE_REMOTE_LLM === 'true'
                  ? 'Gemini LLM + verified deterministic constraint tools'
                  : 'Grounded live-data AI engine · Preview-before-apply safety gate'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setAutoResolveBrand('all');
              setAutoResolveOpen(true);
            }}
            disabled={!activeRoster}
            className="btn-primary text-xs py-2"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-Resolve Conflicts ({critCount})
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                  m.role === 'user'
                    ? 'bg-[#1f40cb] text-white rounded-br-sm'
                    : 'bg-slate-50 border border-slate-200/80 text-slate-800 rounded-bl-sm'
                }`}
              >
                {m.role === 'assistant' && m.title && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1f40cb] uppercase tracking-wide mb-1.5">
                    <Bot className="w-3.5 h-3.5" /> {m.title}
                  </div>
                )}
                <div className="space-y-1">{renderFormattedText(m.text)}</div>
                {m.actions?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3 pt-2.5 border-t border-slate-200/70">
                    {m.actions.map((act, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAction(act, m)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          idx === 0
                            ? 'bg-[#1f40cb] text-white hover:bg-[#1834aa]'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {act.type === 'copy_text' ? <Copy className="w-3 h-3" /> : <ArrowRight className="w-3 h-3" />}
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {thinking && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-500">
                Analyzing live schedules &amp; constraints…
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Prompt Suggestions + Input */}
        <div className="p-4 border-t border-slate-100 bg-white space-y-2.5 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendQuery(p)}
                className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-600 hover:border-[#1f40cb] hover:text-[#1f40cb] transition-colors"
              >
                {p}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuery();
            }}
            className="flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about gaps, backups, leaves..."
              className="input-field py-2.5"
            />
            <button type="submit" disabled={thinking || !input.trim()} className="btn-primary py-2.5 shrink-0">
              <Send className="w-4 h-4" /> Ask
            </button>
          </form>
        </div>
      </div>

      {/* Right Intelligence Panels */}
      <div className="xl:col-span-4 space-y-5">
        {/* Handover Digest Quick Action */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1f40cb]" /> Shift Handover Digest
            </h4>
          </div>
          <p className="text-xs text-slate-500">
            Generate a ready-to-share executive summary for {activeRoster ? formatMonthYear(activeRoster.year, activeRoster.month) : 'your active roster'}.
          </p>
          <div className="flex gap-2">
            <button onClick={() => sendQuery('Generate shift handover digest')} className="btn-secondary text-xs py-1.5 flex-1">
              Preview in Chat
            </button>
            <button onClick={handleCopyDigest} className="btn-primary text-xs py-1.5 flex-1">
              <Copy className="w-3.5 h-3.5" /> Copy Digest
            </button>
          </div>
        </div>

        {/* Predictive Pending Leave Impact */}
        <div className="card p-5 space-y-3">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-amber-500" /> Pending Leave Risk Forecast
          </h4>
          {risk.pendingLeaveRisks.length === 0 ? (
            <p className="text-xs text-slate-500">No pending leaves impact the active roster month.</p>
          ) : (
            <div className="space-y-2">
              {risk.pendingLeaveRisks.map((p) => (
                <div
                  key={p.leave.id}
                  className={`rounded-xl border p-3 text-xs ${
                    p.newGapCount > 0
                      ? 'bg-rose-50/60 border-rose-200'
                      : 'bg-emerald-50/50 border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{p.employee?.full_name}</span>
                    <span className="text-[10px] font-medium text-slate-500">
                      {formatDisplayDate(p.leave.start_date)}
                    </span>
                  </div>
                  <p className={`mt-1 font-medium ${p.newGapCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {p.newGapCount > 0
                      ? `⚠ ${p.newGapCount} new critical gap(s): ${p.affectedBrands.join(', ')}`
                      : '✓ Safe — team covers SLA'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Single-Resource Risk Exposure */}
        <div className="card p-5 space-y-3">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" /> Single-Point Failure Brands
          </h4>
          <p className="text-xs text-slate-500">
            Single-resource brands with zero backup specialist mapped.
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {risk.singlePointBrands.slice(0, 6).map((b) => (
              <div key={b.brand.id} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-200 px-3 py-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{b.brand.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    Primary: {b.primaryNames.join(', ') || 'None'}
                  </p>
                </div>
                <span
                  className={`badge text-[10px] shrink-0 ${
                    b.riskLevel === 'high'
                      ? 'bg-rose-50 text-rose-700 ring-rose-200'
                      : 'bg-amber-50 text-amber-800 ring-amber-200'
                  }`}
                >
                  {b.riskLevel === 'high' ? '365d Risk' : 'No Backup'}
                </span>
              </div>
            ))}
            {risk.singlePointBrands.length === 0 && (
              <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Every single-resource brand has a backup mapped!
              </p>
            )}
          </div>
        </div>
      </div>

      <AutoResolveModal
        open={autoResolveOpen}
        onClose={() => setAutoResolveOpen(false)}
        initialBrandId={autoResolveBrand}
      />
    </div>
  );
}
