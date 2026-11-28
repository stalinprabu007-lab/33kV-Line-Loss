import {
  CircuitConfigCode,
  CircuitConfigModel,
  ConductorRecord,
  Feeder,
  LineSection,
  ProjectConfig,
  ProjectDataSnapshot,
  WtgModelRecord,
  WtgNode,
} from '../types/grid';
import { polylineLengthKm } from '../engine/geo';

export const FEEDER_COLORS = [
  '#0369A1', // Cobalt Blue
  '#0D9488', // Deep Teal
  '#7C3AED', // Violet
  '#B45309', // Burnt Ochre
  '#1D4ED8', // Royal Blue
  '#047857', // Emerald
  '#BE185D', // Magenta Slate
  '#4338CA', // Indigo
];

export const CIRCUIT_CONFIG_MODELS: Record<CircuitConfigCode, CircuitConfigModel> = {
  SC: {
    code: 'SC',
    name: 'Single Circuit (SC)',
    circuitCount: 1,
    thermalDeratingFactor: 1.0,
    defaultShares: [1.0],
    description: '1 three-phase 33 kV overhead circuit on single-circuit pole/lattice structure; 100% current carried by 1 circuit.',
  },
  DC: {
    code: 'DC',
    name: 'Double Circuit (DC)',
    circuitCount: 2,
    thermalDeratingFactor: 0.94,
    defaultShares: [0.5, 0.5],
    description: '2 parallel 33 kV circuits on double-circuit tower; 50/50 equal sharing for identical conductor/transposed geometry with 0.94 mutual-proximity ampacity factor.',
  },
  MCT3: {
    code: 'MCT3',
    name: 'Multi-Circuit 3-Circuit (MCT3)',
    circuitCount: 3,
    thermalDeratingFactor: 0.88,
    defaultShares: [1 / 3, 1 / 3, 1 / 3],
    description: '3 parallel 33 kV circuits on multi-circuit corridor tower; 33.3% nominal current share per circuit with 0.88 thermal grouping factor.',
  },
  MCT4: {
    code: 'MCT4',
    name: 'Multi-Circuit 4-Circuit (MCT4)',
    circuitCount: 4,
    thermalDeratingFactor: 0.84,
    defaultShares: [0.25, 0.25, 0.25, 0.25],
    description: '4 parallel 33 kV circuits on multi-circuit trunk tower; 25% nominal current share per circuit with 0.84 thermal grouping factor.',
  },
};

