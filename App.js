import { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, AppState, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import * as Network from 'expo-network';
import { auth, db, isConfigured, reconnectFirestore } from './src/firebase';
import { C } from './src/theme';
import { s, Icon, Logo } from './src/ui';
import { registerForPush } from './src/push';
import { saveSession, startTracking, isTracking, getPermissionStatus, invalidateContext } from './src/locationTask';
import AuthScreen from './src/screens/AuthScreen';
import PairScreen from './src/screens/PairScreen';
import MapScreen from './src/screens/MapScreen';
import PlacesScreen from './src/screens/PlacesScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import SettingsScreen from './src/screens/SettingsScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {isConfigured ? <Root /> : <SetupNeeded />}
    </SafeAreaProvider>
  );
}

function Root() {
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(undefined);
  const [couple, setCouple] = useState(undefined);

  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u || null)), []);

  useEffect(() => {
    if (!user) return setProfile(null);
    return onSnapshot(doc(db, 'users', user.uid), (snap) => setProfile(snap.exists() ? snap.data() : {}), () => setProfile({}));
  }, [user]);

  const coupleId = profile?.coupleId || null;
  useEffect(() => {
    if (!coupleId) return setCouple(null);
    return onSnapshot(
      doc(db, 'couples', coupleId),
      (snap) => setCouple(snap.exists() ? { id: snap.id, ...snap.data() } : null),
      () => setCouple(null)
    );
  }, [coupleId]);

  if (user === undefined || (user && profile === undefined) || (coupleId && couple === undefined)) return <Splash />;
  if (!user) return <AuthScreen />;
  if (!couple || (couple.members?.length || 0) < 2) return <PairScreen user={user} profile={profile} couple={couple} />;
  return <Main user={user} profile={profile} couple={couple} />;
}

const TABS = [
  { key: 'map', icon: 'map-outline', iconOn: 'map', label: 'Mapa' },
  { key: 'places', icon: 'map-marker-radius-outline', iconOn: 'map-marker-radius', label: 'Lugares' },
  { key: 'history', icon: 'history', iconOn: 'history', label: 'Historial' },
  { key: 'settings', icon: 'cog-outline', iconOn: 'cog', label: 'Ajustes' },
];

function Main({ user, profile, couple }) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('map');
  const [partner, setPartner] = useState(null);
  const [locations, setLocations] = useState({});
  const [places, setPlaces] = useState([]);
  const [events, setEvents] = useState([]);
  const [tracking, setTracking] = useState(true);
  const partnerUid = couple.members.find((m) => m !== user.uid);
  const sharing = profile?.sharing !== false;

  // Datos en tiempo real.
  useEffect(() => {
    if (!partnerUid) return;
    return onSnapshot(doc(db, 'users', partnerUid), (snap) => setPartner(snap.data() || null), () => {});
  }, [partnerUid]);
  useEffect(
    () => onSnapshot(collection(db, 'couples', couple.id, 'locations'), (snap) => {
      const m = {};
      snap.forEach((d) => (m[d.id] = d.data()));
      setLocations(m);
    }, () => {}),
    [couple.id]
  );
  useEffect(
    () => onSnapshot(collection(db, 'couples', couple.id, 'places'), (snap) => {
      setPlaces(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '')));
      invalidateContext();
    }, () => {}),
    [couple.id]
  );
  useEffect(
    () => onSnapshot(query(collection(db, 'couples', couple.id, 'events'), orderBy('at', 'desc'), limit(60)), (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {}),
    [couple.id]
  );

  // Si la conexión con Firestore quedó colgada (por ejemplo, después de perder la señal),
  // la reinicia al volver a la app y cuando el celular recupera internet.
  useEffect(() => {
    let wentAway = false;
    let online = null;
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'background') wentAway = true;
      else if (st === 'active' && wentAway) {
        wentAway = false;
        reconnectFirestore();
      }
    });
    const netSub = Network.addNetworkStateListener((st) => {
      const now = st.isInternetReachable ?? st.isConnected;
      if (now == null) return;
      if (now && online === false) reconnectFirestore();
      online = now;
    });
    return () => {
      appSub.remove();
      netSub.remove();
    };
  }, []);

  // Guarda la sesión para la tarea de fondo y registra notificaciones.
  useEffect(() => {
    saveSession({ uid: user.uid, coupleId: couple.id, name: profile?.name || user.displayName || 'Tu pareja' });
  }, [user.uid, couple.id, profile?.name, user.displayName]);

  useEffect(() => {
    registerForPush()
      .then((token) => token && token !== profile?.pushToken && setDoc(doc(db, 'users', user.uid), { pushToken: token }, { merge: true }))
      .catch((e) => console.warn('[ldl] push', e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid]);

  const refreshTracking = useCallback(async () => setTracking(await isTracking()), []);

  // Enciende el seguimiento si está permitido; revisa cada vez que vuelves a la app.
  useEffect(() => {
    async function ensure() {
      const perms = await getPermissionStatus();
      if (sharing && perms.foreground && perms.background) await startTracking().catch((e) => console.warn('[ldl]', e.message));
      refreshTracking();
    }
    ensure();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && ensure());
    return () => sub.remove();
  }, [sharing, refreshTracking]);

  const common = { user, profile, partner, partnerUid, locations, places, coupleId: couple.id, couple, tracking };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'map' && <MapScreen {...common} goTo={setTab} />}
        {tab === 'places' && <PlacesScreen {...common} />}
        {tab === 'history' && <HistoryScreen {...common} events={events} />}
        {tab === 'settings' && <SettingsScreen {...common} refreshTracking={refreshTracking} />}
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.border, paddingBottom: insets.bottom + 6, paddingTop: 8 }}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={{ flex: 1, alignItems: 'center', gap: 3 }} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={t.label}>
              <View style={{ paddingHorizontal: 18, paddingVertical: 4, borderRadius: 16, backgroundColor: active ? C.primarySoft : 'transparent' }}>
                <Icon name={active ? t.iconOn : t.icon} size={23} color={active ? C.primaryDark : C.muted} />
              </View>
              <Text style={{ fontSize: 11.5, fontWeight: active ? '800' : '600', color: active ? C.primaryDark : C.muted }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Splash() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg, gap: 16 }}>
      <Logo size={128} />
      <ActivityIndicator color={C.primary} />
    </View>
  );
}

function SetupNeeded() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 12, flexGrow: 1, justifyContent: 'center' }}>
        <Icon name="wrench-outline" size={44} color={C.primary} />
        <Text style={s.h1}>Falta configurar Firebase</Text>
        <Text style={s.p}>Abre el archivo src/firebaseConfig.js y pega los datos de tu proyecto de Firebase (Paso 1 de GUIA.md).</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
