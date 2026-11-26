// Componentes visuales reutilizables.
import { Pressable, Text, TextInput, View, StyleSheet, ActivityIndicator, Image } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { C, R, shadow } from './theme';

export function Icon({ name, size = 22, color = C.text, style }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} style={style} />;
}

const VARIANTS = {
  primary: { bg: C.primary, fg: '#fff', border: C.primary },
  soft: { bg: C.primarySoft, fg: C.primaryDark, border: C.primarySoft },
  partner: { bg: C.partnerSoft, fg: C.partnerInk, border: C.partnerSoft },
  ghost: { bg: 'transparent', fg: C.text, border: C.border },
  danger: { bg: 'transparent', fg: C.danger, border: C.dangerSoft },
};

export function Button({ title, icon, onPress, variant = 'primary', loading, disabled, style, small }) {
  const v = VARIANTS[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: v.bg, borderColor: v.border },
        pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 },
        disabled && { opacity: 0.45 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon && <Icon name={icon} size={small ? 18 : 20} color={v.fg} />}
          <Text style={[s.btnText, small && { fontSize: 14 }, { color: v.fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card({ children, style }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Input(props) {
  return <TextInput placeholderTextColor={C.faint} {...props} style={[s.input, props.style]} />;
}

export function Chip({ label, active, onPress, tone = 'primary' }) {
  const on = tone === 'partner' ? { bg: C.partner, fg: C.partnerInk } : { bg: C.primary, fg: '#fff' };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[s.chip, active && { backgroundColor: on.bg, borderColor: on.bg }]}
    >
      <Text style={[s.chipText, active && { color: on.fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Círculo con ícono, para listas y tarjetas. */
export function IconBadge({ name, tone = 'primary', size = 48 }) {
  const t = {
    primary: [C.primarySoft, C.primaryDark],
    partner: [C.partnerSoft, C.partnerInk],
    success: [C.successSoft, C.success],
    warning: [C.warningSoft, C.warning],
    danger: [C.dangerSoft, C.danger],
  }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: t[0], alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.5} color={t[1]} />
    </View>
  );
}

/** Logo: el mismo dibujo del ícono (dos ubicaciones unidas por un camino y un corazón). */
export function Logo({ size = 120 }) {
  return <Image source={require('../assets/splash-icon.png')} style={{ width: size, height: size }} resizeMode="contain" />;
}

/** Corazón partido: mitad lavanda (tú) y mitad amarilla (tu pareja), como en el logo. */
export function SplitHeart({ size = 22 }) {
  const half = size / 2;
  return (
    <View style={{ width: size, height: size, flexDirection: 'row' }}>
      <View style={{ width: half, height: size, overflow: 'hidden' }}>
        <Icon name="heart" size={size} color={C.primary} />
      </View>
      <View style={{ width: half, height: size, overflow: 'hidden' }}>
        <Icon name="heart" size={size} color={C.partner} style={{ marginLeft: -half }} />
      </View>
    </View>
  );
}

/** Inicial de una persona en un círculo de su color. */
export function Avatar({ name, who = 'partner', size = 46, dot }) {
  const bg = who === 'me' ? C.primary : C.partner;
  const fg = who === 'me' ? '#fff' : C.partnerInk;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontWeight: '800', fontSize: size * 0.4 }}>{(name || '?').charAt(0).toUpperCase()}</Text>
      {dot && (
        <View style={{ position: 'absolute', right: -1, bottom: -1, width: 14, height: 14, borderRadius: 7, backgroundColor: dot, borderWidth: 2.5, borderColor: '#fff' }} />
      )}
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { height: 54, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, borderWidth: 1.5 },
  btnSmall: { height: 42, borderRadius: R.sm, paddingHorizontal: 14 },
  btnText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.1 },
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: 18, ...shadow },
  input: {
    height: 54, borderRadius: R.md, borderWidth: 1.5, borderColor: C.border, backgroundColor: '#fff',
    paddingHorizontal: 16, fontSize: 16, color: C.text,
  },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderWidth: 1.5, borderColor: C.border, backgroundColor: '#fff' },
  chipText: { fontSize: 14, fontWeight: '600', color: C.text },
  h1: { fontSize: 30, fontWeight: '800', color: C.text, letterSpacing: -0.5 },
  h2: { fontSize: 19, fontWeight: '800', color: C.text, letterSpacing: -0.2 },
  p: { fontSize: 15, color: C.muted, lineHeight: 21 },
  label: { fontSize: 12, fontWeight: '700', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
});