export const DEFAULT_WTG_MODELS: WtgModelRecord[] = [
  {
    id: 'wtg-envision-en182-500',
    manufacturer: 'Envision',
    model: 'EN182-5.0MW',
    ratedMw: 5.0,
    generatorVoltageKv: 0.9,
    frequencyHz: 50,
    revision: 'Rev 1.0',
    unitTxRatingMva: 5.6,
    unitTxQty: 1,
    ironLossKw: 5.9,
    copperLossKw: 39.5,
    impedancePct: 7.0,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 28.0,
    includeAuxInBoundary: false,
    internalLvLossKw: 5.2,
    includeInternalLvInBoundary: false,
    source: 'Envision EN182-5.0MW Technical Datasheet',
    effectiveDate: '2025-05-01',
    remarks: '5.0 MW turbine with 5.6 MVA 0.9/33 kV step-up unit transformer.',
    isManufacturerSupplied: true,
    active: true,
  },
  {
    id: 'wtg-suzlon-s144-300',
    manufacturer: 'Suzlon',
    model: 'S144-3.0MW',
    ratedMw: 3.0,
    generatorVoltageKv: 0.69,
    frequencyHz: 50,
    revision: 'Rev 2.0',
    unitTxRatingMva: 3.5,
    unitTxQty: 1,
    ironLossKw: 3.9,
    copperLossKw: 25.4,
    impedancePct: 6.5,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 17.5,
    includeAuxInBoundary: false,
    internalLvLossKw: 3.2,
    includeInternalLvInBoundary: false,
    source: 'Suzlon S144-3.0MW OEM Datasheet',
    effectiveDate: '2025-04-01',
    remarks: '3.0 MW lattice/tubular WTG with 3.5 MVA 0.69/33 kV unit transformer.',
    isManufacturerSupplied: true,
    active: true,
  },
  {
    id: 'wtg-suzlon-s144-315',
    manufacturer: 'Suzlon',
    model: 'S144-3.15 MW',
    ratedMw: 3.15,
    generatorVoltageKv: 0.69,
    frequencyHz: 50,
    revision: 'Rev 2.1',
    unitTxRatingMva: 3.6,
    unitTxQty: 1,
    ironLossKw: 4.1,
    copperLossKw: 26.8,
    impedancePct: 6.5,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 18.0,
    includeAuxInBoundary: false,
    internalLvCable: {
      material: 'Copper XLPE',
      sizeMm2: 300,
      parallelRuns: 6,
      lengthM: 28,
      acResistanceOhmPerKm: 0.075,
    },
    internalLvLossKw: 3.4,
    includeInternalLvInBoundary: false,
    source: 'OEM Type Test Datasheet (Suzlon 2025)',
    effectiveDate: '2025-04-01',
    remarks: '3.6 MVA dry/oil-immersed 0.69/33 kV unit transformer; standard IEC 60076 losses.',
    isManufacturerSupplied: true,
    active: true,
  },
  {
    id: 'wtg-envision-en156-330',
    manufacturer: 'Envision',
    model: 'EN-156 / 3.3 MW',
    ratedMw: 3.3,
    generatorVoltageKv: 0.69,
    frequencyHz: 50,
    revision: 'Rev 1.4',
    unitTxRatingMva: 3.85,
    unitTxQty: 1,
    ironLossKw: 4.35,
    copperLossKw: 28.4,
    impedancePct: 6.8,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 20.5,
    includeAuxInBoundary: false,
    internalLvLossKw: 3.8,
    includeInternalLvInBoundary: false,
    source: 'Envision Technical Schedule',
    effectiveDate: '2025-01-15',
    remarks: 'Pad-mounted 0.69/33 kV step-up transformer adjacent to tower base.',
    isManufacturerSupplied: true,
    active: true,
  },
  {
    id: 'wtg-vestas-v136-345',
    manufacturer: 'Vestas',
    model: 'V136-3.45 MW',
    ratedMw: 3.45,
    generatorVoltageKv: 0.65,
    frequencyHz: 50,
    revision: 'Rev 3.0',
    unitTxRatingMva: 4.0,
    unitTxQty: 1,
    ironLossKw: 4.5,
    copperLossKw: 29.5,
    impedancePct: 7.0,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 22.0,
    includeAuxInBoundary: false,
    internalLvLossKw: 4.1,
    includeInternalLvInBoundary: false,
    source: 'Vestas Electrical Spec Sheet',
    effectiveDate: '2024-11-10',
    remarks: 'Nacelle-integrated 4.0 MVA transformer; low iron-loss core grade.',
    isManufacturerSupplied: true,
    active: true,
  },
  {
    id: 'wtg-sg-34-145',
    manufacturer: 'Siemens Gamesa',
    model: 'SG 3.4-145',
    ratedMw: 3.465,
    generatorVoltageKv: 0.69,
    frequencyHz: 50,
    revision: 'Rev 2.0',
    unitTxRatingMva: 4.0,
    unitTxQty: 1,
    ironLossKw: 4.6,
    copperLossKw: 30.2,
    impedancePct: 6.5,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 21.0,
    includeAuxInBoundary: false,
    internalLvLossKw: 3.9,
    includeInternalLvInBoundary: false,
    source: 'SG Engineering Submittal',
    effectiveDate: '2025-02-20',
    remarks: 'Includes DFIG converter & tower base 0.69/33 kV transformer.',
    isManufacturerSupplied: true,
    active: true,
  },
  {
    id: 'wtg-nordex-n149-450',
    manufacturer: 'Nordex',
    model: 'N149/4.5 MW',
    ratedMw: 4.5,
    generatorVoltageKv: 0.69,
    frequencyHz: 50,
    revision: 'Rev 1.2',
    unitTxRatingMva: 5.2,
    unitTxQty: 1,
    ironLossKw: 5.8,
    copperLossKw: 37.5,
    impedancePct: 7.2,
    txLoadingBasis: 'rated_mva',
    auxConsumptionKw: 26.0,
    includeAuxInBoundary: false,
    internalLvLossKw: 4.9,
    includeInternalLvInBoundary: false,
    source: 'User-Assumed Preliminary Basis',
    effectiveDate: '2025-03-01',
    remarks: 'High-capacity 4.5 MW turbine with 5.2 MVA unit transformer.',
    isManufacturerSupplied: false,
    active: true,
  },
];

