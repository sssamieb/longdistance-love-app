import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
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
export const db = getFirestore(app);
