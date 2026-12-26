// Tarea en segundo plano: recibe cada lectura de GPS (aunque la app esté cerrada),
// sube tu ubicación, detecta llegadas/salidas y avisa a tu pareja.
// IMPORTANTE: este archivo se importa en index.js, antes que la app, para que la
// tarea exista incluso cuando Android abre la app "por detrás".
import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as Battery from 'expo-battery';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from './firebase';
import { getDocRest, listDocsRest, writeDocRest, addDocRest } from './firestoreRest';
import { stepPresence, distanceMeters } from './geo';
import { sendPush } from './push';
import { emojiFor } from './theme';

export const LOCATION_TASK = 'cerca-location';

const K = {
  session: 'cerca:session',
  presence: 'cerca:presence',
  cache: 'cerca:context',
  lastUpload: 'cerca:lastUpload',
};

const CONTEXT_TTL = 2 * 60 * 1000; // vuelve a leer lugares y token cada 2 min
const NOTIFY_COOLDOWN = 10 * 60 * 1000; // no repite el mismo aviso del mismo lugar en 10 min
const HEARTBEAT = 3 * 60 * 1000; // aunque estés quieta, avisa que sigue conectada cada 3 min
const STUCK_AFTER = 90 * 1000; // si procesar una lectura tarda más que esto, se da por trabada

async function getJSON(key, fallback) {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
const setJSON = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value));

// ---- Sesión (quién soy) guardada en el teléfono para la tarea de fondo ----
export const saveSession = (s) => setJSON(K.session, s);
export async function clearSession() {
  await AsyncStorage.multiRemove(Object.values(K));
}
export const invalidateContext = () => AsyncStorage.removeItem(K.cache);

// ---- Datos de la pareja (lugares, token de notificaciones), con caché ----
async function loadContext(session) {
  const cached = await getJSON(K.cache, null);
  if (cached && cached.coupleId === session.coupleId && Date.now() - cached.at < CONTEXT_TTL) return cached;
  try {
    const couple = await getDocRest(`couples/${session.coupleId}`);
    const members = couple?.members || [];
    const partnerUid = members.find((m) => m !== session.uid) || null;
    let partnerToken = null;
    if (partnerUid) {
      const p = await getDocRest(`users/${partnerUid}`);
      partnerToken = p?.pushToken || null;
    }
    const places = await listDocsRest(`couples/${session.coupleId}/places`);
    const ctx = { at: Date.now(), coupleId: session.coupleId, partnerUid, partnerToken, places };
    await setJSON(K.cache, ctx);
    return ctx;
  } catch (e) {
    console.warn('[ldl] no se pudo leer el contexto', e.message);
    return cached || { places: [], partnerToken: null };
  }
}

async function batteryPercent() {
  try {
    const level = await Battery.getBatteryLevelAsync();
    return level >= 0 ? Math.round(level * 100) : null;
  } catch {
    return null;
  }
}

async function maybeUpload(session, loc, currentPlace) {
  if (!loc || (loc.coords.accuracy ?? 0) > 500) return;
  const last = await getJSON(K.lastUpload, null);
  const placeId = currentPlace?.id || null;
  if (last) {
    const moved = distanceMeters(last, loc.coords);
    const age = Date.now() - last.at;
    // Evita subir de más: sube si te moviste o cambiaste de lugar (como mucho cada 25 s),
    // y si estás quieta, igual sube cada 3 min para que tu pareja vea que sigues conectada.
    const changed = moved >= 25 || last.placeId !== placeId;
    if (changed ? age < 25000 : age < HEARTBEAT) return;
  }
  await writeDocRest(
    `couples/${session.coupleId}/locations/${session.uid}`,
    {
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      accuracy: Math.round(loc.coords.accuracy ?? 0),
      speed: loc.coords.speed ?? null,
      battery: await batteryPercent(),
      placeId,
      placeName: currentPlace?.name || null,
      placeIcon: currentPlace?.icon || null,
      sharing: true,
      clientTime: loc.timestamp,
    },
    { serverTimeField: 'updatedAt' }
  );
  await setJSON(K.lastUpload, {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    placeId,
    at: Date.now(),
  });
}