export const DEFAULT_CONDUCTORS: ConductorRecord[] = [
  {
    id: 'cond-dog-75',
    name: 'ACSR Dog (100 mm² Al Eq.)',
    shortCode: 'Dog',
    material: 'ACSR (6/4.72 Al + 7/1.57 St)',
    areaMm2: 105,
    acResistanceOhmPerKm: 0.3345,
    referenceTempC: 75,
    tempCoeffPerC: 0.00403,
    ampacityA: 300,
    reactanceOhmPerKm: 0.315,
    source: 'IS 398 Part 2 / CEA Reference (75°C)',
    remarks: 'Standard 33 kV lateral & light feeder conductor at 75°C continuous rating.',
    isCustom: false,
  },
  {
    id: 'cond-panther-75',
    name: 'ACSR Panther (200 mm² Al Eq.)',
    shortCode: 'Panther',
    material: 'ACSR (30/3.00 Al + 7/3.00 St)',
    areaMm2: 212,
    acResistanceOhmPerKm: 0.1682,
    referenceTempC: 75,
    tempCoeffPerC: 0.00403,
    ampacityA: 480,
    reactanceOhmPerKm: 0.295,
    source: 'IS 398 Part 2 / CEA Reference (75°C)',
    remarks: 'Heavy 33 kV trunk feeder conductor at 75°C continuous rating.',
    isCustom: false,
  },
  {
    id: 'cond-dog-45',
    name: 'ACSR Dog (45°C Basis)',
    shortCode: 'Dog-45C',
    material: 'ACSR (6/4.72 Al + 7/1.57 St)',
    areaMm2: 105,
    acResistanceOhmPerKm: 0.299,
    referenceTempC: 45,
    tempCoeffPerC: 0.00403,
    ampacityA: 300,
    reactanceOhmPerKm: 0.315,
    source: 'Legacy Workbook Sheet (45°C Ref)',
    remarks: 'Referenced at 45°C; temperature correction applies when project target is 75°C or 95°C.',
    isCustom: false,
  },
  {
    id: 'cond-panther-95',
    name: 'ACSR Panther (95°C Basis)',
    shortCode: 'Panther-95C',
    material: 'ACSR (30/3.00 Al + 7/3.00 St)',
    areaMm2: 212,
    acResistanceOhmPerKm: 0.1795,
    referenceTempC: 95,
    tempCoeffPerC: 0.00403,
    ampacityA: 530,
    reactanceOhmPerKm: 0.295,
    source: 'High-Temp Thermal Rating Sheet (95°C)',
    remarks: 'Referenced at 95°C peak operating basis.',
    isCustom: false,
  },
  {
    id: 'cond-zebra-75',
    name: 'ACSR Zebra (400 mm² Al Eq.)',
    shortCode: 'Zebra',
    material: 'ACSR (54/3.18 Al + 7/3.18 St)',
    areaMm2: 429,
    acResistanceOhmPerKm: 0.0846,
    referenceTempC: 75,
    tempCoeffPerC: 0.00403,
    ampacityA: 735,
    reactanceOhmPerKm: 0.278,
    source: 'IS 398 Part 2 (75°C)',
    remarks: 'Heavy evacuation conductor suitable for 33 kV heavy trunks or 220 kV reference.',
    isCustom: false,
  },
  {
    id: 'cond-aaac-232-75',
    name: 'AAAC 232 mm² (All-Aluminium Alloy)',
    shortCode: 'AAAC-232',
    material: 'AAAC 6201 Alloy',
    areaMm2: 232,
    acResistanceOhmPerKm: 0.1765,
    referenceTempC: 75,
    tempCoeffPerC: 0.0036,
    ampacityA: 495,
    reactanceOhmPerKm: 0.292,
    source: 'IS 398 Part 4 (75°C)',
    remarks: 'Coastal/corrosion-resistant alloy conductor with lower temp coefficient (0.0036 /°C).',
    isCustom: false,
  },
];

