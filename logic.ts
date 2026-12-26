export type Kind = 'warmup' | 'work' | 'drop';
export type SetRow = { w: string; r: string; rir: string; kind: Kind; done: boolean };
export type Entry = { ex: string; sets: SetRow[] };
export type Workout = { id: string; name: string; start: number; end?: number; note: string; entries: Entry[] };
export type Routine = { id: string; name: string; ex: string[] };
export type Exercise = { name: string; muscle: string; gear: string };
export type Data = { v: 1; unit: 'kg' | 'lb'; history: Workout[]; routines: Routine[]; custom: Exercise[]; body: { t: number; w: number }[]; active: Workout | null };

export const empty: Data = { v: 1, unit: 'kg', history: [], routines: [], custom: [], body: [], active: null };

const lib: Record<string, string> = {
  Chest: 'Bench Press:Barbell,Incline Dumbbell Press:Dumbbell,Cable Fly:Cable,Push-Up:Bodyweight',
  Back: 'Deadlift:Barbell,Pull-Up:Bodyweight,Barbell Row:Barbell,Lat Pulldown:Cable,Seated Cable Row:Cable',
  Shoulders: 'Overhead Press:Barbell,Lateral Raise:Dumbbell,Face Pull:Cable',
  Arms: 'Barbell Curl:Barbell,Hammer Curl:Dumbbell,Triceps Pushdown:Cable,Skull Crusher:Barbell',
  Forearms: 'Wrist Curl:Dumbbell,Farmer Carry:Dumbbell',
  Legs: 'Back Squat:Barbell,Romanian Deadlift:Barbell,Leg Press:Machine,Leg Curl:Machine,Leg Extension:Machine,Calf Raise:Machine,Hip Thrust:Barbell',
  Core: 'Plank:Bodyweight,Hanging Leg Raise:Bodyweight,Cable Crunch:Cable',
};
export const library: Exercise[] = Object.entries(lib).flatMap(([muscle, s]) =>
  s.split(',').map(x => { const [name, gear] = x.split(':'); return { name, muscle, gear }; }));

const num = (s: string) => Number(s.replace(',', '.')) || 0;
const counted = (e: Entry) => e.sets.filter(s => s.done && s.kind !== 'warmup');
export const e1rm = (w: number, r: number) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30));
export const volume = (w: Workout) => w.entries.reduce((a, e) => a + counted(e).reduce((b, s) => b + num(s.w) * num(s.r), 0), 0);
export const best = (w: Workout, ex: string) => Math.max(0, ...w.entries.filter(e => e.ex === ex).flatMap(counted).map(s => e1rm(num(s.w), num(s.r))));
export const previous = (h: Workout[], ex: string) => {
  for (let i = h.length - 1; i >= 0; i--) {
    const s = h[i].entries.filter(e => e.ex === ex).flatMap(counted);
    if (s.length) return s.map(x => `${x.w || 0}×${x.r}`).join('  ');
  }
  return 'No history yet';
};
export const muscleSets = (h: Workout[], all: Exercise[], since: number) => {
  const out: Record<string, number> = Object.fromEntries(Object.keys(lib).map(m => [m, 0]));
  h.filter(w => w.start >= since).forEach(w => w.entries.forEach(e => {
    const m = all.find(x => x.name === e.ex)?.muscle;
    if (m) out[m] = (out[m] || 0) + counted(e).length;
  }));
  return out;
};
const week = (t: number) => { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toDateString(); };
export const streak = (h: Workout[], now = Date.now()) => {
  const weeks = new Set(h.map(w => week(w.start)));
  const d = new Date(now);
  if (!weeks.has(week(+d))) d.setDate(d.getDate() - 7);
  let n = 0;
  while (weeks.has(week(+d))) { n++; d.setDate(d.getDate() - 7); }
  return n;
};
export const parseBackup = (text: string): Data => {
  const d = JSON.parse(text);
  const arr = Array.isArray;
  const ok = d?.v === 1 && ['kg', 'lb'].includes(d.unit) && arr(d.body) && arr(d.custom) &&
    arr(d.routines) && d.routines.every((r: any) => arr(r?.ex)) && arr(d.history) &&
    [...d.history, ...(d.active ? [d.active] : [])].every((w: any) => arr(w?.entries) && w.entries.every((e: any) => arr(e?.sets) && e.sets.every((s: any) => typeof s?.w === 'string' && typeof s?.r === 'string')));
  if (!ok) throw new Error('Not a valid REPX backup');
  return d;
};
