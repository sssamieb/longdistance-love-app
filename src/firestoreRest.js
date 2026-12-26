// Firestore por HTTP simple (API REST), para la tarea de segundo plano.
//
// ¿Por qué no usar el SDK normal ahí? El SDK mantiene una conexión abierta que, cuando el
// celular pierde señal estando en segundo plano, puede quedarse "colgada": las escrituras
// nunca terminan y la ubicación deja de subirse hasta que se fuerza la detención de la app.
// Con peticiones HTTP sueltas cada lectura/escritura termina sí o sí (bien o con error),
// y la siguiente lectura del GPS vuelve a intentarlo.
// Las reglas de seguridad de Firestore se aplican igual que con el SDK.
import { auth } from './firebase';
import { firebaseConfig } from './firebaseConfig';

const ROOT = `projects/${firebaseConfig.projectId}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1';
const TIMEOUT = 15000;

async function request(method, url, body) {
  const user = auth.currentUser;
  if (!user) throw new Error('sin sesión');
  const token = await user.getIdToken();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    if (res.status === 404) return null;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
    return json;
  } finally {
    clearTimeout(timer);
  }
}

// ---- Conversión entre valores de JS y el formato de Firestore ----
function encode(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: encodeFields(v) } };
}
const encodeFields = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, encode(v)]));

function decode(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  return null;
}
const decodeFields = (fields) => Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, decode(v)]));
const idOf = (name) => name.split('/').pop();

// ---- Operaciones ----
/** Lee un documento. Devuelve null si no existe. */
export async function getDocRest(path) {
  const json = await request('GET', `${API}/${ROOT}/${path}`);
  return json ? { id: idOf(json.name), ...decodeFields(json.fields) } : null;
}

/** Lee todos los documentos de una colección (hasta 300). */
export async function listDocsRest(path) {
  const json = await request('GET', `${API}/${ROOT}/${path}?pageSize=300`);
  return (json?.documents || []).map((d) => ({ id: idOf(d.name), ...decodeFields(d.fields) }));
}

/**
 * Escribe campos en un documento sin borrar los demás (como setDoc con merge).
 * `serverTimeField` (opcional) se rellena con la hora del servidor.
 * `createOnly` hace que falle si el documento ya existe.
 */
export async function writeDocRest(path, data, { serverTimeField, createOnly } = {}) {
  const write = {
    update: { name: `${ROOT}/${path}`, fields: encodeFields(data) },
    updateMask: { fieldPaths: Object.keys(data).map((k) => `\`${k}\``) },
  };
  if (serverTimeField) write.updateTransforms = [{ fieldPath: serverTimeField, setToServerValue: 'REQUEST_TIME' }];
  if (createOnly) write.currentDocument = { exists: false };
  await request('POST', `${API}/${ROOT.replace(/\/documents$/, '')}/documents:commit`, { writes: [write] });
}

/** Crea un documento con un id al azar dentro de una colección. */
export function addDocRest(collectionPath, data, opts = {}) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 20; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return writeDocRest(`${collectionPath}/${id}`, data, { ...opts, createOnly: true });
}
