import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const CHANNEL_ID = 'llegadas';

// Cómo se muestran las notificaciones cuando la app está abierta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Llegadas y salidas',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: '#6E5FE0',
    sound: 'default',
  });
}

/** Pide permiso de notificaciones y devuelve el "token" de este teléfono (o null). */
export async function registerForPush() {
  if (!Device.isDevice) return null;
  await ensureChannel(); // en Android 13+ debe existir antes de pedir el token

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return null;

  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) {
    console.warn('[ldl] Falta el projectId de EAS (ejecuta "npx eas-cli init").');
    return null;
  }
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  return token.data;
}

/** Envía una notificación push al teléfono de la otra persona usando el servicio gratuito de Expo. */
export async function sendPush(to, title, body, data = {}) {
  if (!to) return { ok: false, reason: 'sin-token' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000); // sin señal, no se queda esperando para siempre
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, title, body, data, sound: 'default', priority: 'high', channelId: CHANNEL_ID }),
    });
    const json = await res.json();
    const ticket = Array.isArray(json?.data) ? json.data[0] : json?.data;
    return { ok: ticket?.status === 'ok', reason: ticket?.message };
  } catch (e) {
    return { ok: false, reason: e.message };
  } finally {
    clearTimeout(timer);
  }
}
