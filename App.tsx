import { useEffect, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Storage from 'expo-sqlite/kv-store';
import * as L from './logic';

const C = { bg: '#07090D', card: '#121722', line: '#232B3A', text: '#EEF2F8', dim: '#8B96A8', hot: '#4DA3FF' };
const KEY = 'repx';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const load = (): L.Data => {
  const raw = Storage.getItemSync(KEY);
  if (!raw) return L.empty;
  try { return L.parseBackup(raw); } catch { Storage.setItemSync(KEY + '-damaged', raw); return L.empty; }
};

const T = (p: { children: React.ReactNode; dim?: boolean; big?: boolean }) =>
  <Text style={[s.t, p.dim && { color: C.dim }, p.big && s.big]}>{p.children}</Text>;
const Btn = (p: { label: string; onPress: () => void; main?: boolean }) =>
  <Pressable accessibilityRole="button" onPress={p.onPress} style={({ pressed }) => [s.btn, p.main && { backgroundColor: C.hot }, pressed && { opacity: 0.6 }]}>
    <Text style={[s.t, p.main && { color: C.bg, fontWeight: '700' }]}>{p.label}</Text>
  </Pressable>;
const Card = (p: { children: React.ReactNode }) => <View style={s.card}>{p.children}</View>;
const Input = (p: React.ComponentProps<typeof TextInput>) => <TextInput placeholderTextColor={C.dim} {...p} style={[s.input, p.style]} />;
const Bar = (p: { label: string; value: number; max: number }) =>
  <View style={s.row}>
    <Text style={[s.t, { width: 96 }]}>{p.label}</Text>
    <View style={s.track}><View style={{ height: 10, borderRadius: 5, backgroundColor: C.hot, width: `${p.max ? (p.value / p.max) * 100 : 0}%` }} /></View>
    <Text style={[s.t, { width: 56, textAlign: 'right' }]}>{Math.round(p.value)}</Text>
  </View>;
const confirm = (title: string, go: () => void) => Alert.alert(title, undefined, [{ text: 'Cancel' }, { text: 'Yes', style: 'destructive', onPress: go }]);

const TABS = ['Home', 'Workouts', 'Exercises', 'Analytics', 'Profile'] as const;

function Main() {
  const [d, setD] = useState(load);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Home');
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [pick, setPick] = useState('');
  const [rest, setRest] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => { Storage.setItemSync(KEY, JSON.stringify(d)); }, [d]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { if (rest && now >= rest) { Vibration.vibrate(600); setRest(0); } }, [now, rest]);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { if (tab === 'Home') return false; setTab('Home'); return true; });
    return () => h.remove();
  }, [tab]);

  const all = [...L.library, ...d.custom];
  const a = d.active;
  const set = (p: Partial<L.Data>) => setD(x => ({ ...x, ...p }));
  const edit = (f: (w: L.Workout) => void) => setD(x => { if (!x.active) return x; const w: L.Workout = JSON.parse(JSON.stringify(x.active)); f(w); return { ...x, active: w }; });
  const blank = (): L.SetRow => ({ w: '', r: '', rir: '', kind: 'work', done: false });
  const start = (name: string, ex: string[]) => {
    setTab('Workouts');
    if (!a) set({ active: { id: uid(), name, start: Date.now(), note: '', entries: ex.map(e => ({ ex: e, sets: [blank()] })) } });
  };
  const finish = () => {
    if (!a) return;
    const entries = a.entries.map(e => ({ ...e, sets: e.sets.filter(x => x.done) })).filter(e => e.sets.length);
    if (!entries.length) return Alert.alert('Tick at least one set before finishing.');
    const w = { ...a, entries, end: Date.now() };
    const prs = entries.map(e => e.ex).filter(ex => { const old = Math.max(0, ...d.history.map(h => L.best(h, ex))); return old > 0 && L.best(w, ex) > old; });
    set({ history: [...d.history, w], active: null });
    setRest(0); setTab('Home');
    if (prs.length) Alert.alert('New personal record', [...new Set(prs)].join('\n'));
  };

  const weekAgo = now - 7 * 864e5;
  const recent = d.history.filter(w => w.start >= weekAgo);
  const muscles = L.muscleSets(d.history, all, weekAgo);
  const done = [...new Set(d.history.flatMap(w => w.entries.map(e => e.ex)))];
  const chosen = done.includes(pick) ? pick : done[0];
  const series = d.history.map(w => ({ t: w.start, v: L.best(w, chosen) })).filter(x => x.v).slice(-8);
  const day = (t: number) => new Date(t).toLocaleDateString();
  const clock = (ms: number) => { const n = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <Text style={s.h}>{tab === 'Home' ? 'REPX' : tab}</Text>

        {tab === 'Home' && <>
          <Btn main label={a ? `Resume ${a.name}` : 'Start empty workout'} onPress={() => start('Workout', [])} />
          <Card><T big>{L.streak(d.history, now)} week streak</T><T dim>{recent.length} workouts and {Math.round(recent.reduce((n, w) => n + L.volume(w), 0))} {d.unit} lifted in the last 7 days</T></Card>
          <Card>{Object.entries(muscles).map(([m, v]) => <Bar key={m} label={m} value={v} max={Math.max(...Object.values(muscles))} />)}<T dim>Working sets per muscle, last 7 days</T></Card>
          {!d.history.length && <T dim>Finished workouts appear here.</T>}
          {[...d.history].reverse().slice(0, 20).map(w => <Card key={w.id}>
            <T>{w.name}, {day(w.start)}</T>
            <T dim>{clock(w.end! - w.start)} · {Math.round(L.volume(w))} {d.unit}</T>
            {w.entries.map((e, i) => <T key={i} dim>{e.ex}: {e.sets.map(x => `${x.w || 0}×${x.r}`).join(', ')}</T>)}
            {!!w.note && <T dim>{w.note}</T>}
            <Btn label="Delete" onPress={() => confirm('Delete this workout?', () => set({ history: d.history.filter(h => h.id !== w.id) }))} />
          </Card>)}
        </>}

        {tab === 'Workouts' && (a ? <>
          <Input value={a.name} onChangeText={v => edit(w => { w.name = v; })} />
          <T big>{clock(now - a.start)}{rest ? `   Rest ${clock(rest - now)}` : ''}</T>
          {a.entries.map((e, i) => <Card key={i}>
            <T>{e.ex}</T>
            <T dim>Last time: {L.previous(d.history, e.ex)}</T>
            {e.sets.map((x, j) => <View key={j} style={s.row}>
              <Btn label={x.kind === 'work' ? String(j + 1) : x.kind === 'warmup' ? 'W' : 'D'} onPress={() => edit(w => { w.entries[i].sets[j].kind = x.kind === 'work' ? 'warmup' : x.kind === 'warmup' ? 'drop' : 'work'; })} />
              {(['w', 'r', 'rir'] as const).map(k => <Input key={k} style={{ flex: 1 }} keyboardType="decimal-pad" placeholder={k === 'w' ? d.unit : k === 'r' ? 'reps' : 'RIR'} value={x[k]} onChangeText={v => edit(w => { w.entries[i].sets[j][k] = v; })} />)}
              <Btn main={x.done} label="✓" onPress={() => {
                if (!x.done && !(Number(x.r) > 0)) return Alert.alert('Enter reps first.');
                Vibration.vibrate(30); setRest(x.done ? 0 : Date.now() + 90000); edit(w => { w.entries[i].sets[j].done = !x.done; });
              }} />
            </View>)}
            <View style={s.row}>
              <Btn label="Add set" onPress={() => edit(w => { w.entries[i].sets.push({ ...e.sets[e.sets.length - 1] ?? blank(), done: false }); })} />
              <Btn label="Remove set" onPress={() => edit(w => { w.entries[i].sets.pop(); })} />
              {i > 0 && <Btn label="Move up" onPress={() => edit(w => { w.entries.splice(i - 1, 0, ...w.entries.splice(i, 1)); })} />}
              <Btn label="Remove" onPress={() => confirm(`Remove ${e.ex}?`, () => edit(w => { w.entries.splice(i, 1); }))} />
            </View>
          </Card>)}
          <Btn label="Add exercise" onPress={() => setTab('Exercises')} />
          <Input placeholder="Workout notes" value={a.note} onChangeText={v => edit(w => { w.note = v; })} multiline />
          <Btn main label="Finish workout" onPress={finish} />
          <Btn label="Save as routine" onPress={() => { set({ routines: [...d.routines, { id: uid(), name: a.name, ex: a.entries.map(e => e.ex) }] }); Alert.alert('Routine saved'); }} />
          <Btn label="Discard workout" onPress={() => confirm('Discard this workout?', () => { set({ active: null }); setRest(0); })} />
        </> : <>
          <Btn main label="Start empty workout" onPress={() => start('Workout', [])} />
          {!d.routines.length && <T dim>To create a routine, start a workout, add exercises and save it as a routine.</T>}
          {d.routines.map(r => <Card key={r.id}>
            <T>{r.name}</T><T dim>{r.ex.join(', ')}</T>
            <View style={s.row}>
              <Btn main label="Start" onPress={() => start(r.name, r.ex)} />
              <Btn label="Duplicate" onPress={() => set({ routines: [...d.routines, { ...r, id: uid(), name: r.name + ' copy' }] })} />
              <Btn label="Delete" onPress={() => confirm(`Delete ${r.name}?`, () => set({ routines: d.routines.filter(x => x.id !== r.id) }))} />
            </View>
          </Card>)}
        </>)}

        {tab === 'Exercises' && <>
          <Input placeholder="Search by name, muscle or equipment" value={q} onChangeText={setQ} />
          {all.filter(e => `${e.name} ${e.muscle} ${e.gear}`.toLowerCase().includes(q.toLowerCase())).map(e => <Card key={e.name}>
            <T>{e.name}</T><T dim>{e.muscle}, {e.gear}</T>
            {a && <Btn label="Add to workout" onPress={() => { edit(w => { w.entries.push({ ex: e.name, sets: [blank()] }); }); setTab('Workouts'); setQ(''); }} />}
          </Card>)}
          {!!q.trim() && !all.some(e => e.name.toLowerCase() === q.trim().toLowerCase()) && <>
            <T dim>Create "{q.trim()}" for which muscle?</T>
            <View style={s.row}>{Object.keys(muscles).map(m => <Btn key={m} label={m} onPress={() => set({ custom: [...d.custom, { name: q.trim(), muscle: m, gear: 'Custom' }] })} />)}</View>
          </>}
        </>}

        {tab === 'Analytics' && (chosen ? <>
          <View style={s.row}>{done.map(x => <Btn key={x} main={x === chosen} label={x} onPress={() => setPick(x)} />)}</View>
          <Card><T>Estimated 1RM ({d.unit})</T>{series.map(p => <Bar key={p.t} label={day(p.t)} value={p.v} max={Math.max(...series.map(x => x.v))} />)}
            <T dim>Best: {Math.round(Math.max(0, ...series.map(x => x.v)))}. Estimated with the Epley formula; less reliable above 10 reps.</T></Card>
          <Card><T>Volume per workout ({d.unit})</T>{d.history.slice(-8).map(w => <Bar key={w.id} label={day(w.start)} value={L.volume(w)} max={Math.max(...d.history.slice(-8).map(L.volume))} />)}</Card>
        </> : <T dim>Finish a workout to see your progress.</T>)}

        {tab === 'Profile' && <>
          <Btn label={`Units: ${d.unit} (tap to switch label)`} onPress={() => d.history.length || d.body.length || a ? Alert.alert('Units are locked once you have logged data, so numbers are never mislabelled.') : set({ unit: d.unit === 'kg' ? 'lb' : 'kg' })} />
          <Card>
            <T>Bodyweight ({d.unit})</T>
            {d.body.slice(-5).map(b => <T key={b.t} dim>{day(b.t)}: {b.w}</T>)}
            <Input placeholder="Today's weight" keyboardType="decimal-pad" value={pick} onChangeText={setPick} />
            <Btn label="Save weight" onPress={() => { const w = Number(pick.replace(',', '.')); if (w > 0) { set({ body: [...d.body, { t: Date.now(), w }] }); setPick(''); } }} />
          </Card>
          <Card>
            <T>Backup</T>
            <Btn label="Export JSON" onPress={() => Share.share({ message: JSON.stringify(d) })} />
            <Input placeholder="Paste a backup here" value={text} onChangeText={setText} multiline style={{ maxHeight: 120 }} />
            <Btn label="Import JSON" onPress={() => {
              try { const next = L.parseBackup(text); confirm('Replace all current data?', () => { setD(next); setText(''); }); }
              catch { Alert.alert('That is not a valid REPX backup.'); }
            }} />
          </Card>
        </>}
      </ScrollView>
      <View style={s.tabs}>{TABS.map(t => <Pressable key={t} accessibilityRole="tab" style={s.tab} onPress={() => { setTab(t); setPick(''); }}>
        <Text style={{ color: t === tab ? C.hot : C.dim, fontSize: 12, fontWeight: '600' }}>{t}</Text>
      </Pressable>)}</View>
    </SafeAreaView>
  );
}

export default function App() { return <SafeAreaProvider><Main /></SafeAreaProvider>; }

const s = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  h: { color: C.text, fontSize: 34, fontWeight: '900' },
  t: { color: C.text, fontSize: 15 },
  big: { fontSize: 24, fontWeight: '800' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  btn: { backgroundColor: C.line, borderRadius: 10, minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: C.bg, color: C.text, borderColor: C.line, borderWidth: 1, borderRadius: 10, minHeight: 44, paddingHorizontal: 10 },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: C.line },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 16 },
});
