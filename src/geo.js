// Lógica de "¿está dentro del lugar?" hecha a mano para que sea más exacta
// y no dé falsas alarmas por saltos del GPS.

const EARTH_RADIUS = 6371000;
const toRad = (d) => (d * Math.PI) / 180;

export function distanceMeters(a, b) {
  const lat1 = a.latitude ?? a.lat;
  const lng1 = a.longitude ?? a.lng;
  const lat2 = b.latitude ?? b.lat;
  const lng2 = b.longitude ?? b.lng;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
}

// Lecturas con un error mayor a esto se ignoran (p. ej. ubicación por antenas).
export const MAX_ACCURACY = 80;

/**
 * Avanza el estado de presencia de UN lugar con una nueva lectura de GPS.
 *
 * Reglas:
 *  - "Dentro" = a menos de `radius` del centro.
 *  - "Fuera"  = a más de `radius + margen` (el margen evita que entre/salga sin parar
 *    si la persona está justo en el borde).
 *  - Hacen falta 2 lecturas seguidas para confirmar, salvo que una sola lectura muy
 *    precisa deje clarísimo que está dentro/fuera.
 *  - El primer estado al abrir la app se fija en silencio (no avisa "llegó a casa"
 *    solo porque ya estaba en casa).
 */
export function stepPresence(prev, coords, place) {
  const p = prev || { state: 'unknown', inStreak: 0, outStreak: 0 };
  const accuracy = coords.accuracy ?? 50;
  if (accuracy > MAX_ACCURACY) return { next: p, event: null };

  const d = distanceMeters(coords, place);
  const r = place.radius || 100;
  const exitR = r + Math.max(40, r * 0.4);

  let inStreak = p.inStreak || 0;
  let outStreak = p.outStreak || 0;
  if (d <= r) {
    inStreak += 1;
    outStreak = 0;
  } else if (d > exitR) {
    outStreak += 1;
    inStreak = 0;
  } else {
    inStreak = 0;
    outStreak = 0;
  }

  const clearlyInside = accuracy <= 35 && d + accuracy <= r;
  const clearlyOutside = d - accuracy > exitR;

  let state = p.state;
  let event = null;
  if (state !== 'inside' && (inStreak >= 2 || clearlyInside)) {
    event = state === 'outside' ? 'enter' : null;
    state = 'inside';
  } else if (state !== 'outside' && (outStreak >= 2 || clearlyOutside)) {
    event = state === 'inside' ? 'exit' : null;
    state = 'outside';
  }

  return { next: { ...p, state, inStreak, outStreak }, event, distance: d };
}
