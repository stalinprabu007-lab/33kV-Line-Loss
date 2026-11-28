import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from '../data/catalog';
import {
  calculateLlf,
  calculateTemperatureAdjustedResistance,
  calculateThreePhaseCurrentA,
  runFullCalculation,
} from './electrical';
import { generateAutomaticTentativeFeeders } from './autoDesign';
import { computeFeederZonePolygon, polylineLengthKm } from './geo';
import { convertRoadToSection, exportProjectToKml } from './kmz';

test('3-phase current matches I = P / (sqrt(3) * V * PF)', () => {
  const i = calculateThreePhaseCurrentA(10000, 33, 0.95);
  const expected = 10000 / (Math.sqrt(3) * 33 * 0.95);
  assert.ok(Math.abs(i - expected) < 1e-6);

  const iUnity = calculateThreePhaseCurrentA(10000, 33, 1.0);
  const expectedUnity = 10000 / (Math.sqrt(3) * 33);
  assert.ok(Math.abs(iUnity - expectedUnity) < 1e-6);
});

test('LLF supports both workbook empirical formula and direct custom LLF', () => {
  const proj = createSampleProject();
  proj.config.energy.plfPercent = 40;
  proj.config.energy.llfMethod = 'workbook_formula';
  const wb = calculateLlf(proj.config);
  // 0.3 * 0.4 + 0.7 * 0.16 = 0.12 + 0.112 = 0.232
  assert.ok(Math.abs(wb.llf - 0.232) < 1e-6);

  proj.config.energy.llfMethod = 'direct_llf';
  proj.config.energy.directLlf = 0.215;
  const direct = calculateLlf(proj.config);
  assert.equal(direct.llf, 0.215);
});

test('Temperature correction preserves reference temperature and scales resistance accurately', () => {
  const noCorr = calculateTemperatureAdjustedResistance(0.299, 45, 75, 0.00403, false);
  assert.equal(noCorr.rApplied, 0.299);
  assert.equal(noCorr.appliedTempC, 45);

  const corr = calculateTemperatureAdjustedResistance(0.299, 45, 75, 0.00403, true);
  assert.equal(corr.appliedTempC, 75);
  assert.ok(corr.rApplied > 0.299 && corr.rApplied < 0.34);
});

test('Line-length buffer updates design length and line loss proportionally', () => {
  const proj = createSampleProject();
  proj.config.network.defaultBufferPct = 0;
  const calc0 = runFullCalculation(proj);
  const sec0 = calc0.sectionResults.find((s) => s.sectionId === 'F1-S1')!;

  proj.config.network.defaultBufferPct = 15;
  const calc15 = runFullCalculation(proj);
  const sec15 = calc15.sectionResults.find((s) => s.sectionId === 'F1-S1')!;

  assert.ok(Math.abs(sec15.designLengthKm - sec15.measuredLengthKm * 1.15) < 1e-6);
  assert.ok(Math.abs(sec15.powerLossKw - sec0.powerLossKw * 1.15) < 1e-4);
});

test('Changing section from SC Dog to DC Panther reduces loss per circuit model', () => {
  const proj = createSampleProject();
  const sec = proj.sections.find((s) => s.id === 'F1-S1')!;
  sec.conductorId = 'cond-dog-75';
  sec.circuitConfig = 'SC';
  const calcScDog = runFullCalculation(proj);
  const resScDog = calcScDog.sectionResults.find((s) => s.sectionId === 'F1-S1')!;

  sec.conductorId = 'cond-panther-75';
  sec.circuitConfig = 'DC';
  const calcDcPanther = runFullCalculation(proj);
  const resDcPanther = calcDcPanther.sectionResults.find((s) => s.sectionId === 'F1-S1')!;

  // DC splits current 50/50 across 2 circuits -> I^2/4 * 2 = 0.5x + Panther R is ~half Dog R -> ~0.25x loss
  assert.ok(resDcPanther.powerLossKw < resScDog.powerLossKw * 0.3);
  assert.equal(resDcPanther.perCircuitCurrentsA.length, 2);
});

