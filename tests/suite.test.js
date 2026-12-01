/**
 * DISASTERX AI — Standalone Unit & Integration Test Suite (Node Built-in Test Runner)
 * Run with: node --test tests/suite.test.js   OR   npx tsx --test tests/suite.test.js
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STORAGE_KEY,
  DEFAULT_NAVIC_TELEMETRY,
  SecurityGuard,
  NavICTelemetry,
  GeoProjection,
  AgentPipeline,
  ExportManager,
  createSampleFloodScenario,
  createEmptyState,
} from '../src/core.js';

test('01. NavIC pinhole projection maps principal point at nadir directly to NavIC UAV fix', () => {
  const nadir = { ...DEFAULT_NAVIC_TELEMETRY, yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  const projected = GeoProjection.pixelToGeo(nadir.imageWidthPx / 2, nadir.imageHeightPx / 2, nadir);

  assert.equal(projected.lat, nadir.lat);
  assert.equal(projected.lon, nadir.lon);
  assert.equal(projected.eastM, 0);
  assert.equal(projected.northM, 0);
  assert.equal(projected.positioningSource, 'NavIC_Simulated');
});

test('02. NavIC pinhole projection shifts coordinates North-East for upper-right pixels when yaw=0', () => {
  const nadir = { ...DEFAULT_NAVIC_TELEMETRY, yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  const upperRight = GeoProjection.pixelToGeo(960, 180, nadir);

  assert.ok(upperRight.lat > nadir.lat, 'Expected positive latitude shift (North)');
  assert.ok(upperRight.lon > nadir.lon, 'Expected positive longitude shift (East)');
  assert.ok(upperRight.northM > 0);
  assert.ok(upperRight.eastM > 0);
});

test('03. NavIC <= 10m accuracy benchmark returns PASS at nominal altitude and WARNING under severe obliquity', () => {
  const nominal = GeoProjection.estimateAccuracy(DEFAULT_NAVIC_TELEMETRY);
  assert.equal(nominal.status, 'PASS');
  assert.ok(nominal.meanErrorM <= 10.0, `Expected <= 10m, received ${nominal.meanErrorM}m`);
  assert.equal(nominal.positioningSource, 'NavIC_Simulated');

  const degraded = GeoProjection.estimateAccuracy({
    ...DEFAULT_NAVIC_TELEMETRY,
    altitudeM: 320,
    pitchDeg: 35,
  });
  assert.equal(degraded.status, 'WARNING');
  assert.ok(degraded.meanErrorM > 10.0, `Expected > 10m, received ${degraded.meanErrorM}m`);
});

test('04. SecurityGuard sanitizes XSS script tags, event handlers, and javascript: schemes', () => {
  const malicious = '<script>alert("xss")</script><img src=x onerror=fetch(1)>javascript:void(0)';
  const sanitized = SecurityGuard.sanitizeText(malicious);

  assert.ok(!sanitized.includes('<'));
  assert.ok(!sanitized.includes('>'));
  assert.ok(!/script/i.test(sanitized));
  assert.ok(!/javascript:/i.test(sanitized));
  assert.ok(!/onerror=/i.test(sanitized));
});

test('05. SecurityGuard strictly clamps NavIC coordinates and ellipsoidal altitude bounds', () => {
  const high = SecurityGuard.clampNavICTelemetry({
    lat: 185.5,
    lon: 299.1,
    altitudeM: 50000,
  });
  assert.equal(high.lat, 90);
  assert.equal(high.lon, 180);
  assert.equal(high.altitudeM, 10000);

  const low = SecurityGuard.clampNavICTelemetry({
    lat: -120,
    lon: -250,
    altitudeM: -15,
  });
  assert.equal(low.lat, -90);
  assert.equal(low.lon, -180);
  assert.equal(low.altitudeM, 1);
});

test('06. SecurityGuard rejects oversized (>50 MB) and disallowed MIME/extension uploads', () => {
  const tooLarge = SecurityGuard.validateUploadedFile(
    { name: 'ortho.png', type: 'image/png', size: 55 * 1024 * 1024 },
    'image'
  );
  assert.equal(tooLarge.valid, false);
  assert.ok(tooLarge.error?.includes('50 MB'));

  const badType = SecurityGuard.validateUploadedFile(
    { name: 'malware.exe', type: 'application/octet-stream', size: 2048 },
    'image'
  );
  assert.equal(badType.valid, false);

  const validVideo = SecurityGuard.validateUploadedFile(
    { name: 'sortie.mp4', type: 'video/mp4', size: 12 * 1024 * 1024 },
    'video'
  );
  assert.equal(validVideo.valid, true);
});

test('07. Safe CSV parser ingests valid NavIC rows without eval() and rejects malformed rows', () => {
  const validCsv = [
    'id,class,confidence,lat,lon,damage_tier,sector',
    'CSV-1,Person,0.94,26.7512,94.2041,Severe Damage,Sector A (Riverfront)',
    'CSV-2,Vehicle,91,26.7520,94.2050,Moderate Damage,Sector B (Old Market)',
  ].join('\n');

  const parsed = SecurityGuard.parseGeospatialCsv(validCsv);
  assert.equal(parsed.error, null);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].class, 'Person');
  assert.equal(parsed.records[1].confidence, 0.91);

  const bad = SecurityGuard.parseGeospatialCsv('id,class\n1,Person');
  assert.ok(Boolean(bad.error));
  assert.equal(bad.records.length, 0);
});

test('08. ExportManager generates valid RFC-7946 GeoJSON with NavIC_Simulated and navic_timestamp', () => {
  const scenario = createSampleFloodScenario();
  const geojson = ExportManager.buildGeoJson(scenario.detections, scenario.telemetry);

  assert.equal(geojson.type, 'FeatureCollection');
  assert.equal(geojson.metadata.positioning_source, 'NavIC_Simulated');
  assert.ok(typeof geojson.metadata.navic_timestamp === 'string' && geojson.metadata.navic_timestamp.length > 0);
  assert.equal(geojson.features.length, 10);

  const first = geojson.features[0];
  assert.equal(first.geometry.type, 'Point');
  assert.equal(first.geometry.coordinates.length, 2);
  assert.equal(first.properties.positioning_source, 'NavIC_Simulated');
  assert.ok(typeof first.properties.navic_timestamp === 'string');
  assert.ok(Array.isArray(first.properties.bbox));
});

test('09. ExportManager escapes CSV formula-injection prefixes (=, +, -, @) and includes NavIC columns', () => {
  assert.equal(SecurityGuard.escapeCsvCell('=CMD()'), `'=CMD()`);
  assert.equal(SecurityGuard.escapeCsvCell('+SUM(1,2)'), `"'` + `+SUM(1,2)"`);
  assert.equal(SecurityGuard.escapeCsvCell('-1+2'), `'-1+2`);
  assert.equal(SecurityGuard.escapeCsvCell('@HYPERLINK(1)'), `'@HYPERLINK(1)`);

  const scenario = createSampleFloodScenario();
  const mutated = [{ ...scenario.detections[0], sector: '=IMPORTXML("http://bad")' }];
  const csv = ExportManager.buildCsv(mutated, scenario.telemetry);
  const [header, row] = csv.split('\n');

  assert.ok(header.includes('positioning_source'));
  assert.ok(header.includes('navic_timestamp'));
  assert.ok(row.includes('NavIC_Simulated'));
  assert.ok(row.includes(`"'=IMPORTXML(""http://bad"")"`));
});

test('10. NavICTelemetry formats dual UTC/IST fix timestamps and anchors flight paths to NavIC datum', () => {
  const formatted = NavICTelemetry.formatUtcIst('2026-07-19T08:15:00Z');
  assert.equal(formatted.utc, '2026-07-19 08:15:00 UTC');
  assert.equal(formatted.ist, '2026-07-19 13:45:00 IST');

  const path = NavICTelemetry.buildAnchoredFlightPath({ ...DEFAULT_NAVIC_TELEMETRY, lat: 28.6139, lon: 77.209 });
  assert.equal(path.length, 5);
  assert.deepEqual(path[2], [28.6139, 77.209]);
});

test('11. 5-Agent pipeline produces NavIC geospatial logs, CRITICAL triage, and simulated tags', () => {
  const scenario = createSampleFloodScenario();
  const agents = AgentPipeline.buildPipelineData(
    scenario.detections,
    scenario.telemetry,
    scenario.roadSegments,
    scenario.facilities
  );
  assert.equal(agents.length, 5);
  assert.ok(agents[2].name.includes('NavIC'));
  assert.ok(agents[2].reasoning.some((line) => line.includes('NavIC')));

  const plans = AgentPipeline.generateResponsePlans(
    scenario.detections,
    scenario.roadSegments,
    scenario.facilities
  );
  assert.equal(plans[0].zone, 'Sector A (Riverfront)');
  assert.equal(plans[0].priority, 'CRITICAL');
  assert.ok(plans[0].justification.includes('[SIMULATED RECOMMENDATION]'));
});

test('12. Mission state serialization & localStorage persistence round-trip integrity', () => {
  const mockStore = new Map();
  const storage = {
    setItem: (k, v) => mockStore.set(k, String(v)),
    getItem: (k) => (mockStore.has(k) ? mockStore.get(k) : null),
  };

  const scenario = createSampleFloodScenario();
  scenario.agentStates.vision = 'Completed';
  storage.setItem(STORAGE_KEY, JSON.stringify(scenario));

  const restored = JSON.parse(storage.getItem(STORAGE_KEY));
  assert.equal(restored.detections.length, 10);
  assert.equal(restored.telemetry.positioningSource, 'NavIC_Simulated');
  assert.equal(restored.agentStates.vision, 'Completed');

  const cleared = createEmptyState();
  assert.equal(cleared.detections.length, 0);
  assert.equal(cleared.scenarioLoaded, false);
});
