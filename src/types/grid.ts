export type CircuitConfigCode = 'SC' | 'DC' | 'MCT3' | 'MCT4';

export type TempReferenceC = 45 | 75 | 95;

export type LlfMethod = 'workbook_formula' | 'direct_llf';

export type CircuitSharingMode = 'equal_parallel' | 'config_model';

export type AssetStatus = 'active' | 'not_required';

export type MapToolMode =
  | 'select'
  | 'draw_line'
  | 'add_vertex'
  | 'move_vertex'
  | 'delete_vertex'
  | 'split_section'
  | 'measure';

export type MapBasemapMode =
  | 'google_hybrid'
  | 'google_sat'
  | 'google_terrain'
  | 'google_streets'
  | 'osm'
  | 'cad_grid';

export type FeederZoneShapeMode =
  | 'off'
  | 'polygon_hull'
  | 'rounded_zone'
  | 'corridor_envelope';

export type WtgMarkerShape = 'circle' | 'turbine' | 'triangle';

export type CorridorMergeMode = 'independent' | 'merge_dc' | 'merge_mct4';

export type FeederConductorPreset =
  | 'auto_thresholds'
  | 'force_dog'
  | 'force_panther'
  | 'force_dc_panther';

export type SharedTowerArrangement =
  | 'dedicated'
  | 'shared_dc'
  | 'shared_mct3'
  | 'shared_mct4';

export type AppViewTab = 'workspace' | 'setup' | 'databases' | 'reports';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface ProjectDetails {
  name: string;
  location: string;
  state: string;
  developerClient: string;
  designRevision: string;
  projectWtgModelId: string;
}

export interface ElectricalSettings {
  nominalVoltageKv: number;
  powerFactor: number;
  frequencyHz: 50 | 60;
  phaseCount: 3;
}

export interface EnergySettings {
  plfPercent: number;
  annualOperatingHours: number;
  llfMethod: LlfMethod;
  directLlf: number;
}

export interface NetworkSettings {
  maxFeederCount: number;
  maxFeederMw: number;
  maxFeederCurrentA: number;
  maxWtgsPerFeeder: number;
  defaultConductorId: string;
  defaultCircuitConfig: CircuitConfigCode;
  defaultBufferPct: number;
  dogMaxMw: number;
  pantherMaxMw: number;
  lightConductorId: string;
  heavyConductorId: string;
  corridorMergeMode: CorridorMergeMode;
  perFeederConductorPreset: FeederConductorPreset;
}

export interface CalculationSettings {
  targetConductorTempC: TempReferenceC;
  applyTempCorrection: boolean;
  circuitSharingMode: CircuitSharingMode;
  roundingDecimals: number;
}

export interface ProjectConfig {
  details: ProjectDetails;
  electrical: ElectricalSettings;
  energy: EnergySettings;
  network: NetworkSettings;
  calculation: CalculationSettings;
}

export interface WtgInternalCableSection {
  material: string;
  sizeMm2: number;
  parallelRuns: number;
  lengthM: number;
  acResistanceOhmPerKm: number;
}

export interface WtgModelRecord {
  id: string;
  manufacturer: string;
  model: string;
  ratedMw: number;
  generatorVoltageKv: number;
  frequencyHz: 50 | 60;
  revision: string;
  unitTxRatingMva: number;
  unitTxQty: number;
  ironLossKw: number;
  copperLossKw: number;
  impedancePct: number;
  txLoadingBasis: 'rated_mw' | 'rated_mva';
  auxConsumptionKw: number;
  includeAuxInBoundary: boolean;
  internalLvCable?: WtgInternalCableSection;
  internalLvLossKw: number;
  includeInternalLvInBoundary: boolean;
  source: string;
  effectiveDate: string;
  remarks: string;
  isManufacturerSupplied: boolean;
  active: boolean;
}

export interface WtgProjectOverride {
  ratedMw?: number;
  ironLossKw?: number;
  copperLossKw?: number;
  auxConsumptionKw?: number;
  includeAuxInBoundary?: boolean;
  internalLvLossKw?: number;
  overrideReason?: string;
}

