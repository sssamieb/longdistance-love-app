import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from 'firebase/auth';
import { initializeFirestore, getFirestore, disableNetwork, enableNetwork } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig } from './firebaseConfig';

export const isConfigured = !String(firebaseConfig.apiKey).startsWith('PEGA_AQUI');

const app = getApps().length
  ? getApp()
  : initializeApp(isConfigured ? firebaseConfig : { apiKey: 'none', projectId: 'none', appId: 'none' });

let authInstance;
try {
  // Guarda la sesión en el teléfono para no tener que iniciar sesión cada vez.
  authInstance = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
} catch {
  authInstance = getAuth(app); // ya estaba inicializado (recarga en desarrollo)
}

export const auth = authInstance;
let dbInstance;
try {
  // "Long polling" es más estable en celulares que la conexión por streaming
  // cuando la señal va y viene.
  dbInstance = initializeFirestore(app, { experimentalForceLongPolling: true });
} catch {
  dbInstance = getFirestore(app); // ya estaba inicializado (recarga en desarrollo)
}
export const db = dbInstance;

// Reinicia la conexión con Firestore. Se usa al volver a la app y cuando vuelve la señal,
// porque a veces la conexión queda "colgada" y los datos dejan de actualizarse.
let reconnecting = null;
export function reconnectFirestore() {
  if (!reconnecting) {
    reconnecting = disableNetwork(db)
      .then(() => enableNetwork(db))
      .catch((e) => console.warn('[ldl] reconectar', e.message))
      .finally(() => {
        reconnecting = null;
      });
  }
  return reconnecting;
}