test('Not Required WTG and Not Required Feeder are excluded from active totals', () => {
  const proj = createSampleProject();
  const baseCalc = runFullCalculation(proj);

  // Sample project already has WTG-11 marked not_required
  const wtg11 = baseCalc.wtgResults.find((w) => w.wtgId === 'WTG-11')!;
  assert.equal(wtg11.status, 'not_required');
  assert.equal(wtg11.totalPowerLossKw, 0);

  // Now mark Feeder F-01 as not_required
  const f1 = proj.feeders.find((f) => f.id === 'F-01')!;
  f1.status = 'not_required';
  const afterNrCalc = runFullCalculation(proj);
  const f1Res = afterNrCalc.feederResults.find((f) => f.feederId === 'F-01')!;

  assert.equal(f1Res.totalPowerLossKw, 0);
  assert.equal(f1Res.totalCapacityMw, 0);
  assert.ok(afterNrCalc.totals.collector33kVLossKw < baseCalc.totals.collector33kVLossKw);
  assert.ok(afterNrCalc.totals.connectedActiveMw < baseCalc.totals.connectedActiveMw);
});

test('Radial downstream accumulation sums branch loads without applying total feeder current to tail segments', () => {
  const proj = createSampleProject();
  const calc = runFullCalculation(proj);

  // F1-S1 feeds all 5 WTGs on Feeder 1 (5 * 3.15 = 15.75 MW)
  // F1-S3 feeds only WTG-03 (3.15 MW)
  const s1 = calc.sectionResults.find((s) => s.sectionId === 'F1-S1')!;
  const s3 = calc.sectionResults.find((s) => s.sectionId === 'F1-S3')!;

  assert.ok(Math.abs(s1.downstreamMw - 15.75) < 1e-6);
  assert.ok(Math.abs(s3.downstreamMw - 3.15) < 1e-6);
  assert.ok(s1.totalCurrentA > s3.totalCurrentA * 4.5);
});

test('220 kV EHV losses remain strictly separate from 33 kV collector losses', () => {
  const proj = createSampleProject();
  const calcEnabled = runFullCalculation(proj);
  assert.ok(calcEnabled.totals.ehv220LossKw > 0);

  proj.ehv220.enabled = false;
  const calcDisabled = runFullCalculation(proj);
  assert.equal(calcDisabled.totals.ehv220LossKw, 0);
  assert.equal(calcDisabled.totals.collector33kVLossKw, calcEnabled.totals.collector33kVLossKw);
});

test('Automatic tentative design excludes Not Required WTGs and respects configurable MW thresholds', () => {
  const proj = createSampleProject();
  const autoProj = generateAutomaticTentativeFeeders(proj, {
    targetScope: 'all_active',
    maxFeederMw: 28,
    maxFeederCurrentA: 550,
    maxWtgsPerFeeder: 8,
    conductorRule: 'auto_thresholds',
    dogMaxMw: 12,
    pantherMaxMw: 24,
    lightConductorId: 'cond-dog-75',
    heavyConductorId: 'cond-panther-75',
    defaultCircuitConfig: 'SC',
    corridorMergeMode: 'independent',
    useRoadGuidance: true,
  });

  const wtg11 = autoProj.wtgs.find((w) => w.id === 'WTG-11')!;
  assert.equal(wtg11.status, 'not_required');
  assert.equal(wtg11.feederId, null);

  // Active WTGs (20 active) should all be assigned
  const activeUnassigned = autoProj.wtgs.filter((w) => w.status === 'active' && !w.feederId);
  assert.equal(activeUnassigned.length, 0);

  const calc = runFullCalculation(autoProj);
  for (const f of calc.feederResults) {
    assert.ok(f.activeWtgCount <= 8);
    assert.ok(f.totalCapacityMw <= 28.01);
    assert.equal(f.connectedToPss, true);
  }

  // Verify Dog is used for sections <= 12 MW and Panther for > 12 MW
  const dogSections = calc.sectionResults.filter((s) => s.conductorId === 'cond-dog-75');
  const pantherSections = calc.sectionResults.filter((s) => s.conductorId === 'cond-panther-75');
  assert.ok(dogSections.length > 0);
  assert.ok(pantherSections.length > 0);
  assert.ok(dogSections.every((s) => s.downstreamMw <= 12.01));
  assert.ok(pantherSections.every((s) => s.downstreamMw > 12.0));
});