export function createDefaultConfig(): ProjectConfig {
  return {
    details: {
      name: 'Kutch Phase-II Wind Collector',
      location: 'Nakhatrana, Kutch District',
      state: 'Gujarat',
      developerClient: 'Western Renewables Grid Corp.',
      designRevision: 'Rev 1.0',
      projectWtgModelId: 'wtg-suzlon-s144-315',
    },
    electrical: {
      nominalVoltageKv: 33,
      powerFactor: 0.95,
      frequencyHz: 50,
      phaseCount: 3,
    },
    energy: {
      plfPercent: 34.5,
      annualOperatingHours: 8760,
      llfMethod: 'workbook_formula',
      directLlf: 0.20,
    },
    network: {
      maxFeederCount: 6,
      maxFeederMw: 28,
      maxFeederCurrentA: 550,
      maxWtgsPerFeeder: 8,
      defaultConductorId: 'cond-dog-75',
      defaultCircuitConfig: 'SC',
      defaultBufferPct: 15,
      dogMaxMw: 14,
      pantherMaxMw: 25,
      lightConductorId: 'cond-dog-75',
      heavyConductorId: 'cond-panther-75',
      corridorMergeMode: 'independent',
      perFeederConductorPreset: 'auto_thresholds',
    },
    calculation: {
      targetConductorTempC: 75,
      applyTempCorrection: true,
      circuitSharingMode: 'config_model',
      roundingDecimals: 2,
    },
  };
}

export function createBlankProject(): ProjectDataSnapshot {
  const config = createDefaultConfig();
  config.details.name = 'Untitled 33 kV Collector Project';
  config.details.location = 'Site Location';
  config.details.state = 'State / Region';
  config.details.developerClient = 'Client Name';
  config.details.designRevision = 'Rev 0.1';

  return {
    config,
    wtgModels: structuredClone(DEFAULT_WTG_MODELS),
    conductors: structuredClone(DEFAULT_CONDUCTORS),
    wtgs: [],
    junctions: [],
    pss: {
      id: 'PSS-01',
      name: 'PSS-01 (33/220 kV)',
      lat: 23.35,
      lng: 69.25,
      numTransformers: 2,
      txRatingMva: 50,
      voltageRatio: '33 / 220 kV',
      ironLossKwPerTx: 24.0,
      copperLossKwPerTx: 145.0,
      impedancePct: 12.5,
      auxConsumptionKw: 35.0,
      manualLoadingPct: null,
    },
    ehv220: {
      enabled: true,
      evacuationMwOverride: null,
      voltageKv: 220,
      routeLengthKm: 18.5,
      bufferPct: 8,
      conductorName: 'ACSR Zebra (Twin Moose Eq.)',
      resistanceOhmPerKm: 0.0846,
      referenceTempC: 75,
      tempCoeffPerC: 0.00403,
      ampacityA: 735,
      numCircuits: 1,
      powerFactor: 0.98,
      llfOverride: null,
    },
    feeders: [],
    sections: [],
    referenceLayers: {
      boundaries: [],
      roads: [],
      existingWtgs: [],
    },
  };
}

