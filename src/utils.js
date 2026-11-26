export function toDate(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v === 'number') return new Date(v);
  return null;
}

export function minutesSince(v) {
  const d = toDate(v);
  return d ? (Date.now() - d.getTime()) / 60000 : Infinity;
}

export function timeAgo(v) {
  const d = toDate(v);
  if (!d) return '';
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 45) return 'justo ahora';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatWhen(v) {
  const d = toDate(v);
  if (!d) return '';
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86400000);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, today)) return `Hoy ${hm}`;
  if (same(d, yesterday)) return `Ayer ${hm}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${hm}`;
}

/** 8540123 m -> { value: '8.540', unit: 'km' }; 350 m -> { value: '350', unit: 'm' } */
export function formatDistance(meters) {
  if (meters == null || !isFinite(meters)) return null;
  if (meters < 1000) return { value: String(Math.max(10, Math.round(meters / 10) * 10)), unit: 'm' };
  const km = meters / 1000;
  const value = km < 10 ? km.toFixed(1).replace('.', ',') : String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return { value, unit: 'km' };
}

export function firstName(name) {
  return (name || '').trim().split(/\s+/)[0] || 'Tu pareja';
}
