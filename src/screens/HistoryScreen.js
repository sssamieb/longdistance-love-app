import { View, Text, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, IconBadge, s } from '../ui';
import { C, DEFAULT_PLACE_ICON } from '../theme';
import { firstName, formatWhen, toDate } from '../utils';

function describe(ev, mine) {
  const who = mine ? 'Llegaste' : firstName(ev.name);
  if (ev.type === 'enter') return { icon: ev.icon || DEFAULT_PLACE_ICON, tone: 'success', text: mine ? `Llegaste a ${ev.placeName}` : `${who} llegó a ${ev.placeName}` };
  if (ev.type === 'exit') return { icon: 'exit-run', tone: 'warning', text: mine ? `Saliste de ${ev.placeName}` : `${who} salió de ${ev.placeName}` };
  return { icon: 'send-outline', tone: mine ? 'primary' : 'partner', text: mine ? 'Avisaste que llegaste bien' : `${who} avisó que llegó bien` };
}

// Agrupa por día: "Hoy", "Ayer", "12 nov".
function dayKey(ev) {
  const d = toDate(ev.at) || toDate(ev.clientTime);
  return d ? formatWhen(d.getTime()).replace(/ \d\d:\d\d$/, '') : '';
}

export default function HistoryScreen({ events, user }) {
  const rows = [];
  let last = null;
  for (const ev of events) {
    const k = dayKey(ev);
    if (k !== last) rows.push({ id: `h-${k}-${ev.id}`, header: k });
    last = k;
    rows.push(ev);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <FlatList
        data={rows}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: 40 }}
        ListHeaderComponent={
          <View style={{ gap: 6, marginBottom: 6 }}>
            <Text style={s.h1}>Historial</Text>
            <Text style={s.p}>Las llegadas y salidas de los dos.</Text>
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}>
            <IconBadge name="history" size={60} />
            <Text style={s.h2}>Todavía no hay movimientos</Text>
            <Text style={[s.p, { textAlign: 'center' }]}>Cuando alguien llegue a uno de sus lugares aparecerá aquí.</Text>
          </Card>
        }
        renderItem={({ item }) => {
          if (item.header) return <Text style={[s.label, { marginTop: 10 }]}>{item.header}</Text>;
          const mine = item.uid === user.uid;
          const d = describe(item, mine);
          const time = formatWhen(item.at || item.clientTime).slice(-5);
          return (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
              <IconBadge name={d.icon} tone={d.tone} size={42} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: C.text }}>{d.text}</Text>
              <Text style={{ fontSize: 13, color: C.muted, fontVariant: ['tabular-nums'] }}>{time}</Text>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: mine ? C.primary : C.partner }} />
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}
