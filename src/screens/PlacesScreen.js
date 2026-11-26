import { useState } from 'react';
import { View, Text, ScrollView, Pressable, Modal, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import WorldMap from '../components/WorldMap';
import { Button, Card, Chip, Icon, IconBadge, Input, s } from '../ui';
import { C, PLACE_ICONS, DEFAULT_PLACE_ICON, RADII } from '../theme';
import { firstName } from '../utils';
import { invalidateContext } from '../locationTask';

export const placeOwner = (p) => p.owner || p.createdBy;

export default function PlacesScreen({ user, partnerUid, partner, places, coupleId, locations }) {
  const [editing, setEditing] = useState(null); // null | {} (nuevo) | lugar
  const partnerName = firstName(partner?.name);
  const notifyLabel = (p) =>
    [p.notifyArrive !== false && 'al llegar', p.notifyLeave && 'al salir'].filter(Boolean).join(' y ') || 'sin avisos';
  const mine = places.filter((p) => placeOwner(p) === user.uid);
  const theirs = places.filter((p) => placeOwner(p) !== user.uid);

  const row = (p, editable) => (
    <Pressable key={p.id} onPress={editable ? () => setEditing(p) : undefined} disabled={!editable} accessibilityRole={editable ? 'button' : undefined}>
      {({ pressed }) => (
        <Card style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }, pressed && { opacity: 0.85 }]}>
          <IconBadge name={p.icon || DEFAULT_PLACE_ICON} tone={editable ? 'primary' : 'partner'} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 16.5, fontWeight: '800', color: C.text }} numberOfLines={1}>{p.name}</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginTop: 3 }} numberOfLines={1}>
              {p.radius} m · {editable ? `${partnerName} recibe aviso ${notifyLabel(p)}` : `recibes aviso ${notifyLabel(p)}`}
            </Text>
          </View>
          {editable && <Icon name="chevron-right" size={22} color={C.faint} />}
        </Card>
      )}
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 40 }}>
        <View style={{ gap: 6, marginBottom: 6 }}>
          <Text style={s.h1}>Lugares</Text>
          <Text style={s.p}>Marca los lugares a los que vas. Cuando llegues a uno, {partnerName} recibe una notificación.</Text>
        </View>

        <Text style={s.label}>Mis lugares</Text>
        {mine.length === 0 ? (
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
            <IconBadge name="map-marker-plus-outline" size={60} />
            <Text style={s.h2}>Agrega tu primer lugar</Text>
            <Text style={[s.p, { textAlign: 'center' }]}>Empieza por tu casa, la universidad o el trabajo.</Text>
          </Card>
        ) : (
          mine.map((p) => row(p, true))
        )}
        <Button title="Agregar lugar" icon="plus" variant={mine.length ? 'soft' : 'primary'} onPress={() => setEditing({})} />

        <Text style={[s.label, { marginTop: 18 }]}>Lugares de {partnerName}</Text>
        {theirs.length === 0 ? (
          <Text style={[s.p, { fontSize: 14 }]}>{partnerName} todavía no marcó ningún lugar. Los marca desde su celular.</Text>
        ) : (
          theirs.map((p) => row(p, false))
        )}
      </ScrollView>

      <Modal visible={!!editing} animationType="slide" onRequestClose={() => setEditing(null)}>
        {editing && (
          <PlaceEditor
            place={editing}
            user={user}
            partnerUid={partnerUid}
            partnerName={partnerName}
            coupleId={coupleId}
            myLoc={locations[user.uid]}
            onClose={() => setEditing(null)}
          />
        )}
      </Modal>
    </SafeAreaView>
  );
}

