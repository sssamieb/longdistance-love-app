import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import WorldMap from '../components/WorldMap';
import { Avatar, Button, Card, Icon, SplitHeart } from '../ui';
import { C, shadow } from '../theme';
import { timeAgo, minutesSince, firstName, formatDistance } from '../utils';
import { distanceMeters } from '../geo';
import { sendPush } from '../push';

const STALE_MIN = 15;

function toPerson(loc, name, who) {
  if (!loc || loc.lat == null) return null;
  return {
    lat: loc.lat,
    lng: loc.lng,
    accuracy: loc.accuracy,
    color: who === 'me' ? C.primary : C.partner,
    ink: who === 'me' ? '#fff' : C.partnerInk,
    name: who === 'me' ? 'Tú' : firstName(name),
    label: firstName(name).charAt(0).toUpperCase(),
    stale: loc.sharing === false || minutesSince(loc.updatedAt) > STALE_MIN,
  };
}

function MapButton({ icon, label, onPress, disabled, tone }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => [
        { width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow },
        pressed && { transform: [{ scale: 0.95 }] },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Icon name={icon} size={22} color={tone === 'partner' ? C.partnerInk : C.primaryDark} />
    </Pressable>
  );
}

export default function MapScreen({ user, profile, partner, partnerUid, locations, places, coupleId, tracking, goTo }) {
  const insets = useSafeAreaInsets();
  const [, tick] = useState(0);
  const [focus, setFocus] = useState(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000); // refresca "hace X min"
    return () => clearInterval(t);
  }, []);

  const myLoc = locations[user.uid];
  const partnerLoc = partnerUid ? locations[partnerUid] : null;
  const partnerName = firstName(partner?.name);

  const people = useMemo(
    () => [toPerson(myLoc, profile?.name || 'Yo', 'me'), toPerson(partnerLoc, partner?.name, 'partner')].filter(Boolean),
    [myLoc, partnerLoc, profile?.name, partner?.name]
  );

  const mapPlaces = useMemo(
    () => places.map((p) => ({ ...p, partner: (p.owner || p.createdBy) !== user.uid })),
    [places, user.uid]
  );

  // Distancia en línea recta entre los dos (con la última ubicación conocida de cada uno).
  const distance = useMemo(
    () => (myLoc?.lat != null && partnerLoc?.lat != null ? formatDistance(distanceMeters(myLoc, partnerLoc)) : null),
    [myLoc?.lat, myLoc?.lng, partnerLoc?.lat, partnerLoc?.lng]
  );

  const center = (loc) => loc && setFocus({ lat: loc.lat, lng: loc.lng, zoom: 16, key: Date.now() });

  async function sendOk() {
    setSending(true);
    const me = firstName(profile?.name);
    const res = await sendPush(partner?.pushToken, `💌 ${me} llegó bien`, 'No te preocupes ❤️', { type: 'ok' });
    addDoc(collection(db, 'couples', coupleId, 'events'), {
      uid: user.uid, name: profile?.name || '', type: 'ok', at: serverTimestamp(), clientTime: Date.now(),
    }).catch(() => {});
    setSending(false);
    Alert.alert(
      res.ok ? 'Aviso enviado' : 'No se pudo enviar',
      res.ok ? `${partnerName} recibirá una notificación.` : `${partnerName} todavía no activó las notificaciones.`
    );
  }

  // Estado de la pareja, en lenguaje simple.
  let status = { title: `${partnerName} aún no comparte su ubicación`, sub: 'Aparecerá aquí cuando abra la app.', dot: C.faint, icon: 'map-marker-off' };
  if (partnerLoc?.sharing === false) {
    status = { title: 'Ubicación en pausa', sub: `Última vez ${timeAgo(partnerLoc.updatedAt)}`, dot: C.warning, icon: 'pause-circle-outline' };
  } else if (partnerLoc?.lat != null) {
    const stale = minutesSince(partnerLoc.updatedAt) > STALE_MIN;
    status = {
      title: partnerLoc.placeName ? `En ${partnerLoc.placeName}` : 'Fuera de sus lugares',
      sub: `${stale ? 'Sin señal desde' : 'Actualizado'} ${timeAgo(partnerLoc.updatedAt)}`,
      dot: stale ? C.warning : C.success,
      icon: partnerLoc.placeIcon || (partnerLoc.placeName ? 'map-marker-check' : 'walk'),
      battery: partnerLoc.battery,
    };
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <WorldMap people={people} places={mapPlaces} focus={focus} />

      <View style={{ position: 'absolute', top: insets.top + 10, left: 14, right: 14, gap: 10 }}>
        <Pressable onPress={() => center(partnerLoc)} accessibilityLabel={`Centrar el mapa en ${partnerName}`}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }}>
            <Avatar name={partner?.name} who="partner" size={50} dot={status.dot} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 13, color: C.muted, fontWeight: '700' }}>{partnerName}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                <Icon name={status.icon} size={18} color={C.text} />
                <Text style={{ fontSize: 17, color: C.text, fontWeight: '800', flexShrink: 1 }} numberOfLines={1}>{status.title}</Text>
              </View>
              <Text style={{ fontSize: 12.5, color: C.muted, marginTop: 3 }} numberOfLines={1}>{status.sub}</Text>
            </View>
            {status.battery != null && (
              <View style={{ alignItems: 'center', backgroundColor: C.bg, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6 }}>
                <Icon name={status.battery <= 20 ? 'battery-alert-variant-outline' : 'battery-medium'} size={18} color={status.battery <= 20 ? C.danger : C.muted} />
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: status.battery <= 20 ? C.danger : C.muted }}>{status.battery}%</Text>
              </View>
            )}
          </Card>
        </Pressable>

        {distance && (
          <Pressable
            onPress={() => setFocus({ fit: true, key: Date.now() })}
            accessibilityLabel={`${distance.value} ${distance.unit} entre ustedes. Toca para verlos a los dos en el mapa.`}
            style={{ alignSelf: 'center' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 999, paddingVertical: 8, paddingLeft: 10, paddingRight: 16, ...shadow }}>
              <SplitHeart size={22} />
              <Text style={{ fontSize: 17, fontWeight: '800', color: C.text, fontVariant: ['tabular-nums'] }}>
                {distance.value} <Text style={{ fontSize: 14, fontWeight: '700' }}>{distance.unit}</Text>
              </Text>
              <Text style={{ fontSize: 14, color: C.muted, fontWeight: '600' }}>entre ustedes</Text>
            </View>
          </Pressable>
        )}

        {!tracking && (
          <Pressable onPress={() => goTo('settings')}>
            <Card style={{ backgroundColor: C.warningSoft, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name="alert-circle-outline" size={22} color={C.warning} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', color: C.text }}>No estás compartiendo tu ubicación</Text>
                <Text style={{ fontSize: 13, color: C.muted }}>Toca para activarla en Ajustes</Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.muted} />
            </Card>
          </Pressable>
        )}
      </View>

      <View style={{ position: 'absolute', right: 14, bottom: 88, gap: 10 }}>
        <MapButton icon="account-heart-outline" label={`Ver a ${partnerName}`} tone="partner" onPress={() => center(partnerLoc)} disabled={!partnerLoc} />
        <MapButton icon="crosshairs-gps" label="Ver mi ubicación" onPress={() => center(myLoc)} disabled={!myLoc} />
      </View>

      <View style={{ position: 'absolute', bottom: 16, left: 14, right: 14 }}>
        <Button title="Avisar que llegué bien" icon="send-outline" onPress={sendOk} loading={sending} />
      </View>
    </View>
  );
}