export function createSampleProject(): ProjectDataSnapshot {
  const config = createDefaultConfig();
  const pssLat = 23.352;
  const pssLng = 69.248;

  const pss = {
    id: 'PSS-01',
    name: 'PSS-01 (33/220 kV)',
    lat: pssLat,
    lng: pssLng,
    numTransformers: 2,
    txRatingMva: 50,
    voltageRatio: '33 / 220 kV',
    ironLossKwPerTx: 24.5,
    copperLossKwPerTx: 148.0,
    impedancePct: 12.5,
    auxConsumptionKw: 32.0,
    manualLoadingPct: null,
  };

  // 20 WTGs clustered around PSS with realistic 500-900m spacing
  const wtgCoords: { id: string; name: string; lat: number; lng: number; modelId: string; status: 'active' | 'not_required'; feederId: string | null }[] = [
    // Feeder 1 (North-West cluster, 5 active WTGs)
    { id: 'WTG-01', name: 'WTG-01', lat: 23.364, lng: 69.236, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-01' },
    { id: 'WTG-02', name: 'WTG-02', lat: 23.372, lng: 69.228, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-01' },
    { id: 'WTG-03', name: 'WTG-03', lat: 23.381, lng: 69.221, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-01' },
    { id: 'WTG-04', name: 'WTG-04', lat: 23.376, lng: 69.241, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-01' },
    { id: 'WTG-05', name: 'WTG-05', lat: 23.386, lng: 69.235, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-01' },

    // Feeder 2 (North-East cluster, 5 active + 1 Not Required)
    { id: 'WTG-06', name: 'WTG-06', lat: 23.365, lng: 69.261, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-02' },
    { id: 'WTG-07', name: 'WTG-07', lat: 23.374, lng: 69.270, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-02' },
    { id: 'WTG-08', name: 'WTG-08', lat: 23.383, lng: 69.279, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-02' },
    { id: 'WTG-09', name: 'WTG-09', lat: 23.370, lng: 69.282, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-02' },
    { id: 'WTG-10', name: 'WTG-10', lat: 23.379, lng: 69.291, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-02' },
    { id: 'WTG-11', name: 'WTG-11', lat: 23.390, lng: 69.286, modelId: 'wtg-suzlon-s144-315', status: 'not_required', feederId: 'F-02' },

    // Feeder 3 (South-East cluster, 5 active WTGs with Envision 3.3 MW model)
    { id: 'WTG-12', name: 'WTG-12', lat: 23.341, lng: 69.262, modelId: 'wtg-envision-en156-330', status: 'active', feederId: 'F-03' },
    { id: 'WTG-13', name: 'WTG-13', lat: 23.332, lng: 69.271, modelId: 'wtg-envision-en156-330', status: 'active', feederId: 'F-03' },
    { id: 'WTG-14', name: 'WTG-14', lat: 23.324, lng: 69.280, modelId: 'wtg-envision-en156-330', status: 'active', feederId: 'F-03' },
    { id: 'WTG-15', name: 'WTG-15', lat: 23.337, lng: 69.284, modelId: 'wtg-envision-en156-330', status: 'active', feederId: 'F-03' },
    { id: 'WTG-16', name: 'WTG-16', lat: 23.329, lng: 69.293, modelId: 'wtg-envision-en156-330', status: 'active', feederId: 'F-03' },

    // Feeder 4 (South-West cluster, 3 active WTGs)
    { id: 'WTG-17', name: 'WTG-17', lat: 23.341, lng: 69.234, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-04' },
    { id: 'WTG-18', name: 'WTG-18', lat: 23.331, lng: 69.226, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-04' },
    { id: 'WTG-19', name: 'WTG-19', lat: 23.322, lng: 69.218, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: 'F-04' },

    // Unassigned WTGs (ready for manual drawing or auto-design demonstration)
    { id: 'WTG-20', name: 'WTG-20', lat: 23.330, lng: 69.243, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: null },
    { id: 'WTG-21', name: 'WTG-21', lat: 23.320, lng: 69.247, modelId: 'wtg-suzlon-s144-315', status: 'active', feederId: null },
  ];

  const wtgs: WtgNode[] = wtgCoords.map((w) => ({
    ...w,
    originalLat: w.lat,
    originalLng: w.lng,
    selected: false,
  }));

  const nodePos = (id: string) => {
    if (id === 'PSS-01') return { lat: pssLat, lng: pssLng };
    const w = wtgs.find((x) => x.id === id)!;
    return { lat: w.lat, lng: w.lng };
  };

  const makeSec = (
    id: string,
    feederId: string,
    fromNodeId: string,
    toNodeId: string,
    conductorId: string,
    circuitConfig: CircuitConfigCode,
    bends: { lat: number; lng: number }[] = [],
    bufferOverridePct: number | null = null
  ): LineSection => {
    const vertices = [nodePos(fromNodeId), ...bends, nodePos(toNodeId)];
    return {
      id,
      feederId,
      fromNodeId,
      toNodeId,
      vertices,
      measuredLengthKm: polylineLengthKm(vertices),
      bufferOverridePct,
      conductorId,
      circuitConfig,
      status: 'active',
    };
  };

  const feeders: Feeder[] = [
    {
      id: 'F-01',
      name: 'Feeder 01 (NW)',
      color: FEEDER_COLORS[0],
      status: 'active',
      pssId: 'PSS-01',
      bufferOverridePct: null,
      routingNote: 'Road-corridor aligned 33 kV overhead trunk',
    },
    {
      id: 'F-02',
      name: 'Feeder 02 (NE)',
      color: FEEDER_COLORS[1],
      status: 'active',
      pssId: 'PSS-01',
      bufferOverridePct: null,
      routingNote: 'Branched overhead collector with WTG-11 marked Not Required',
    },
    {
      id: 'F-03',
      name: 'Feeder 03 (SE)',
      color: FEEDER_COLORS[2],
      status: 'active',
      pssId: 'PSS-01',
      bufferOverridePct: null,
      routingNote: 'Envision 3.3 MW cluster with DC Panther trunk',
    },
    {
      id: 'F-04',
      name: 'Feeder 04 (SW)',
      color: FEEDER_COLORS[3],
      status: 'active',
      pssId: 'PSS-01',
      bufferOverridePct: null,
      routingNote: 'SC Dog radial string',
    },
  ];

  const sections: LineSection[] = [
    // Feeder 1 (PSS -> WTG-01 -> branch to WTG-02 -> WTG-03, and WTG-01 -> WTG-04 -> WTG-05)
    makeSec('F1-S1', 'F-01', 'PSS-01', 'WTG-01', 'cond-panther-75', 'DC', [
      { lat: 23.356, lng: 69.244 },
      { lat: 23.361, lng: 69.240 },
    ]),
    makeSec('F1-S2', 'F-01', 'WTG-01', 'WTG-02', 'cond-dog-75', 'SC', [
      { lat: 23.369, lng: 69.233 },
    ]),
    makeSec('F1-S3', 'F-01', 'WTG-02', 'WTG-03', 'cond-dog-75', 'SC'),
    makeSec('F1-S4', 'F-01', 'WTG-01', 'WTG-04', 'cond-dog-75', 'SC', [
      { lat: 23.370, lng: 69.240 },
    ]),
    makeSec('F1-S5', 'F-01', 'WTG-04', 'WTG-05', 'cond-dog-75', 'SC'),

    // Feeder 2 (PSS -> WTG-06 -> WTG-07 -> WTG-08, branch WTG-06 -> WTG-09 -> WTG-10 -> WTG-11 [Not Required])
    makeSec('F2-S1', 'F-02', 'PSS-01', 'WTG-06', 'cond-panther-75', 'SC', [
      { lat: 23.356, lng: 69.255 },
      { lat: 23.360, lng: 69.259 },
    ]),
    makeSec('F2-S2', 'F-02', 'WTG-06', 'WTG-07', 'cond-dog-75', 'SC'),
    makeSec('F2-S3', 'F-02', 'WTG-07', 'WTG-08', 'cond-dog-75', 'SC'),
    makeSec('F2-S4', 'F-02', 'WTG-06', 'WTG-09', 'cond-dog-75', 'SC', [
      { lat: 23.366, lng: 69.272 },
    ]),
    makeSec('F2-S5', 'F-02', 'WTG-09', 'WTG-10', 'cond-dog-75', 'SC'),
    makeSec('F2-S6', 'F-02', 'WTG-10', 'WTG-11', 'cond-dog-75', 'SC'),

    // Feeder 3 (PSS -> WTG-12 -> WTG-13 -> WTG-14, branch WTG-12 -> WTG-15 -> WTG-16)
    makeSec('F3-S1', 'F-03', 'PSS-01', 'WTG-12', 'cond-panther-75', 'DC', [
      { lat: 23.347, lng: 69.254 },
      { lat: 23.344, lng: 69.259 },
    ]),
    makeSec('F3-S2', 'F-03', 'WTG-12', 'WTG-13', 'cond-dog-75', 'SC'),
    makeSec('F3-S3', 'F-03', 'WTG-13', 'WTG-14', 'cond-dog-75', 'SC'),
    makeSec('F3-S4', 'F-03', 'WTG-12', 'WTG-15', 'cond-dog-75', 'SC', [
      { lat: 23.341, lng: 69.274 },
    ]),
    makeSec('F3-S5', 'F-03', 'WTG-15', 'WTG-16', 'cond-dog-75', 'SC'),

    // Feeder 4 (PSS -> WTG-17 -> WTG-18 -> WTG-19)
    makeSec('F4-S1', 'F-04', 'PSS-01', 'WTG-17', 'cond-dog-75', 'SC', [
      { lat: 23.347, lng: 69.242 },
    ]),
    makeSec('F4-S2', 'F-04', 'WTG-17', 'WTG-18', 'cond-dog-75', 'SC'),
    makeSec('F4-S3', 'F-04', 'WTG-18', 'WTG-19', 'cond-dog-75', 'SC'),
  ];

  const referenceLayers = {
    boundaries: [
      {
        id: 'BND-01',
        name: 'Kutch Phase-II Lease Boundary',
        points: [
          { lat: 23.395, lng: 69.210 },
          { lat: 23.396, lng: 69.300 },
          { lat: 23.314, lng: 69.302 },
          { lat: 23.312, lng: 69.210 },
          { lat: 23.395, lng: 69.210 },
        ],
      },
    ],
    roads: [
      {
        id: 'RD-01',
        name: 'Main Spine Corridor Road',
        points: [
          { lat: 23.318, lng: 69.248 },
          { lat: 23.352, lng: 69.248 },
          { lat: 23.388, lng: 69.246 },
        ],
      },
      {
        id: 'RD-02',
        name: 'NW-SE Diagonal Haul Road',
        points: [
          { lat: 23.384, lng: 69.218 },
          { lat: 23.363, lng: 69.237 },
          { lat: 23.352, lng: 69.248 },
          { lat: 23.341, lng: 69.262 },
          { lat: 23.324, lng: 69.286 },
        ],
      },
      {
        id: 'RD-03',
        name: 'NE-SW Access Track',
        points: [
          { lat: 23.385, lng: 69.282 },
          { lat: 23.364, lng: 69.261 },
          { lat: 23.352, lng: 69.248 },
          { lat: 23.332, lng: 69.227 },
          { lat: 23.321, lng: 69.216 },
        ],
      },
    ],
    existingWtgs: [
      { id: 'EX-01', name: 'Existing WTG-A1', lat: 23.358, lng: 69.216 },
      { id: 'EX-02', name: 'Existing WTG-A2', lat: 23.348, lng: 69.215 },
    ],
  };

  return {
    config,
    wtgModels: structuredClone(DEFAULT_WTG_MODELS),
    conductors: structuredClone(DEFAULT_CONDUCTORS),
    wtgs,
    junctions: [],
    pss,
    ehv220: {
      enabled: true,
      evacuationMwOverride: null,
      voltageKv: 220,
      routeLengthKm: 16.4,
      bufferPct: 8,
      conductorName: 'ACSR Zebra (400 mm²)',
      resistanceOhmPerKm: 0.0846,
      referenceTempC: 75,
      tempCoeffPerC: 0.00403,
      ampacityA: 735,
      numCircuits: 1,
      powerFactor: 0.98,
      llfOverride: null,
    },
    feeders,
    sections,
    referenceLayers,
  };
}