export interface ConductorRecord {
  id: string;
  name: string;
  shortCode: string;
  material: string;
  areaMm2: number;
  acResistanceOhmPerKm: number;
  referenceTempC: TempReferenceC;
  tempCoeffPerC: number;
  ampacityA: number;
  reactanceOhmPerKm: number;
  source: string;
  remarks: string;
  isCustom: boolean;
}

export interface CircuitConfigModel {
  code: CircuitConfigCode;
  name: string;
  circuitCount: number;
  thermalDeratingFactor: number;
  defaultShares: number[];
  description: string;
}

export interface WtgNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  originalLat: number;
  originalLng: number;
  modelId: string;
  status: AssetStatus;
  feederId: string | null;
  selected: boolean;
  override?: WtgProjectOverride;
}

export interface PssStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  numTransformers: number;
  txRatingMva: number;
  voltageRatio: string;
  ironLossKwPerTx: number;
  copperLossKwPerTx: number;
  impedancePct: number;
  auxConsumptionKw: number;
  manualLoadingPct: number | null;
}

export interface Ehv220Line {
  enabled: boolean;
  evacuationMwOverride: number | null;
  voltageKv: number;
  routeLengthKm: number;
  bufferPct: number;
  conductorName: string;
  resistanceOhmPerKm: number;
  referenceTempC: TempReferenceC;
  tempCoeffPerC: number;
  ampacityA: number;
  numCircuits: number;
  powerFactor: number;
  llfOverride: number | null;
}

export interface Feeder {
  id: string;
  name: string;
  color: string;
  status: AssetStatus;
  pssId: string;
  bufferOverridePct: number | null;
  routingNote?: string;
}

export interface LineSection {
  id: string;
  feederId: string;
  fromNodeId: string; // 'PSS-01' or WTG id or Junction id
  toNodeId: string;   // WTG id or Junction id
  vertices: GeoPoint[]; // Ordered coordinates from fromNodeId -> toNodeId
  measuredLengthKm: number;
  bufferOverridePct: number | null;
  conductorId: string;
  circuitConfig: CircuitConfigCode;
  customShares?: number[];
  sharedTowerArrangement?: SharedTowerArrangement;
  sharedCorridorId?: string;
  status: AssetStatus;
}

export interface JunctionNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  feederId: string;
}

export interface ReferenceLayers {
  boundaries: { id: string; name: string; points: GeoPoint[] }[];
  roads: { id: string; name: string; points: GeoPoint[] }[];
  existingWtgs: { id: string; name: string; lat: number; lng: number }[];
}

export interface LayerVisibility {
  wtgs: boolean;
  feeders: boolean;
  feederZones: boolean;
  pss: boolean;
  boundaries: boolean;
  roads: boolean;
  existingWtgs: boolean;
  labels: boolean;
  sectionMetrics: boolean;
}

export interface MapLayerStyleConfig {
  feederZoneShape: FeederZoneShapeMode;
  feederZoneOpacity: number;
  wtgMarkerShape: WtgMarkerShape;
  hiddenFeederIds: string[];
}

export interface ProjectDataSnapshot {
  config: ProjectConfig;
  wtgModels: WtgModelRecord[];
  conductors: ConductorRecord[];
  wtgs: WtgNode[];
  junctions: JunctionNode[];
  pss: PssStation;
  ehv220: Ehv220Line;
  feeders: Feeder[];
  sections: LineSection[];
  referenceLayers: ReferenceLayers;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  actionType: string;
  affectedObject: string;
  summary: string;
  snapshot: ProjectDataSnapshot;
}

// Calculation Output Types

export interface WtgCalculationResult {
  wtgId: string;
  wtgName: string;
  modelName: string;
  status: AssetStatus;
  feederId: string | null;
  ratedMw: number;
  hasOverride: boolean;
  txRatingMva: number;
  txLoadingPu: number;
  ironLossKw: number;
  copperLossRatedKw: number;
  copperLossAtLoadingKw: number;
  auxLossKw: number;
  internalLvLossKw: number;
  totalPowerLossKw: number;
  annualEnergyLossMwh: number;
}

