import test from 'node:test'; import assert from 'node:assert/strict';
import { timeToX, xToTime, upperBound, barInfo, snapTime, beatState, zoomSpan, sortCues, stackCues, formatTime } from '../src/timeline.js';
const beats = [1, 1.5, 2, 2.5, 3], near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} soll ${b}`);
test('Abspielkopf liegt bei 30 %, Umrechnung ist umkehrbar', () => { near(timeToX(7, 7, 8, 1000), 300); near(xToTime(timeToX(9.3, 7, 8, 1000), 7, 8, 1000), 9.3); });
test('upperBound: Beat zählt ab seinem Zeitpunkt', () => { assert.equal(upperBound(beats, 0), 0); assert.equal(upperBound(beats, 1.5), 2); assert.equal(upperBound(beats, 9), 5); assert.equal(upperBound([], 1), 0); });
test('Taktzähler mit Auftakt', () => { assert.deepEqual(barInfo(2, 2), { count: 1, bar: 1 }); assert.deepEqual(barInfo(1, 2), { count: 4, bar: 0 }); assert.deepEqual(barInfo(9, 2), { count: 4, bar: 2 }); });
test('Einrasten auf Beats und halbe Beats', () => { assert.equal(snapTime(1.55, beats), 1.5); assert.equal(snapTime(1.7, beats), 1.75); assert.equal(snapTime(1.95, beats), 2); assert.equal(snapTime(2, beats), 2); });
test('Einrasten außerhalb des Rasters', () => { assert.equal(snapTime(0.95, beats), 1); assert.equal(snapTime(0.3, beats), 0.3); assert.equal(snapTime(3.1, beats), 3); assert.equal(snapTime(5, beats), 5); assert.equal(snapTime(4, []), 4); });
test('Countdown läuft auf den Beat zu', () => {
  const s = beatState(1.625, beats, 120); assert.equal(s.next, 2); near(s.rest, 0.75); near(s.since, 0.125);
  const on = beatState(2, beats, 120); assert.equal(on.cur, 2); assert.equal(on.since, 0); assert.equal(on.rest, 1);
  assert.equal(beatState(0, beats, 120).cur, -1); assert.equal(beatState(0, beats, 120).rest, 1);
  const e = beatState(4, beats, 120); assert.equal(e.next, -1); assert.equal(e.rest, 0); assert.equal(beatState(1, [], 0).next, -1);
});
test('Zoom bleibt zwischen 2 und 40 s', () => { assert.equal(zoomSpan(3, -9999), 2); assert.equal(zoomSpan(30, 9999), 40); assert.ok(zoomSpan(8, 100) > 8); });
test('Cues sortieren ohne das Original zu ändern', () => { const c = [{ t: 2 }, { t: 1 }]; assert.deepEqual(sortCues(c).map((q) => q.t), [1, 2]); assert.equal(c[0].t, 2); });
test('Gleichzeitige Cues werden gestapelt', () => assert.deepEqual(stackCues([{ t: 1 }, { t: 1 }, { t: 1.01 }, { t: 2 }]), [{ slot: 0, n: 3 }, { slot: 1, n: 3 }, { slot: 2, n: 3 }, { slot: 0, n: 1 }]));
test('Zeitformat', () => { assert.equal(formatTime(65.129), '1:05,13'); assert.equal(formatTime(59.999), '1:00,00'); assert.equal(formatTime(-1), '0:00,00'); });
