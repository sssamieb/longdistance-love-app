import { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, Switch, Alert, Linking, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOut } from 'firebase/auth';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Avatar, Button, Card, Icon, s } from '../ui';
import { C } from '../theme';
import { firstName } from '../utils';
import { sendPush } from '../push';
import { getPermissionStatus, requestLocationPermissions, startTracking, stopTracking, clearSession } from '../locationTask';

export default function SettingsScreen({ user, profile, partner, couple, tracking, refreshTracking }) {
  const [perms, setPerms] = useState({ foreground: false, background: false });
  const [busy, setBusy] = useState('');
  const sharing = profile?.sharing !== false;
  const partnerName = firstName(partner?.name);

  const refresh = useCallback(async () => {
    setPerms(await getPermissionStatus());
    refreshTracking();
  }, [refreshTracking]);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  function askPermissions() {
    Alert.alert(
      'Permiso de ubicación',
      'Android te pedirá dos cosas:\n\n1. Permitir la ubicación "Mientras usas la app".\n2. Después se abrirán los Ajustes: elige "Permitir todo el tiempo" y activa "Usar ubicación precisa".\n\nAsí la app puede avisar aunque esté cerrada.',
      [
        { text: 'Ahora no', style: 'cancel' },
        {
          text: 'Continuar',
          onPress: async () => {
            const p = await requestLocationPermissions();
            setPerms(p);
            if (p.foreground && p.background && sharing) await startTracking();
            refreshTracking();
          },
        },
      ]
    );
  }

  async function toggleSharing(value) {
    setBusy('sharing');
    try {
      await setDoc(doc(db, 'users', user.uid), { sharing: value }, { merge: true });
      if (value) {
        const ok = await startTracking();
        if (!ok) askPermissions();
      } else {
        await stopTracking();
        await setDoc(doc(db, 'couples', couple.id, 'locations', user.uid), { sharing: false }, { merge: true });
      }
    } finally {
      refreshTracking();
      setBusy('');
    }
  }

  async function testPush() {
    setBusy('test');
    const res = await sendPush(partner?.pushToken, `👋 Prueba de ${firstName(profile?.name)}`, '¡Las notificaciones funcionan! 💜');
    setBusy('');
    Alert.alert(
      res.ok ? 'Notificación enviada' : 'No se pudo enviar',
      res.ok ? `Revisa el celular de ${partnerName}.` : `${partnerName} debe abrir la app y aceptar las notificaciones.${res.reason ? `\n\nDetalle: ${res.reason}` : ''}`
    );
  }

  function unlink() {
    Alert.alert('¿Desvincular a tu pareja?', 'Dejarán de ver sus ubicaciones y tendrán que vincularse otra vez con un código nuevo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desvincular',
        style: 'destructive',
        onPress: async () => {
          await stopTracking();
          await clearSession();
          await updateDoc(doc(db, 'couples', couple.id), { members: couple.members.filter((m) => m !== user.uid) }).catch(() => {});
          await setDoc(doc(db, 'users', user.uid), { coupleId: null }, { merge: true });
        },
      },
    ]);
  }

  async function logout() {
    await stopTracking();
    await clearSession();
    await setDoc(doc(db, 'users', user.uid), { pushToken: null }, { merge: true }).catch(() => {});
    await signOut(auth);
  }

  const permOk = perms.foreground && perms.background;
  const statusText = tracking
    ? `${partnerName} ve tu ubicación y recibe tus avisos.`
    : sharing
      ? 'Falta dar permisos para empezar.'
      : `En pausa. ${partnerName} verá que la pausaste.`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
        <Text style={[s.h1, { marginBottom: 6 }]}>Ajustes</Text>

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flexDirection: 'row' }}>
            <Avatar name={profile?.name} who="me" size={44} />
            <View style={{ marginLeft: -12, borderRadius: 25, borderWidth: 3, borderColor: '#fff' }}>
              <Avatar name={partner?.name} who="partner" size={44} />
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }} numberOfLines={1}>
              {firstName(profile?.name)} y {partner?.name ? partnerName : '…'}
            </Text>
            <Text style={{ fontSize: 13, color: C.muted, marginTop: 2 }} numberOfLines={1}>{user.email}</Text>
          </View>
        </Card>

        <Text style={[s.label, { marginTop: 8 }]}>Ubicación</Text>
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }}>Compartir mi ubicación</Text>
              <Text style={{ fontSize: 13.5, color: C.muted, marginTop: 2 }}>{statusText}</Text>
            </View>
            <Switch value={sharing} onValueChange={toggleSharing} disabled={busy === 'sharing'} trackColor={{ true: C.primary, false: C.border }} thumbColor="#fff" />
          </View>
          <View style={{ height: 1, backgroundColor: C.border }} />
          <Check ok={perms.foreground} text="Permiso de ubicación" />
          <Check ok={perms.background} text='Ubicación "todo el tiempo"' />
          <Check ok={!!profile?.pushToken} text="Notificaciones" />
          {!permOk && <Button title="Dar permisos" icon="map-marker-radius-outline" onPress={askPermissions} />}
        </Card>

        <Card style={{ gap: 10, backgroundColor: C.partnerSoft, shadowOpacity: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="battery-heart-variant" size={20} color={C.partnerInk} />
            <Text style={{ fontSize: 15.5, fontWeight: '800', color: C.partnerInk }}>Para que los avisos no fallen</Text>
          </View>
          <Text style={{ fontSize: 13.5, color: C.partnerInk, lineHeight: 19 }}>
            Algunos celulares (Xiaomi, Samsung, Huawei, Oppo) cierran apps para ahorrar batería. En los ajustes de la app, entra a Batería y elige "Sin restricciones". Si aparece "Inicio automático", actívalo.
          </Text>
          <Button title="Abrir ajustes de la app" variant="ghost" small style={{ backgroundColor: '#fff', borderColor: '#fff' }} onPress={() => Linking.openSettings()} />
        </Card>

        <Text style={[s.label, { marginTop: 8 }]}>Notificaciones</Text>
        <Button title={`Enviar una prueba a ${partnerName}`} icon="bell-ring-outline" variant="soft" onPress={testPush} loading={busy === 'test'} />

        <Text style={[s.label, { marginTop: 8 }]}>Cuenta</Text>
        <Button title="Desvincular pareja" icon="link-variant-off" variant="danger" onPress={unlink} />
        <Button title="Cerrar sesión" icon="logout" variant="ghost" onPress={logout} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Check({ ok, text }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon name={ok ? 'check-circle' : 'circle-outline'} size={20} color={ok ? C.success : C.faint} />
      <Text style={{ fontSize: 14.5, color: ok ? C.text : C.muted, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}
