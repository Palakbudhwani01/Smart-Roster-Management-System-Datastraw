export const APP_NAME = 'RosterFlow';
export const APP_SUBTITLE = 'Smart Workforce & Operations Management';
export const ORG_NAME = 'Datastraw Technologies';

export const DAY_NAMES_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEK_DAYS_ORDERED = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const FULL_DAYS_ORDERED = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const DAY_FULL_TO_SHORT = {
  Sunday: 'Sun',
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};

export const PROCESS_CATALOG = {
  CS: {
    code: 'CS',
    name: 'Customer Support',
    shortName: 'CS',
    color: '#4f46e5',
    bgClass: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    description: 'Inbound omnichannel tickets, live chat, calls, and order queries.',
  },
  ACC: {
    code: 'ACC',
    name: 'Abandoned Cart Conversion',
    shortName: 'ACC',
    color: '#0284c7',
    bgClass: 'bg-sky-50 text-sky-700 ring-sky-200',
    description: 'Outbound follow-ups and recovery campaigns for incomplete checkouts.',
  },
  NDR: {
    code: 'NDR',
    name: 'Non-Delivery Report Management',
    shortName: 'NDR',
    color: '#d97706',
    bgClass: 'bg-amber-50 text-amber-700 ring-amber-200',
    description: 'Courier exception handling, re-attempt coordination, and RTO reduction.',
  },
  RET: {
    code: 'RET',
    name: 'Retention',
    shortName: 'RET',
    color: '#059669',
    bgClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    description: 'Win-back calls, subscription renewals, VIP care, and repeat purchase drives.',
  },
  OTH: {
    code: 'OTH',
    name: 'Other Operations',
    shortName: 'OTH',
    color: '#7c3aed',
    bgClass: 'bg-violet-50 text-violet-700 ring-violet-200',
    description: 'Warranty claims, catalog QA, or brand-specific operational workflows.',
  },
};

export const ROSTER_STATUSES = {
  WORKING: {
    label: 'WORKING',
    short: 'W',
    cellClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  'WEEKLY OFF': {
    label: 'WEEKLY OFF',
    short: 'WO',
    cellClass: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/80',
    badgeClass: 'bg-slate-100 text-slate-600 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
  LEAVE: {
    label: 'LEAVE',
    short: 'LV',
    cellClass: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100',
    badgeClass: 'bg-rose-50 text-rose-700 ring-rose-200',
    dotClass: 'bg-rose-500',
  },
  'COMP-OFF': {
    label: 'COMP-OFF',
    short: 'CO',
    cellClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
    dotClass: 'bg-amber-500',
  },
  'PUBLIC HOLIDAY': {
    label: 'PUBLIC HOLIDAY',
    short: 'PH',
    cellClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  'NOT REQUIRED': {
    label: 'NOT REQUIRED',
    short: 'NR',
    cellClass: 'bg-slate-50 text-slate-400 border-slate-200/70 hover:bg-slate-100',
    badgeClass: 'bg-slate-50 text-slate-500 ring-slate-200',
    dotClass: 'bg-slate-300',
  },
};

export const CONFLICT_TYPES = {
  no_employee_available: { label: 'No Employee Available', defaultSeverity: 'critical' },
  insufficient_staffing: { label: 'Insufficient Staffing', defaultSeverity: 'critical' },
  assigned_on_leave: { label: 'Assigned While on Leave', defaultSeverity: 'critical' },
  assigned_on_weekly_off: { label: 'Assigned on Weekly Off', defaultSeverity: 'warning' },
  incompatible_overlap: { label: 'Incompatible Overlap', defaultSeverity: 'critical' },
  capacity_exceeded: { label: 'Capacity Exceeded', defaultSeverity: 'warning' },
  multi_brand_cascade_gap: { label: 'Multi-Brand Cascade Gap', defaultSeverity: 'critical' },
  mandatory_constraint_violated: { label: 'Mandatory Constraint Violated', defaultSeverity: 'critical' },
};

export const SEVERITY_STYLES = {
  critical: {
    label: 'Critical',
    badgeClass: 'bg-rose-50 text-rose-700 ring-rose-200',
    borderClass: 'border-l-rose-500',
    bgClass: 'bg-rose-50/50',
  },
  warning: {
    label: 'Warning',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
    borderClass: 'border-l-amber-500',
    bgClass: 'bg-amber-50/40',
  },
  informational: {
    label: 'Informational',
    badgeClass: 'bg-sky-50 text-sky-700 ring-sky-200',
    borderClass: 'border-l-sky-500',
    bgClass: 'bg-sky-50/40',
  },
};

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const DEFAULT_REFERENCE_DATE = '2026-12-23';
export const DEFAULT_MONTH = 12;
export const DEFAULT_YEAR = 2026;