export interface SectionCalculationResult {
  sectionId: string;
  feederId: string;
  feederName: string;
  fromNodeId: string;
  toNodeId: string;
  fromLabel: string;
  toLabel: string;
  status: AssetStatus;
  connectedToPss: boolean;
  inLoop: boolean;
  downstreamWtgIds: string[];
  downstreamMw: number;
  totalCurrentA: number;
  perCircuitCurrentsA: number[];
  effectiveAmpacityPerCircuitA: number;
  maxConductorLoadingPct: number;
  overloaded: boolean;
  conductorId: string;
  conductorName: string;
  circuitConfig: CircuitConfigCode;
  referenceTempC: TempReferenceC;
  appliedTempC: number;
  rRefOhmPerKm: number;
  rAppliedOhmPerKm: number;
  measuredLengthKm: number;
  bufferPct: number;
  addedLengthKm: number;
  designLengthKm: number;
  powerLossKw: number;
  lossPercent: number;
  annualEnergyLossMwh: number;
}

export interface FeederCalculationResult {
  feederId: string;
  feederName: string;
  color: string;
  status: AssetStatus;
  connectedToPss: boolean;
  connectedWtgIds: string[];
  activeWtgCount: number;
  totalCapacityMw: number;
  sectionCount: number;
  totalMeasuredLengthKm: number;
  totalDesignLengthKm: number;
  maxCurrentA: number;
  maxLoadingPct: number;
  totalPowerLossKw: number;
  lossPercent: number;
  annualEnergyLossMwh: number;
  exceedsMwLimit: boolean;
  exceedsCurrentLimit: boolean;
  exceedsWtgCountLimit: boolean;
}

export interface PssCalculationResult {
  numTransformers: number;
  totalRatingMva: number;
  incomingCollectorMw: number;
  loadingPu: number;
  loadingPct: number;
  ironLossKw: number;
  copperLossKw: number;
  auxLossKw: number;
  totalPowerLossKw: number;
  lossPercent: number;
  annualEnergyLossMwh: number;
}

export interface EhvCalculationResult {
  enabled: boolean;
  evacuationMw: number;
  voltageKv: number;
  numCircuits: number;
  currentTotalA: number;
  currentPerCircuitA: number;
  conductorLoadingPct: number;
  overloaded: boolean;
  rRefOhmPerKm: number;
  rAppliedOhmPerKm: number;
  measuredLengthKm: number;
  designLengthKm: number;
  powerLossKw: number;
  lossPercent: number;
  annualEnergyLossMwh: number;
}

export type ValidationSeverity = 'error' | 'warning' | 'info';

export type ValidationArea =
  | 'WTG data'
  | 'Network connectivity'
  | 'Feeder loading'
  | 'Conductor'
  | 'Length'
  | 'Calculation'
  | 'Loss boundary';

export interface ValidationIssue {
  id: string;
  area: ValidationArea;
  severity: ValidationSeverity;
  objectId?: string;
  message: string;
}

export interface ProjectTotalsResult {
  activeWtgCount: number;
  notRequiredWtgCount: number;
  unassignedActiveWtgCount: number;
  totalInstalledMw: number;
  connectedActiveMw: number;
  grossAnnualGenerationMwh: number;
  llfUsed: number;
  llfFormulaLabel: string;
  wtgTxAndInternalLossKw: number;
  wtgTxAndInternalLossMwh: number;
  collector33kVLossKw: number;
  collector33kVLossMwh: number;
  collector33kVLossPct: number;
  pssLossKw: number;
  pssLossMwh: number;
  pssLossPct: number;
  ehv220LossKw: number;
  ehv220LossMwh: number;
  ehv220LossPct: number;
  overallLossKw: number;
  overallLossMwh: number;
  overallLossPct: number;
}

export interface CalculationSnapshot {
  timestamp: string;
  formulaVersion: string;
  wtgResults: WtgCalculationResult[];
  sectionResults: SectionCalculationResult[];
  feederResults: FeederCalculationResult[];
  pssResult: PssCalculationResult;
  ehvResult: EhvCalculationResult;
  totals: ProjectTotalsResult;
  validationIssues: ValidationIssue[];
}
