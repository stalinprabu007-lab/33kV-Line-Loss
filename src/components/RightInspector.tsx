import React, { useMemo, useState } from 'react';
import { CIRCUIT_CONFIG_MODELS } from '../data/catalog';
import { polylineLengthKm } from '../engine/geo';
import {
  CalculationSnapshot,
  CircuitConfigCode,
  ConductorRecord,
  Feeder,
  LineSection,
  ProjectConfig,
  PssStation,
  ReferenceLayers,
  SharedTowerArrangement,
  WtgModelRecord,
  WtgNode,
  WtgProjectOverride,
} from '../types/grid';
import { SelectionTarget } from './LeftNavigator';
import { AlertTriangle, CheckCircle2, Trash2, Unlink, Merge, Zap } from 'lucide-react';

interface RightInspectorProps {
  selection: SelectionTarget;
  config: ProjectConfig;
  wtgs: WtgNode[];
  wtgModels: WtgModelRecord[];
  conductors: ConductorRecord[];
  feeders: Feeder[];
  sections: LineSection[];
  referenceLayers: ReferenceLayers;
  pss: PssStation;
  calc: CalculationSnapshot;
  onUpdateSection: (sectionId: string, patch: Partial<LineSection>) => void;
  onDeleteSection: (sectionId: string) => void;
  onMergeAdjacentSection: (sectionId: string) => void;
  onOpenOtherConductorModal: (forSectionId: string) => void;
  onUpdateWtg: (wtgId: string, patch: Partial<WtgNode>) => void;
  onUpdateWtgOverride: (wtgId: string, override: WtgProjectOverride | undefined) => void;
  onReassignWtg: (wtgId: string, targetFeederId: string) => void;
  onDisconnectWtg: (wtgId: string) => void;
  onResetWtgCoords: (wtgId: string) => void;
  onUpdateFeeder: (feederId: string, patch: Partial<Feeder>) => void;
  onRequestDeleteFeeder: (feederId: string) => void;
  onUpdatePss: (patch: Partial<PssStation>) => void;
  onApplyProjectWtgModel: (modelId: string, applyToAllWtgs: boolean) => void;
  onConvertRoadToSection: (
    roadId: string,
    targetFeederId: string | 'NEW',
    conductorId: string,
    circuitConfig: CircuitConfigCode
  ) => void;
  onDeleteRoad: (roadId: string) => void;
  onJumpToValidation: () => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  selection,
  config,
  wtgs,
  wtgModels,
  conductors,
  feeders,
  sections,
  referenceLayers,
  pss,
  calc,
  onUpdateSection,
  onDeleteSection,
  onMergeAdjacentSection,
  onOpenOtherConductorModal,
  onUpdateWtg,
  onUpdateWtgOverride,
  onReassignWtg,
  onDisconnectWtg,
  onResetWtgCoords,
  onUpdateFeeder,
  onRequestDeleteFeeder,
  onUpdatePss,
  onApplyProjectWtgModel,
  onConvertRoadToSection,
  onDeleteRoad,
  onJumpToValidation,
}) => {
  const [roadTargetFeeder, setRoadTargetFeeder] = useState<string>('NEW');
  const [roadConductorId, setRoadConductorId] = useState<string>(config.network.defaultConductorId);
  const [roadCircuitCfg, setRoadCircuitCfg] = useState<CircuitConfigCode>(
    config.network.defaultCircuitConfig
  );
  const { totals } = calc;

  const selectedSection = useMemo(
    () =>
      selection?.type === 'section'
        ? sections.find((s) => s.id === selection.id)
        : undefined,
    [selection, sections]
  );
  const selectedSectionCalc = useMemo(
    () =>
      selection?.type === 'section'
        ? calc.sectionResults.find((s) => s.sectionId === selection.id)
        : undefined,
    [selection, calc.sectionResults]
  );

  const selectedWtg = useMemo(
    () => (selection?.type === 'wtg' ? wtgs.find((w) => w.id === selection.id) : undefined),
    [selection, wtgs]
  );
  const selectedWtgCalc = useMemo(
    () =>
      selection?.type === 'wtg'
        ? calc.wtgResults.find((w) => w.wtgId === selection.id)
        : undefined,
    [selection, calc.wtgResults]
  );

  const selectedFeeder = useMemo(
    () =>
      selection?.type === 'feeder'
        ? feeders.find((f) => f.id === selection.id)
        : undefined,
    [selection, feeders]
  );
  const selectedFeederCalc = useMemo(
    () =>
      selection?.type === 'feeder'
        ? calc.feederResults.find((f) => f.feederId === selection.id)
        : undefined,
    [selection, calc.feederResults]
  );

  const selectedRoad = useMemo(
    () =>
      selection?.type === 'road'
        ? referenceLayers.roads.find((r) => r.id === selection.id)
        : undefined,
    [selection, referenceLayers.roads]
  );

  const errorCount = calc.validationIssues.filter((i) => i.severity === 'error').length;
  const warningCount = calc.validationIssues.filter((i) => i.severity === 'warning').length;

  return (
    <aside
      aria-label="Properties and loss summary"
      className="w-76 bg-white border-l border-slate-200 flex flex-col shrink-0 h-full overflow-hidden"
    >
      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* SECTION INSPECTOR */}
        {selectedSection && selectedSectionCalc && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Section {selectedSection.id}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSectionCalc.fromLabel} → {selectedSectionCalc.toLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteSection(selectedSection.id)}
                title={`Delete section ${selectedSection.id}`}
                aria-label={`Delete section ${selectedSection.id}`}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Conductor & Configuration */}
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="sec-conductor"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Conductor Type
                </label>
                <select
                  id="sec-conductor"
                  value={selectedSection.conductorId}
                  onChange={(e) => {
                    if (e.target.value === '__other__') {
                      onOpenOtherConductorModal(selectedSection.id);
                    } else {
                      onUpdateSection(selectedSection.id, { conductorId: e.target.value });
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.referenceTempC}°C)
                    </option>
                  ))}
                  <option value="__other__">+ Other (Define Custom Conductor)...</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="sec-config"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Circuit Configuration
                </label>
                <select
                  id="sec-config"
                  value={selectedSection.circuitConfig}
                  onChange={(e) =>
                    onUpdateSection(selectedSection.id, {
                      circuitConfig: e.target.value as CircuitConfigCode,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
                >
                  {(['SC', 'DC', 'MCT3', 'MCT4'] as CircuitConfigCode[]).map((code) => (
                    <option key={code} value={code}>
                      {CIRCUIT_CONFIG_MODELS[code].name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {CIRCUIT_CONFIG_MODELS[selectedSection.circuitConfig].description}
                </p>
              </div>

              <div>
                <label
                  htmlFor="sec-shared-tower"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Tower / Corridor Arrangement
                </label>
                <select
                  id="sec-shared-tower"
                  value={selectedSection.sharedTowerArrangement ?? 'dedicated'}
                  onChange={(e) =>
                    onUpdateSection(selectedSection.id, {
                      sharedTowerArrangement: e.target.value as SharedTowerArrangement,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
                >
                  <option value="dedicated">Dedicated Feeder Tower</option>
                  <option value="shared_dc">Shared DC Tower (2 Feeders to PSS)</option>
                  <option value="shared_mct3">Shared MCT3 Tower (3 Feeders to PSS)</option>
                  <option value="shared_mct4">Shared MCT4 Tower (4 Feeders to PSS)</option>
                </select>
                {selectedSection.sharedTowerArrangement &&
                  selectedSection.sharedTowerArrangement !== 'dedicated' && (
                    <p className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded p-2 mt-1.5 leading-relaxed">
                      Carries 100% of this feeder&apos;s current on its assigned circuit while applying multi-circuit tower thermal grouping derating.
                    </p>
                  )}
              </div>

              {/* Length & Buffer */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="sec-measured-len"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Measured (km)
                  </label>
                  <input
                    id="sec-measured-len"
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={Number(selectedSection.measuredLengthKm.toFixed(4))}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val) && val > 0) {
                        onUpdateSection(selectedSection.id, { measuredLengthKm: val });
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sec-buffer-pct"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Buffer Override (%)
                  </label>
                  <input
                    id="sec-buffer-pct"
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    placeholder={`Default (${config.network.defaultBufferPct}%)`}
                    value={selectedSection.bufferOverridePct ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      onUpdateSection(selectedSection.id, {
                        bufferOverridePct: raw === '' ? null : parseFloat(raw),
                      });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">Measured Route</span>
                  <span className="font-mono text-slate-800">
                    {selectedSectionCalc.measuredLengthKm.toFixed(3)} km
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    Added Buffer ({selectedSectionCalc.bufferPct}%)
                  </span>
                  <span className="font-mono text-slate-800">
                    +{selectedSectionCalc.addedLengthKm.toFixed(3)} km
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold">
                  <span className="text-slate-800">Design Length</span>
                  <span className="font-mono text-sky-800">
                    {selectedSectionCalc.designLengthKm.toFixed(3)} km
                  </span>
                </div>
              </div>

              {/* Electrical Results Breakdown */}
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1.5 text-xs tabular-nums">
                <div className="text-[11px] font-semibold text-slate-700 pb-1 border-b border-slate-200">
                  Electrical Loading &amp; Loss
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Downstream Load</span>
                  <span className="font-mono text-slate-900">
                    {selectedSectionCalc.downstreamMw.toFixed(2)} MW ({selectedSectionCalc.downstreamWtgIds.length} WTGs)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Current (PF {config.electrical.powerFactor})</span>
                  <span className="font-mono text-slate-900">
                    {selectedSectionCalc.totalCurrentA.toFixed(1)} A
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Current / Circuit</span>
                  <span className="font-mono text-slate-900">
                    {selectedSectionCalc.perCircuitCurrentsA[0]?.toFixed(1) ?? '0.0'} A
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Conductor Loading</span>
                  <span
                    className={`font-mono font-semibold ${
                      selectedSectionCalc.overloaded ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {selectedSectionCalc.maxConductorLoadingPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    R ({selectedSectionCalc.appliedTempC}°C / ref {selectedSectionCalc.referenceTempC}°C)
                  </span>
                  <span className="font-mono text-slate-900">
                    {selectedSectionCalc.rAppliedOhmPerKm.toFixed(4)} Ω/km
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold">
                  <span className="text-slate-900">Section Power Loss</span>
                  <span className="font-mono text-sky-800">
                    {selectedSectionCalc.powerLossKw.toFixed(2)} kW ({selectedSectionCalc.lossPercent.toFixed(3)}%)
                  </span>
                </div>
              </div>

              {/* Section Status & Merge */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSection(selectedSection.id, {
                      status: selectedSection.status === 'active' ? 'not_required' : 'active',
                    })
                  }
                  className="flex-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  {selectedSection.status === 'active' ? 'Mark Not Required' : 'Restore Active'}
                </button>
                <button
                  type="button"
                  onClick={() => onMergeAdjacentSection(selectedSection.id)}
                  title="Merge with downstream single-child section"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  <Merge className="w-3.5 h-3.5" />
                  Merge
                </button>
              </div>
            </div>
          </div>
        )}

        {/* WTG INSPECTOR */}
        {selectedWtg && selectedWtgCalc && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{selectedWtg.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedWtg.status === 'not_required'
                    ? 'Not Required (Excluded from totals)'
                    : selectedWtg.feederId
                    ? `Assigned to ${selectedWtg.feederId}`
                    : 'Unassigned WTG'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateWtg(selectedWtg.id, {
                    status: selectedWtg.status === 'active' ? 'not_required' : 'active',
                  })
                }
                className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                  selectedWtg.status === 'not_required'
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {selectedWtg.status === 'not_required' ? 'Activate' : 'Not Required'}
              </button>
            </div>

            {/* WTG Model Selector */}
            <div>
              <label htmlFor="wtg-model-select" className="block text-xs font-medium text-slate-700 mb-1">
                WTG Model (Database)
              </label>
              <select
                id="wtg-model-select"
                value={selectedWtg.modelId}
                onChange={(e) => onUpdateWtg(selectedWtg.id, { modelId: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
              >
                {wtgModels
                  .filter((m) => m.active || m.id === selectedWtg.modelId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.manufacturer} {m.model} ({m.ratedMw} MW)
                    </option>
                  ))}
              </select>
            </div>

            {/* Coordinates & Original Coordinate Preservation */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1.5 text-xs">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-500">Current Coords</span>
                <span className="font-mono text-slate-900">
                  {selectedWtg.lat.toFixed(5)}, {selectedWtg.lng.toFixed(5)}
                </span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-500">Original Imported</span>
                <span className="font-mono text-slate-600">
                  {selectedWtg.originalLat.toFixed(5)}, {selectedWtg.originalLng.toFixed(5)}
                </span>
              </div>
              {(selectedWtg.lat !== selectedWtg.originalLat ||
                selectedWtg.lng !== selectedWtg.originalLng) && (
                <button
                  type="button"
                  onClick={() => onResetWtgCoords(selectedWtg.id)}
                  className="text-[11px] font-medium text-sky-700 hover:underline cursor-pointer"
                >
                  Restore original imported coordinates
                </button>
              )}
            </div>

            {/* Feeder Assignment Controls */}
            <div className="space-y-2">
              <label htmlFor="wtg-reassign-fdr" className="block text-xs font-medium text-slate-700">
                Reassign Feeder
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="wtg-reassign-fdr"
                  value={selectedWtg.feederId ?? ''}
                  onChange={(e) => {
                    if (e.target.value) onReassignWtg(selectedWtg.id, e.target.value);
                  }}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="" disabled>
                    Select target feeder...
                  </option>
                  {feeders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                {selectedWtg.feederId && (
                  <button
                    type="button"
                    onClick={() => onDisconnectWtg(selectedWtg.id)}
                    title="Disconnect WTG from feeder"
                    aria-label="Disconnect WTG from feeder"
                    className="p-1.5 border border-slate-300 rounded-md text-slate-600 hover:text-red-600 hover:border-red-300 cursor-pointer"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Project-Specific WTG Overrides */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Project-Specific Overrides
                </span>
                {selectedWtgCalc.hasOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdateWtgOverride(selectedWtg.id, undefined)}
                    className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                  >
                    Clear overrides
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="wtg-ov-iron" className="block text-[11px] text-slate-600 mb-0.5">
                    Iron Loss (kW)
                  </label>
                  <input
                    id="wtg-ov-iron"
                    type="number"
                    step="0.1"
                    placeholder={String(
                      wtgModels.find((m) => m.id === selectedWtg.modelId)?.ironLossKw ?? ''
                    )}
                    value={selectedWtg.override?.ironLossKw ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      onUpdateWtgOverride(selectedWtg.id, {
                        ...selectedWtg.override,
                        ironLossKw: val === '' ? undefined : parseFloat(val),
                      });
                    }}
                    className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label htmlFor="wtg-ov-cu" className="block text-[11px] text-slate-600 mb-0.5">
                    Copper Loss (kW)
                  </label>
                  <input
                    id="wtg-ov-cu"
                    type="number"
                    step="0.1"
                    placeholder={String(
                      wtgModels.find((m) => m.id === selectedWtg.modelId)?.copperLossKw ?? ''
                    )}
                    value={selectedWtg.override?.copperLossKw ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      onUpdateWtgOverride(selectedWtg.id, {
                        ...selectedWtg.override,
                        copperLossKw: val === '' ? undefined : parseFloat(val),
                      });
                    }}
                    className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                  />
                </div>
              </div>
            </div>

            {/* Unit Transformer Loss Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1 text-xs tabular-nums">
              <div className="text-[11px] font-semibold text-slate-700 pb-1 border-b border-slate-200">
                Unit Transformer Losses
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tx Rating / Loading</span>
                <span className="font-mono text-slate-900">
                  {selectedWtgCalc.txRatingMva.toFixed(2)} MVA · {(selectedWtgCalc.txLoadingPu * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Iron (No-Load)</span>
                <span className="font-mono text-slate-900">{selectedWtgCalc.ironLossKw.toFixed(2)} kW</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Copper (at Loading)</span>
                <span className="font-mono text-slate-900">
                  {selectedWtgCalc.copperLossAtLoadingKw.toFixed(2)} kW
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold">
                <span className="text-slate-900">Total WTG Loss</span>
                <span className="font-mono text-sky-800">
                  {selectedWtgCalc.totalPowerLossKw.toFixed(2)} kW
                </span>
              </div>
            </div>
          </div>
        )}

        {/* FEEDER INSPECTOR */}
        {selectedFeeder && selectedFeederCalc && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{selectedFeeder.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedFeeder.status === 'not_required'
                    ? 'Not Required (Excluded from active totals)'
                    : selectedFeederCalc.connectedToPss
                    ? 'Connected to PSS'
                    : 'Not connected to PSS'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRequestDeleteFeeder(selectedFeeder.id)}
                title={`Delete ${selectedFeeder.name}`}
                aria-label={`Delete ${selectedFeeder.name}`}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="fdr-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Feeder Name
                </label>
                <input
                  id="fdr-name"
                  type="text"
                  value={selectedFeeder.name}
                  onChange={(e) => onUpdateFeeder(selectedFeeder.id, { name: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label htmlFor="fdr-buf" className="block text-xs font-medium text-slate-700 mb-1">
                  Feeder Buffer Override (%)
                </label>
                <input
                  id="fdr-buf"
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  placeholder={`Project default (${config.network.defaultBufferPct}%)`}
                  value={selectedFeeder.bufferOverridePct ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    onUpdateFeeder(selectedFeeder.id, {
                      bufferOverridePct: raw === '' ? null : parseFloat(raw),
                    });
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateFeeder(selectedFeeder.id, {
                    status: selectedFeeder.status === 'active' ? 'not_required' : 'active',
                  })
                }
                className="w-full px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 text-slate-800 cursor-pointer"
              >
                {selectedFeeder.status === 'active'
                  ? 'Mark Feeder Not Required'
                  : 'Restore Feeder Active'}
              </button>

              {selectedFeeder.routingNote && (
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded p-2 leading-relaxed">
                  {selectedFeeder.routingNote}
                </p>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">Active WTGs</span>
                  <span className="font-mono text-slate-900">{selectedFeederCalc.activeWtgCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Connected Capacity</span>
                  <span className="font-mono text-slate-900">
                    {selectedFeederCalc.totalCapacityMw.toFixed(2)} MW
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Measured / Design</span>
                  <span className="font-mono text-slate-900">
                    {selectedFeederCalc.totalMeasuredLengthKm.toFixed(2)} /{' '}
                    {selectedFeederCalc.totalDesignLengthKm.toFixed(2)} km
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Max Current</span>
                  <span className="font-mono text-slate-900">
                    {selectedFeederCalc.maxCurrentA.toFixed(1)} A
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold">
                  <span className="text-slate-900">33 kV Feeder Loss</span>
                  <span className="font-mono text-sky-800">
                    {selectedFeederCalc.totalPowerLossKw.toFixed(2)} kW ({selectedFeederCalc.lossPercent.toFixed(3)}%)
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PSS INSPECTOR */}
        {selection?.type === 'pss' && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">{pss.name}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {pss.lat.toFixed(5)}°, {pss.lng.toFixed(5)}° · {pss.voltageRatio}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="pss-qty" className="block text-xs font-medium text-slate-700 mb-1">
                  Transformers
                </label>
                <input
                  id="pss-qty"
                  type="number"
                  min="1"
                  max="6"
                  value={pss.numTransformers}
                  onChange={(e) =>
                    onUpdatePss({ numTransformers: Math.max(1, parseInt(e.target.value, 10) || 1) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-mva" className="block text-xs font-medium text-slate-700 mb-1">
                  Rating (MVA)
                </label>
                <input
                  id="pss-mva"
                  type="number"
                  step="5"
                  min="5"
                  value={pss.txRatingMva}
                  onChange={(e) =>
                    onUpdatePss({ txRatingMva: Math.max(5, parseFloat(e.target.value) || 50) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Incoming Collector</span>
                <span className="font-mono text-slate-900">
                  {calc.pssResult.incomingCollectorMw.toFixed(2)} MW
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tx Loading</span>
                <span className="font-mono text-slate-900">
                  {calc.pssResult.loadingPct.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Iron + Copper + Aux</span>
                <span className="font-mono text-slate-900">
                  {calc.pssResult.ironLossKw.toFixed(1)} + {calc.pssResult.copperLossKw.toFixed(1)} +{' '}
                  {calc.pssResult.auxLossKw.toFixed(1)} kW
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold">
                <span className="text-slate-900">Total PSS Loss</span>
                <span className="font-mono text-sky-800">
                  {calc.pssResult.totalPowerLossKw.toFixed(2)} kW ({calc.pssResult.lossPercent.toFixed(3)}%)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* IMPORTED NORMAL LINE / ROAD INSPECTOR (Convert to 33 kV Conductor Section) */}
        {selectedRoad && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{selectedRoad.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Imported Line / Road ({selectedRoad.id}) · {selectedRoad.points.length} vertices
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteRoad(selectedRoad.id)}
                title={`Delete line ${selectedRoad.name}`}
                aria-label={`Delete line ${selectedRoad.name}`}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Measured Line Length</span>
                <span className="font-mono font-semibold text-slate-900">
                  {polylineLengthKm(selectedRoad.points).toFixed(3)} km
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Layer</span>
                <span className="text-slate-700">Normal Line / Access Road</span>
              </div>
            </div>

            <div className="bg-sky-50/60 border border-sky-200 rounded-md p-3 space-y-3">
              <div className="text-xs font-semibold text-sky-900">
                Convert Normal Line to 33 kV Line Section
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Treat this imported polyline as an active 33 kV overhead line section, snap its ends to nearby PSS/WTGs, and assign a conductor.
              </p>

              <div>
                <label htmlFor="road-cvt-feeder" className="block text-xs font-medium text-slate-700 mb-1">
                  Assign to Feeder
                </label>
                <select
                  id="road-cvt-feeder"
                  value={
                    roadTargetFeeder === 'NEW' || feeders.some((f) => f.id === roadTargetFeeder)
                      ? roadTargetFeeder
                      : 'NEW'
                  }
                  onChange={(e) => setRoadTargetFeeder(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="NEW">+ Create New Feeder</option>
                  {feeders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="road-cvt-cond" className="block text-xs font-medium text-slate-700 mb-1">
                  Conductor Type
                </label>
                <select
                  id="road-cvt-cond"
                  value={roadConductorId}
                  onChange={(e) => setRoadConductorId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.referenceTempC}°C)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="road-cvt-cfg" className="block text-xs font-medium text-slate-700 mb-1">
                  Circuit Configuration
                </label>
                <select
                  id="road-cvt-cfg"
                  value={roadCircuitCfg}
                  onChange={(e) => setRoadCircuitCfg(e.target.value as CircuitConfigCode)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="SC">Single Circuit (SC)</option>
                  <option value="DC">Double Circuit (DC)</option>
                  <option value="MCT3">MCT3 (3-Circuit)</option>
                  <option value="MCT4">MCT4 (4-Circuit)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  onConvertRoadToSection(
                    selectedRoad.id,
                    roadTargetFeeder === 'NEW' || feeders.some((f) => f.id === roadTargetFeeder)
                      ? roadTargetFeeder
                      : 'NEW',
                    roadConductorId,
                    roadCircuitCfg
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                Convert to 33 kV Line Section
              </button>
            </div>
          </div>
        )}

        {/* DEFAULT PROJECT LOSS OVERVIEW */}
        {!selection && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Project Loss Summary</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {config.electrical.nominalVoltageKv} kV · PF {config.electrical.powerFactor} ·{' '}
                {config.calculation.targetConductorTempC}°C
              </p>
            </div>

            <div>
              <label htmlFor="insp-proj-wtg-model" className="block text-xs font-medium text-slate-700 mb-1">
                Project WTG Model (All WTGs)
              </label>
              <select
                id="insp-proj-wtg-model"
                value={config.details.projectWtgModelId}
                onChange={(e) => onApplyProjectWtgModel(e.target.value, true)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
              >
                {wtgModels
                  .filter((m) => m.active || m.id === config.details.projectWtgModelId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.manufacturer} {m.model} ({m.ratedMw} MW)
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">Connected Capacity</span>
                <span className="font-mono font-semibold text-slate-900">
                  {totals.connectedActiveMw.toFixed(2)} / {totals.totalInstalledMw.toFixed(2)} MW
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">Active / Not Required WTGs</span>
                <span className="font-mono text-slate-900">
                  {totals.activeWtgCount} active · {totals.notRequiredWtgCount} NR
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">WTG Unit Tx Loss</span>
                <span className="font-mono text-slate-900">
                  {totals.wtgTxAndInternalLossKw.toFixed(1)} kW
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">33 kV Overhead Network</span>
                <span className="font-mono font-semibold text-sky-800">
                  {totals.collector33kVLossKw.toFixed(1)} kW ({totals.collector33kVLossPct.toFixed(2)}%)
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">PSS Step-Up Tx</span>
                <span className="font-mono text-slate-900">
                  {totals.pssLossKw.toFixed(1)} kW ({totals.pssLossPct.toFixed(2)}%)
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">220 kV EHV Line (Separate)</span>
                <span className="font-mono text-slate-900">
                  {totals.ehv220LossKw.toFixed(1)} kW ({totals.ehv220LossPct.toFixed(2)}%)
                </span>
              </div>
              <div className="flex justify-between pt-2 font-bold text-slate-900">
                <span>Total Losses</span>
                <span className="font-mono text-sky-800">
                  {totals.overallLossKw.toFixed(1)} kW · {totals.overallLossMwh.toFixed(0)} MWh/yr
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Click any WTG, 33 kV line section, imported road/normal line, feeder, or PSS on the map to inspect or configure conductors.
            </p>
          </div>
        )}
      </div>

      {/* Fixed Bottom Validation Status Strip */}
      <div className="border-t border-slate-200 p-3 bg-slate-50 shrink-0">
        <button
          type="button"
          onClick={onJumpToValidation}
          className="w-full flex items-center justify-between text-xs font-medium text-slate-800 hover:text-sky-800 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            {errorCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
            ) : warningCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            )}
            <span>Engineering Checks</span>
          </span>
          <span className="font-mono tabular-nums text-[11px] text-slate-600">
            {errorCount} err · {warningCount} warn
          </span>
        </button>
      </div>
    </aside>
  );
};