test('Corridor merging (merge_dc & merge_mct4) merges feeders into PSS with shared tower thermal derating and no MW double-counting', () => {
  const proj = createSampleProject();
  // Create ~4 feeders by limiting maxWtgsPerFeeder = 5
  const mctProj = generateAutomaticTentativeFeeders(proj, {
    targetScope: 'all_active',
    maxFeederMw: 18,
    maxFeederCurrentA: 400,
    maxWtgsPerFeeder: 5,
    conductorRule: 'auto_thresholds',
    dogMaxMw: 12,
    pantherMaxMw: 25,
    lightConductorId: 'cond-dog-75',
    heavyConductorId: 'cond-panther-75',
    defaultCircuitConfig: 'SC',
    corridorMergeMode: 'merge_mct4',
    useRoadGuidance: true,
  });

  assert.equal(mctProj.feeders.length, 4);
  const sharedSections = mctProj.sections.filter(
    (s) => s.sharedTowerArrangement === 'shared_mct4'
  );
  assert.equal(sharedSections.length, 4);
  assert.ok(sharedSections.every((s) => s.circuitConfig === 'MCT4'));

  const calc = runFullCalculation(mctProj);
  // 15 * 3.15 MW + 5 * 3.30 MW = 63.75 MW connected (no double-counting across merged trunk)
  assert.ok(Math.abs(calc.totals.connectedActiveMw - 63.75) < 1e-6);

  // Shared MCT4 sections carry 100% of their own feeder's current and use MCT4 0.84 ampacity derating
  const sampleShared = calc.sectionResults.find((s) =>
    sharedSections.some((raw) => raw.id === s.sectionId)
  )!;
  assert.equal(sampleShared.perCircuitCurrentsA.length, 1);
  assert.ok(Math.abs(sampleShared.perCircuitCurrentsA[0] - sampleShared.totalCurrentA) < 1e-6);
  // Panther ampacity 480A * 0.84 = 403.2A
  assert.ok(Math.abs(sampleShared.effectiveAmpacityPerCircuitA - 480 * 0.84) < 1e-6);
});

test('KML/KMZ export generates separate folders per feeder with WTGs and conductor-grouped line sections', () => {
  const proj = createSampleProject();
  const kml = exportProjectToKml(proj);

  assert.ok(kml.includes('<name>02_33kV_Feeders</name>'));
  for (const f of proj.feeders) {
    assert.ok(kml.includes(`<name>${f.name}</name>`));
  }
  assert.ok(kml.includes('<name>WTGs (5)</name>'));
  assert.ok(kml.includes('<name>Conductors &amp; Line Sections ('));
  assert.ok(kml.includes('SC Dog') || kml.includes('DC Panther') || kml.includes('SC Panther'));
});

test('Multi-bend geometry length matches polylineLengthKm', () => {
  const pts = [
    { lat: 23.35, lng: 69.24 },
    { lat: 23.36, lng: 69.25 },
    { lat: 23.37, lng: 69.24 },
  ];
  const straight = polylineLengthKm([pts[0], pts[2]]);
  const bent = polylineLengthKm(pts);
  assert.ok(bent > straight);
});