async function reportEvent(session, ctx, presence, ev) {
  const { place, type, at } = ev;
  const entry = presence[place.id];
  const lastNotified = entry.lastNotified || {};
  if (lastNotified[type] && Date.now() - lastNotified[type] < NOTIFY_COOLDOWN) return;
  entry.lastNotified = { ...lastNotified, [type]: Date.now() };

  await addDocRest(
    `couples/${session.coupleId}/events`,
    {
      uid: session.uid,
      name: session.name,
      type,
      placeId: place.id,
      placeName: place.name,
      icon: place.icon || null,
      clientTime: at,
    },
    { serverTimeField: 'at' }
  );

  const wants = type === 'enter' ? place.notifyArrive !== false : place.notifyLeave === true;
  if (wants && ctx.partnerToken) {
    const emoji = emojiFor(place.icon);
    const title =
      type === 'enter' ? `${emoji} ${session.name} llegó a ${place.name}` : `${emoji} ${session.name} salió de ${place.name}`;
    const body = type === 'enter' ? 'Acaba de llegar 💕' : 'Acaba de salir, va en camino 🚶';
    await sendPush(ctx.partnerToken, title, body, { type, placeId: place.id });
  }
}

async function handleLocations(locations) {
  const session = await getJSON(K.session, null);
  if (!session?.uid || !session?.coupleId) return;
  await withTimeout(auth.authStateReady(), 15000, 'sesión');
  if (!auth.currentUser || auth.currentUser.uid !== session.uid) return;

  const ctx = await loadContext(session);
  const presence = await getJSON(K.presence, {});
  const sorted = [...locations].sort((a, b) => a.timestamp - b.timestamp);
  const events = [];

  for (const loc of sorted) {
    for (const place of ctx.places) {
      if ((place.owner || place.createdBy) !== session.uid) continue; // solo mis lugares
      const res = stepPresence(presence[place.id], loc.coords, place);
      presence[place.id] = res.next;
      if (res.event) events.push({ place, type: res.event, at: loc.timestamp });
    }
  }
  // Olvida lugares que se borraron.
  for (const id of Object.keys(presence)) {
    if (!ctx.places.some((p) => p.id === id)) delete presence[id];
  }

  for (const ev of events) {
    try {
      await reportEvent(session, ctx, presence, ev);
    } catch (e) {
      console.warn('[ldl] no se pudo avisar', e.message);
    }
  }
  await setJSON(K.presence, presence);

  const currentPlace = ctx.places.find(
    (p) => presence[p.id]?.state === 'inside' && (p.owner || p.createdBy) === session.uid
  );
  await maybeUpload(session, sorted[sorted.length - 1], currentPlace);
}

function withTimeout(promise, ms, what) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`tardó demasiado: ${what}`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// Procesa las lecturas una tras otra (nunca dos a la vez).
// Si una se quedó trabada (por ejemplo, se cortó la señal a la mitad), no bloquea a las
// siguientes: después de 90 s se la abandona y se sigue con la lectura nueva.
let queue = Promise.resolve();
let busySince = 0;
TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[ldl] error de ubicación', error.message);
    return;
  }
  const locations = data?.locations || [];
  if (!locations.length) return;
  if (busySince && Date.now() - busySince > STUCK_AFTER) {
    console.warn('[ldl] la lectura anterior se trabó; sigo con la nueva');
    queue = Promise.resolve();
    busySince = 0;
  }
  const run = queue.then(async () => {
    const started = Date.now();
    busySince = started;
    try {
      await withTimeout(handleLocations(locations), STUCK_AFTER, 'procesar ubicación');
    } catch (e) {
      console.warn('[ldl]', e.message);
    } finally {
      if (busySince === started) busySince = 0;
    }
  });
  queue = run;
  await run;
});

// ---- Encender / apagar el seguimiento ----
export async function getPermissionStatus() {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  return { foreground: fg.granted, background: bg.granted };
}

export async function requestLocationPermissions() {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return { foreground: false, background: false };
  const bg = await Location.requestBackgroundPermissionsAsync();
  return { foreground: true, background: bg.granted };
}

export async function isTracking() {
  try {
    return await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
  } catch {
    return false;
  }
}

export async function startTracking() {
  if (await isTracking()) return true;
  const perms = await getPermissionStatus();
  if (!perms.foreground || !perms.background) return false;
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 20000, // como mucho cada 20 s...
    distanceInterval: 0, // también estando quieta, para el aviso de "sigo conectada" (el GPS ya está encendido igual)
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Compartiendo tu ubicación',
      notificationBody: 'Tu pareja puede ver dónde estás 💕',
      notificationColor: '#6E5FE0',
      killServiceOnDestroy: false,
    },
  });
  return true;
}

export async function stopTracking() {
  if (await isTracking()) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
}
