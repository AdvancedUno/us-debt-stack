import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dollarsToMeters, interestPerSecond, nextMilestone, paceOf, waysToSee } from '../js/scale.js';
import { hashFor, isStateHash, parseHash } from '../js/share.js';
import { EVENTS } from '../js/events.js';
import { parseAmount } from '../js/amount.js';
import { niceStep, yearlyAdditions } from '../js/yearly.js';

const close = (a, b, rel = 0.01) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${a} vs ${b}`);
const DEBT = 40_727_354_329_919.53;

test('waysToSee: the same bills, measured other ways', () => {
  const w = waysToSee(DEBT);
  close(w.bills, 407.27e9);
  close(w.height, 44_482_416);
  close(w.aroundEquator, 1.11);
  close(w.tonnes, 407_274); // one gram a bill
  close(w.endToEnd, 63.5e9); // 63.5 million km
  close(w.moonTrips, 165.2);
  close(w.sunFraction, 0.4245);
  close(w.areaKm2, 4_211); // a little more than Rhode Island's 4,001 km²
  close(w.countingYears, 12_906);
  close(w.oneDollarHeight, 4_448_241_640);
});

test('paceOf: per second, day and year', () => {
  const p = paceOf(76_028.39);
  close(p.second.height, 0.083); // 8.3 cm a second
  close(p.day.dollars, 6.569e9);
  close(p.day.height, 7_175); // about 7.2 km a day
  close(p.year.height, dollarsToMeters(76_028.39 * 365.25 * 86_400));
});

test('interestPerSecond at the average rate', () => {
  // $40.77T at 3.58% a year is about $1.46T a year, or about $46,250 a second
  close(interestPerSecond(40.770711e12, 3.58), 46_252, 0.001);
  assert.equal(interestPerSecond(1e12, 0), 0);
});

test('nextMilestone: the next whole trillion', () => {
  const m = nextMilestone(40.738e12, 76_028.39);
  assert.equal(m.target, 41e12);
  close(m.seconds, (41e12 - 40.738e12) / 76_028.39);
  assert.equal(nextMilestone(1, 0).seconds, Infinity);
  assert.equal(nextMilestone(41e12, 1).target, 42e12); // exactly on a trillion: the next one
});

test('share links round-trip', () => {
  assert.deepEqual(parseHash('#year-1945'), { mode: 'nation', year: 1945 });
  assert.deepEqual(parseHash('#person-1'), { mode: 'person', denomination: 1 });
  assert.equal(parseHash('#space'), null);
  assert.equal(parseHash(''), null);
  assert.equal(hashFor({ mode: 'nation', year: null }), '');
  assert.equal(hashFor({ mode: 'nation', year: 1945 }), '#year-1945');
  assert.equal(hashFor({ mode: 'person', denomination: 100 }), '#person-100');
  assert.ok(isStateHash('#year-2008'));
  assert.ok(!isStateHash('#orbit'));
});

test('parseAmount reads amounts the way people type them', () => {
  assert.equal(parseAmount('2.5 billion'), 2.5e9);
  assert.equal(parseAmount('$750,000'), 750_000);
  assert.equal(parseAmount('40T'), 40e12);
  assert.equal(parseAmount('1.2 trillion dollars'), 1.2e12);
  assert.equal(parseAmount(' $3 mn '), 3e6);
  assert.equal(parseAmount('3e9'), 3e9);
  assert.equal(parseAmount('.5k'), 500);
  assert.equal(parseAmount('100 USD'), 100);
  for (const bad of ['', 'abc', '-5', '0', '5 gazillion', '1.2.3', '1e30', null]) {
    assert.equal(parseAmount(bad), null, String(bad));
  }
});

test('amount share links', () => {
  assert.deepEqual(parseHash('#amount-2500000000'), { mode: 'amount', amount: 2.5e9 });
  assert.equal(hashFor({ mode: 'amount', amount: 2.5e9 }), '#amount-2500000000');
  assert.equal(parseHash('#amount-0'), null);
  assert.ok(isStateHash('#amount-1000'));
});

test('yearlyAdditions takes year-over-year changes, skipping gaps', () => {
  const adds = yearlyAdditions([
    { year: 1945, total: 258.7e9 }, { year: 1946, total: 269.4e9 }, { year: 1948, total: 252.3e9 }, { year: 1949, total: 252.8e9 },
  ]);
  assert.deepEqual(adds.map((a) => a.year), [1946, 1949]); // 1947 is missing, so no 1948 change
  close(adds[0].added, 10.7e9);
});

test('niceStep picks round tick steps', () => {
  assert.equal(niceStep(10), 2);
  assert.equal(niceStep(7.4e12), 2e12);
  assert.equal(niceStep(0.06), 0.02);
  assert.equal(niceStep(1.2e12), 2.5e11);
});

test('events are in order and well-formed', () => {
  for (let i = 0; i < EVENTS.length; i++) {
    const e = EVENTS[i];
    assert.ok(e.end >= e.year && e.short && e.title.endsWith('.'), e.short);
    if (i) assert.ok(e.year > EVENTS[i - 1].year);
  }
});