test('Envision EN182-5.0MW and Suzlon S144-3.0MW models exist and scale project capacity accurately', () => {
  const proj = createSampleProject();
  const envision = proj.wtgModels.find((m) => m.id === 'wtg-envision-en182-500');
  const suzlon30 = proj.wtgModels.find((m) => m.id === 'wtg-suzlon-s144-300');
  assert.ok(envision, 'Envision EN182-5.0MW should be in default WTG catalog');
  assert.ok(suzlon30, 'Suzlon S144-3.0MW should be in default WTG catalog');
  assert.equal(envision.ratedMw, 5.0);
  assert.equal(suzlon30.ratedMw, 3.0);

  // Apply Envision EN182-5.0MW across all WTGs (20 active WTGs => 100.00 MW)
  proj.config.details.projectWtgModelId = envision.id;
  for (const w of proj.wtgs) {
    w.modelId = envision.id;
  }
  const calcEnvision = runFullCalculation(proj);
  assert.equal(calcEnvision.totals.activeWtgCount, 20);
  assert.ok(Math.abs(calcEnvision.totals.totalInstalledMw - 100.0) < 1e-6);

  // Apply Suzlon S144-3.0MW across all WTGs (20 active WTGs => 60.00 MW)
  proj.config.details.projectWtgModelId = suzlon30.id;
  for (const w of proj.wtgs) {
    w.modelId = suzlon30.id;
  }
  const calcSuzlon30 = runFullCalculation(proj);
  assert.ok(Math.abs(calcSuzlon30.totals.totalInstalledMw - 60.0) < 1e-6);
  assert.ok(calcEnvision.totals.collector33kVLossKw > calcSuzlon30.totals.collector33kVLossKw);
});

test('computeFeederZonePolygon handles 1, 2, and 3+ WTG coordinates cleanly', () => {
  const p1 = { lat: 23.35, lng: 69.25 };
  const single = computeFeederZonePolygon([p1], 220);
  assert.equal(single.length, 16);

  const pair = computeFeederZonePolygon([p1, { lat: 23.36, lng: 69.26 }], 220);
  assert.ok(pair.length >= 4);

  const cluster = computeFeederZonePolygon(
    [
      { lat: 23.35, lng: 69.24 },
      { lat: 23.36, lng: 69.26 },
      { lat: 23.34, lng: 69.27 },
      { lat: 23.352, lng: 69.255 },
    ],
    220
  );
  assert.ok(cluster.length >= 3);
  const minLat = Math.min(...cluster.map((c) => c.lat));
  const maxLat = Math.max(...cluster.map((c) => c.lat));
  assert.ok(minLat < 23.34 && maxLat > 23.36);
});

test('convertRoadToSection converts an imported normal line into a configurable 33 kV section with loss calc', () => {
  const proj = createSampleProject();
  const targetWtg = proj.wtgs[0];
  proj.referenceLayers.roads.push({
    id: 'RD-TEST-33KV',
    name: 'Imported 33kV Line A',
    points: [
      { lat: proj.pss.lat, lng: proj.pss.lng },
      { lat: (proj.pss.lat + targetWtg.lat) / 2, lng: (proj.pss.lng + targetWtg.lng) / 2 },
      { lat: targetWtg.lat, lng: targetWtg.lng },
    ],
  });

  const { nextProject, newSectionId } = convertRoadToSection(
    proj,
    'RD-TEST-33KV',
    'NEW',
    'cond-panther-75',
    'DC'
  );
  assert.ok(newSectionId);
  assert.equal(
    nextProject.referenceLayers.roads.some((r) => r.id === 'RD-TEST-33KV'),
    false
  );
  const created = nextProject.sections.find((s) => s.id === newSectionId);
  assert.ok(created);
  assert.equal(created.conductorId, 'cond-panther-75');
  assert.equal(created.circuitConfig, 'DC');
  assert.equal(created.fromNodeId, proj.pss.id);
  assert.equal(created.toNodeId, targetWtg.id);

  const calc = runFullCalculation(nextProject);
  const secRes = calc.sectionResults.find((s) => s.sectionId === newSectionId);
  assert.ok(secRes);
  assert.ok(secRes.powerLossKw > 0);
});

