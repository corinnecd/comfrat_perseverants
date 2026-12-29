import assert from 'node:assert/strict';
import {COMFRAT_DATES, isComfratDay, nextComfrat, sunday} from '../app/dates';
import {getCheckinWindow, lastCompletedSunday, meetingDayAt} from '../app/meeting-calendar';
import {sundaysInMonth} from '../app/monthly-presence';
import {inviteSunday, nextSunday} from '../app/suivi';
const at = (v: string) => new Date(v), list = COMFRAT_DATES['2027'];
assert.equal(list.length, 20);
assert(list.every((d) => new Date(d + 'T12:00:00Z').getUTCDay() === 0) && list.join() === [...list].sort().join());
assert.equal(nextComfrat('2026-12-29'), '2027-01-17'); assert.equal(sunday(0, '2026-12-29'), '2026-12-20'); assert.equal(sunday(-1, '2027-01-17'), '2026-12-20'); assert.equal(sunday(1, '2027-01-17'), '2027-01-31');
// 3 janvier (Les Intimes) : pas de QR, pas de question, pas de présence attendue.
assert.equal(getCheckinWindow(at('2027-01-02T18:00:00Z')).active, false); assert.equal(getCheckinWindow(at('2027-01-03T12:00:00Z')).active, false);
assert.equal(getCheckinWindow(at('2027-01-03T12:00:00Z')).nextStartAt, '2027-01-16T17:00:00.000Z'); assert.equal(meetingDayAt(at('2027-01-03T12:00:00Z')), '2026-12-20');
for (const d of ['2027-01-01', '2027-01-02', '2027-01-03']) assert.deepEqual(inviteSunday(d), {day: '2026-12-20', open: false});
assert.equal(nextSunday('2026-12-29'), '2027-01-17');
// 17 janvier : tout s'ouvre comme avant.
for (const d of ['2027-01-15', '2027-01-16', '2027-01-17']) assert.deepEqual(inviteSunday(d), {day: '2027-01-17', open: true});
assert.equal(inviteSunday('2027-01-18').open, false); assert.equal(inviteSunday('2027-01-18').day, '2027-01-17');
const w = getCheckinWindow(at('2027-01-16T17:00:00Z')); assert(w.active && w.meetingDay === '2027-01-17' && w.nextStartAt === '2027-01-30T17:00:00.000Z' && w.expiresAt === '2027-01-18T21:00:00.000Z');
assert.equal(lastCompletedSunday(at('2027-01-18T20:00:00Z')), '2026-12-20'); assert.equal(lastCompletedSunday(at('2027-01-18T21:00:00Z')), '2027-01-17');
assert.deepEqual(sundaysInMonth('2027-01'), ['2027-01-17', '2027-01-31']); assert.deepEqual(sundaysInMonth('2027-02'), ['2027-02-21']);
assert(isComfratDay('2026-12-20') && !isComfratDay('2026-12-27') && isComfratDay('2028-01-02'));
console.log('PASS: calendrier des Com’Frat 2027.');
