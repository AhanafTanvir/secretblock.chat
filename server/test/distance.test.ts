import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDistance, haversineMeters, parseCoordinates } from '../src/location/distance';

test('haversine matches known distances', () => {
  const equatorDegree = haversineMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
  assert.ok(Math.abs(equatorDegree - 111_195) < 1);
  // Dhaka to Chattogram, about 214 km
  const km = haversineMeters({ lat: 23.8103, lng: 90.4125 }, { lat: 22.3569, lng: 91.7832 }) / 1000;
  assert.ok(km > 212 && km < 216, String(km));
  assert.equal(haversineMeters({ lat: 23.8, lng: 90.4 }, { lat: 23.8, lng: 90.4 }), 0);
});

test('distance is formatted approximately', () => {
  const cases: [number, string][] = [
    [0, 'Less than 100m away'],
    [99.9, 'Less than 100m away'],
    [100, '~100m away'],
    [340, '~350m away'],
    [974, '~950m away'],
    [980, '~1.0 km away'],
    [1000, '~1.0 km away'],
    [1234, '~1.2 km away'],
    [214_000, '~214.0 km away'],
  ];
  for (const [meters, text] of cases) assert.equal(formatDistance(meters), text);
});

test('coordinates are validated and coarsened', () => {
  for (const bad of [
    null, undefined, 'x', {}, { lat: 1 }, { lat: '1', lng: 2 }, { lat: NaN, lng: 2 },
    { lat: 91, lng: 0 }, { lat: 0, lng: -181 }, { lat: Infinity, lng: 0 },
  ]) {
    assert.equal(parseCoordinates(bad), null);
  }
  const exact = { lat: 23.81534, lng: 90.42517 };
  const stored = parseCoordinates(exact)!;
  assert.notDeepEqual(stored, exact);
  assert.ok(haversineMeters(exact, stored) < 40);
  // Everyone in the same grid cell is indistinguishable
  assert.deepEqual(parseCoordinates({ lat: 23.81541, lng: 90.42509 }), stored);
});
