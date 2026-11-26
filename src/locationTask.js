// Tarea en segundo plano: recibe cada lectura de GPS (aunque la app esté cerrada),
// sube tu ubicación, detecta llegadas/salidas y avisa a tu pareja.
// IMPORTANTE: este archivo se importa en index.js, antes que la app, para que la
// tarea exista incluso cuando Android abre la app "por detrás".
import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as Battery from 'expo-battery';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, getDocs, collection, setDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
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
    const coupleSnap = await getDoc(doc(db, 'couples', session.coupleId));
    const members = coupleSnap.data()?.members || [];
    const partnerUid = members.find((m) => m !== session.uid) || null;
    let partnerToken = null;
    if (partnerUid) {
      const p = await getDoc(doc(db, 'users', partnerUid));
      partnerToken = p.data()?.pushToken || null;
    }
    const placesSnap = await getDocs(collection(db, 'couples', session.coupleId, 'places'));
    const places = placesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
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
    // Evita subir de más: solo si pasó tiempo, se movió, o cambió de lugar.
    if (age < 25000 && moved < 25 && last.placeId === placeId) return;
  }
  await setDoc(
    doc(db, 'couples', session.coupleId, 'locations', session.uid),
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
      updatedAt: serverTimestamp(),
    },
    { merge: true }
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

  await addDoc(collection(db, 'couples', session.coupleId, 'events'), {
    uid: session.uid,
    name: session.name,
    type,
    placeId: place.id,
    placeName: place.name,
    icon: place.icon || null,
    clientTime: at,
    at: serverTimestamp(),
  });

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
  await auth.authStateReady();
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

// Procesa las lecturas una tras otra (nunca dos a la vez).
let queue = Promise.resolve();
TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[ldl] error de ubicación', error.message);
    return;
  }
  const locations = data?.locations || [];
  if (!locations.length) return;
  queue = queue.then(() => handleLocations(locations)).catch((e) => console.warn('[ldl]', e.message));
  await queue;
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
    distanceInterval: 10, // ...y solo si te moviste 10 m (ahorra batería cuando estás quieto)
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