function PlaceEditor({ place, user, partnerUid, partnerName, coupleId, myLoc, onClose }) {
  const isNew = !place.id;
  const [name, setName] = useState(place.name || '');
  const [icon, setIcon] = useState(place.icon || PLACE_ICONS[0].icon);
  const [radius, setRadius] = useState(place.radius || 100);
  const [notifyArrive, setNotifyArrive] = useState(place.notifyArrive !== false);
  const [notifyLeave, setNotifyLeave] = useState(!!place.notifyLeave);
  const [point, setPoint] = useState(
    place.lat != null ? { lat: place.lat, lng: place.lng } : myLoc?.lat != null ? { lat: myLoc.lat, lng: myLoc.lng } : null
  );
  const [focus, setFocus] = useState(point ? { ...point, zoom: 17, key: 'init' } : null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  async function useCurrent() {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Necesitamos permiso de ubicación para usar tu posición actual.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setPoint(p);
      setFocus({ ...p, zoom: 17, key: Date.now() });
      if (pos.coords.accuracy > 40) {
        Alert.alert('Ubicación poco precisa', `El GPS tiene un margen de ±${Math.round(pos.coords.accuracy)} m. Si puedes, toca el mapa en el punto exacto.`);
      }
    } catch (e) {
      Alert.alert('No pudimos ubicarte', e.message);
    } finally {
      setLocating(false);
    }
  }

  async function save() {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Ponle un nombre, por ejemplo "Casa".');
    if (!point) return Alert.alert('Falta el lugar', 'Toca el mapa o usa tu ubicación actual.');
    setSaving(true);
    const data = { name: name.trim(), icon, radius, owner: user.uid, notifyArrive, notifyLeave, lat: point.lat, lng: point.lng, updatedAt: serverTimestamp() };
    try {
      if (isNew) await addDoc(collection(db, 'couples', coupleId, 'places'), { ...data, createdBy: user.uid, createdAt: serverTimestamp() });
      else await updateDoc(doc(db, 'couples', coupleId, 'places', place.id), data);
      await invalidateContext();
      onClose();
    } catch (e) {
      Alert.alert('No se pudo guardar', e.message);
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    Alert.alert('¿Borrar este lugar?', `"${place.name}" se borrará para los dos.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await deleteDoc(doc(db, 'couples', coupleId, 'places', place.id));
          await invalidateContext();
          onClose();
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Cerrar" style={{ padding: 8 }}>
          <Icon name="close" size={24} color={C.muted} />
        </Pressable>
        <Text style={s.h2}>{isNew ? 'Nuevo lugar' : 'Editar lugar'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 22, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 10 }}>
          <View style={{ height: 250, borderRadius: 22, overflow: 'hidden', borderWidth: 1.5, borderColor: C.border }}>
            <WorldMap focus={focus} pick={point ? { ...point, radius } : null} onPress={setPoint} />
            {!point && (
              <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: 'rgba(255,255,255,.95)', borderRadius: 12, padding: 10 }}>
                <Text style={{ textAlign: 'center', fontWeight: '700', color: C.text }}>Toca el mapa para marcar el lugar</Text>
              </View>
            )}
          </View>
          <Button title="Usar mi ubicación actual" icon="crosshairs-gps" variant="soft" small onPress={useCurrent} loading={locating} />
        </View>

        <Field label="Nombre">
          <Input placeholder="Casa, Universidad, Trabajo…" value={name} onChangeText={setName} />
        </Field>

        <Field label="Ícono">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PLACE_ICONS.map((p) => {
              const on = icon === p.icon;
              return (
                <Pressable
                  key={p.icon}
                  onPress={() => setIcon(p.icon)}
                  accessibilityState={{ selected: on }}
                  style={{ width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.primary : '#fff', borderWidth: 1.5, borderColor: on ? C.primary : C.border }}
                >
                  <Icon name={p.icon} size={24} color={on ? '#fff' : C.muted} />
                </Pressable>
              );
            })}
          </View>
        </Field>

        <Field label="Tamaño de la zona" hint="Casa o departamento: 50–100 m. Universidad o lugares grandes: 150–400 m. Dentro de edificios el GPS es menos preciso, así que una zona un poco más grande avisa mejor.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {RADII.map((r) => <Chip key={r} label={`${r} m`} active={radius === r} onPress={() => setRadius(r)} />)}
          </View>
        </Field>


        <Card style={{ gap: 0, paddingVertical: 6 }}>
          <Row icon="map-marker-check" label={`Avisarle a ${partnerName} cuando llegue`} value={notifyArrive} onChange={setNotifyArrive} />
          <View style={{ height: 1, backgroundColor: C.border }} />
          <Row icon="exit-run" label={`Avisarle a ${partnerName} cuando salga`} value={notifyLeave} onChange={setNotifyLeave} />
        </Card>

        {!isNew && <Button title="Borrar lugar" icon="trash-can-outline" variant="danger" onPress={remove} />}
      </ScrollView>

      <View style={{ padding: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg }}>
        <Button title={isNew ? 'Guardar lugar' : 'Guardar cambios'} onPress={save} loading={saving} />
      </View>
    </SafeAreaView>
  );
}

function Field({ label, hint, children }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.label}>{label}</Text>
      {children}
      {hint && <Text style={[s.p, { fontSize: 13, lineHeight: 18 }]}>{hint}</Text>}
    </View>
  );
}

function Row({ icon, label, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <Icon name={icon} size={20} color={C.muted} />
      <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '600', color: C.text }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.primary, false: C.border }} thumbColor="#fff" />
    </View>
  );
}
