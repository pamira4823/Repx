import assert from 'node:assert';
import * as L from './logic.ts';
const w: L.Workout = { id: '1', name: 'a', start: Date.now(), note: '', entries: [{ ex: 'Bench Press', sets: [
  { w: '100', r: '5', rir: '', kind: 'work', done: true }, { w: '60', r: '10', rir: '', kind: 'warmup', done: true }] }] };
assert.equal(L.volume(w), 500);
assert.equal(Math.round(L.best(w, 'Bench Press')), 117);
assert.equal(L.streak([w]), 1);
assert.equal(L.muscleSets([w], L.library, 0).Chest, 1);
assert.deepEqual(L.parseBackup(JSON.stringify({ ...L.empty, history: [w] })).history[0], w);
assert.throws(() => L.parseBackup('{"v":1}'));
console.log('tests ok');
