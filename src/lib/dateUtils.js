import { DAY_NAMES_FULL, DAY_NAMES_SHORT, MONTHS } from './constants.js';

export function pad2(num) {
  return String(num).padStart(2, '0');
}

export function formatDateISO(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function getMonthDates(year, month) {
  const total = getDaysInMonth(year, month);
  const dates = [];
  for (let d = 1; d <= total; d++) {
    dates.push(formatDateISO(year, month, d));
  }
  return dates;
}

export function parseISODateUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function getDayIndex(dateStr) {
  return parseISODateUTC(dateStr).getUTCDay(); // 0 = Sun, 6 = Sat
}

export function getDayShort(dateStr) {
  return DAY_NAMES_SHORT[getDayIndex(dateStr)];
}

export function getDayFull(dateStr) {
  return DAY_NAMES_FULL[getDayIndex(dateStr)];
}

export function getWeekDifference(dateStr, anchorDateStr) {
  const d1 = parseISODateUTC(dateStr);
  const d2 = parseISODateUTC(anchorDateStr);
  const diffDays = Math.floor((d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24));
  return Math.floor(diffDays / 7);
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const [, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

export function formatMonthYear(year, month) {
  return `${MONTHS[month - 1]} ${year}`;
}

export function isDateInRange(dateStr, startStr, endStr) {
  return dateStr >= startStr && dateStr <= endStr;
}

export function expandDateRange(startStr, endStr) {
  const result = [];
  const start = parseISODateUTC(startStr);
  const end = parseISODateUTC(endStr);
  const cur = new Date(start.getTime());
  while (cur <= end) {
    result.push(
      formatDateISO(cur.getUTCFullYear(), cur.getUTCMonth() + 1, cur.getUTCDate())
    );
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return result;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDisplayDate(isoString.slice(0, 10));
}

export function getInitials(fullName) {
  if (!fullName) return 'RF';
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function csvEscape(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
