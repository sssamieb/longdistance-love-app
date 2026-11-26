import { useState } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Button, Card, Input, Logo, Icon, s } from '../ui';
import { C } from '../theme';

const ERRORS = {
  'auth/invalid-email': 'Ese correo no parece válido.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicia sesión.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'No hay ninguna cuenta con ese correo.',
  'auth/network-request-failed': 'Sin conexión a internet. Revisa tu red e intenta de nuevo.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
};

export default function AuthScreen() {
  const [mode, setMode] = useState('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    if (mode === 'register' && !name.trim()) return setError('Escribe tu nombre.');
    setLoading(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await setDoc(doc(db, 'users', cred.user.uid), {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          coupleId: null,
          createdAt: serverTimestamp(),
        });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (e) {
      setError(ERRORS[e.code] || e.message);
    } finally {
      setLoading(false);
    }
  }

  const isRegister = mode === 'register';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 24 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 10 }}>
            <Logo size={112} />
            <Text style={[s.h1, { textAlign: 'center' }]}>Long Distance Love</Text>
          </View>

          <Card style={{ gap: 12, padding: 20 }}>
            <Text style={s.h2}>{isRegister ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}</Text>
            {isRegister && <Input placeholder="Tu nombre" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" />}
            <Input placeholder="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            <View style={{ justifyContent: 'center' }}>
              <Input
                placeholder="Contraseña (mínimo 6 caracteres)"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                style={{ paddingRight: 52 }}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                style={{ position: 'absolute', right: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color={C.muted} />
              </Pressable>
            </View>
            {!!error && (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: C.dangerSoft, padding: 12, borderRadius: 12 }}>
                <Icon name="alert-circle-outline" size={18} color={C.danger} />
                <Text style={{ color: C.danger, fontWeight: '600', flex: 1 }}>{error}</Text>
              </View>
            )}
            <Button title={isRegister ? 'Crear cuenta' : 'Entrar'} onPress={submit} loading={loading} style={{ marginTop: 4 }} />
          </Card>

          <Pressable onPress={() => { setMode(isRegister ? 'login' : 'register'); setError(''); }} hitSlop={10}>
            <Text style={{ textAlign: 'center', color: C.muted, fontSize: 15 }}>
              {isRegister ? '¿Ya tienes cuenta? ' : '¿Primera vez? '}
              <Text style={{ color: C.primaryDark, fontWeight: '700' }}>{isRegister ? 'Inicia sesión' : 'Crea tu cuenta'}</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
