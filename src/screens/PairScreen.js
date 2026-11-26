// Vincular las dos cuentas: una persona crea un código y la otra lo escribe.
import { useState } from 'react';
import { View, Text, Share, KeyboardAvoidingView, ScrollView, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Button, Card, Input, Icon, IconBadge, s } from '../ui';
import { C } from '../theme';
import { firstName } from '../utils';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I para no confundirse
const makeCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

export default function PairScreen({ user, profile, couple }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const waiting = couple && couple.members?.length === 1 && couple.members[0] === user.uid;

  async function createCode() {
    setError('');
    setLoading('create');
    try {
      for (let i = 0; i < 5; i++) {
        const c = makeCode();
        try {
          await setDoc(doc(db, 'couples', c), { members: [user.uid], createdBy: user.uid, createdAt: serverTimestamp() });
          await setDoc(doc(db, 'users', user.uid), { coupleId: c }, { merge: true });
          return;
        } catch (e) {
          if (e.code !== 'permission-denied') throw e; // código ya usado: probar otro
        }
      }
      throw new Error('No se pudo crear el código. Intenta otra vez.');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading('');
    }
  }

  async function join() {
    setError('');
    const c = code.trim().toUpperCase();
    if (c.length !== 6) return setError('El código tiene 6 caracteres.');
    setLoading('join');
    try {
      const ref = doc(db, 'couples', c);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('No encontramos ese código. Revisa que esté bien escrito.');
      const members = snap.data().members || [];
      if (!members.includes(user.uid)) {
        if (members.length >= 2) throw new Error('Ese código ya lo usó otra pareja. Pide uno nuevo.');
        await updateDoc(ref, { members: [...members, user.uid] });
      }
      await setDoc(doc(db, 'users', user.uid), { coupleId: c }, { merge: true });
    } catch (e) {
      setError(e.code === 'permission-denied' ? 'No se pudo unir con ese código.' : e.message);
    } finally {
      setLoading('');
    }
  }

  async function cancel() {
    setLoading('cancel');
    try {
      await deleteDoc(doc(db, 'couples', couple.id));
    } catch {}
    await setDoc(doc(db, 'users', user.uid), { coupleId: null }, { merge: true });
    setLoading('');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <IconBadge name="link-variant" size={64} />
            <Text style={[s.h1, { textAlign: 'center' }]}>Hola, {firstName(profile?.name) || 'tú'}</Text>
            <Text style={[s.p, { textAlign: 'center' }]}>Conecta tu cuenta con la de tu pareja.{'\n'}Solo se hace una vez.</Text>
          </View>

          {waiting ? (
            <Card style={{ alignItems: 'center', gap: 14, padding: 22 }}>
              <Text style={s.label}>Tu código</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {couple.id.split('').map((ch, i) => (
                  <View key={i} style={{ width: 42, height: 54, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Text selectable style={{ fontSize: 26, fontWeight: '800', color: C.primaryDark }}>{ch}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={C.primary} />
                <Text style={s.p}>Esperando a que tu pareja lo escriba…</Text>
              </View>
              <Button
                title="Compartir código"
                icon="share-variant-outline"
                style={{ alignSelf: 'stretch' }}
                onPress={() => Share.share({ message: `Mi código en Long Distance Love es ${couple.id}` })}
              />
              <Button title="Cancelar" variant="ghost" small style={{ alignSelf: 'stretch' }} loading={loading === 'cancel'} onPress={cancel} />
            </Card>
          ) : (
            <>
              <Card style={{ gap: 12, padding: 20 }}>
                <Text style={s.h2}>Tengo un código</Text>
                <Text style={[s.p, { fontSize: 14 }]}>Tu pareja lo ve en su pantalla después de tocar "Crear código".</Text>
                <Input
                  placeholder="ABC123"
                  value={code}
                  onChangeText={setCode}
                  autoCapitalize="characters"
                  maxLength={6}
                  style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center', fontWeight: '800', height: 60 }}
                />
                <Button title="Unirme" onPress={join} loading={loading === 'join'} disabled={code.trim().length !== 6} />
              </Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: C.border }} />
                <Text style={[s.p, { fontSize: 13 }]}>o</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: C.border }} />
              </View>
              <Button title="Crear un código" variant="soft" onPress={createCode} loading={loading === 'create'} />
            </>
          )}

          {!!error && (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: C.dangerSoft, padding: 12, borderRadius: 12 }}>
              <Icon name="alert-circle-outline" size={18} color={C.danger} />
              <Text style={{ color: C.danger, fontWeight: '600', flex: 1 }}>{error}</Text>
            </View>
          )}
          <Button title="Cerrar sesión" variant="ghost" small style={{ alignSelf: 'center', marginTop: 8, borderWidth: 0 }} onPress={() => signOut(auth)} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
