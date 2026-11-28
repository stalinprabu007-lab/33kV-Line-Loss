import React, { useState } from 'react';
import {
  CircuitConfigCode,
  ConductorRecord,
  CorridorMergeMode,
  FeederConductorPreset,
  GeoPoint,
  HistoryEntry,
  ProjectConfig,
  TempReferenceC,
  WtgModelRecord,
} from '../types/grid';
import { AutoDesignOptions } from '../engine/autoDesign';
import {
  KmlLineImportMode,
  KmzImportResult,
  parseKmlText,
  parseKmzOrKmlFile,
} from '../engine/kmz';
import { X } from 'lucide-react';

interface AutoDesignModalProps {
  config: ProjectConfig;
  conductors: ConductorRecord[];
  selectedWtgCount: number;
  initialScope?: AutoDesignOptions['targetScope'];
  onClose: () => void;
  onRun: (options: AutoDesignOptions) => void;
}

export const AutoDesignModal: React.FC<AutoDesignModalProps> = ({
  config,
  conductors,
  selectedWtgCount,
  initialScope,
  onClose,
  onRun,
}) => {
  const [options, setOptions] = useState<AutoDesignOptions>({
    targetScope:
      initialScope && (initialScope !== 'selected_only' || selectedWtgCount > 0)
        ? initialScope
        : selectedWtgCount > 0
        ? 'selected_only'
        : 'all_active',
    maxFeederMw: config.network.maxFeederMw,
    maxFeederCurrentA: config.network.maxFeederCurrentA,
    maxWtgsPerFeeder: config.network.maxWtgsPerFeeder,
    conductorRule: config.network.perFeederConductorPreset,
    dogMaxMw: config.network.dogMaxMw,
    pantherMaxMw: config.network.pantherMaxMw,
    lightConductorId: config.network.lightConductorId,
    heavyConductorId: config.network.heavyConductorId,
    defaultCircuitConfig: config.network.defaultCircuitConfig,
    corridorMergeMode: config.network.corridorMergeMode,
    useRoadGuidance: true,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-design-title"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl shadow-xl max-h-[92vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="auto-design-title" className="text-sm font-bold text-slate-900">
            Automatic Tentative Feeder Design
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          <p className="text-slate-600 leading-relaxed">
            Groups active WTGs into radial feeders around PSS while excluding WTGs marked{' '}
            <strong>Not Required</strong>. Configure conductor MW capacity bands and shared corridor merging into PSS.
          </p>

          <div>
            <label htmlFor="ad-scope" className="block font-medium text-slate-700 mb-1">
              Target WTGs
            </label>
            <select
              id="ad-scope"
              value={options.targetScope}
              onChange={(e) =>
                setOptions({
                  ...options,
                  targetScope: e.target.value as AutoDesignOptions['targetScope'],
                })
              }
              className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="all_active">All Active WTGs (Replace Existing Feeders)</option>
              <option value="unassigned_only">Unassigned Active WTGs Only</option>
              <option value="selected_only" disabled={selectedWtgCount === 0}>
                Checked WTGs Only ({selectedWtgCount} selected)
              </option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ad-mw" className="block font-medium text-slate-700 mb-1">
                Max Feeder MW
              </label>
              <input
                id="ad-mw"
                type="number"
                value={options.maxFeederMw}
                onChange={(e) =>
                  setOptions({ ...options, maxFeederMw: parseFloat(e.target.value) || 28 })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="ad-cur" className="block font-medium text-slate-700 mb-1">
                Max Current (A)
              </label>
              <input
                id="ad-cur"
                type="number"
                value={options.maxFeederCurrentA}
                onChange={(e) =>
                  setOptions({ ...options, maxFeederCurrentA: parseFloat(e.target.value) || 550 })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="ad-cnt" className="block font-medium text-slate-700 mb-1">
                Max WTGs / Feeder
              </label>
              <input
                id="ad-cnt"
                type="number"
                value={options.maxWtgsPerFeeder}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    maxWtgsPerFeeder: Math.max(1, parseInt(e.target.value, 10) || 8),
                  })
                }
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {/* Conductor Selection & MW Capacity Presets */}
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">
                Per-Feeder Conductor &amp; MW Capacity Band
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setOptions((o) => ({
                      ...o,
                      conductorRule: 'auto_thresholds',
                      dogMaxMw: 15,
                      pantherMaxMw: 30,
                      maxFeederMw: 30,
                    }))
                  }
                  className="px-2 py-0.5 text-[11px] bg-white border border-slate-300 hover:border-sky-400 hover:text-sky-800 rounded cursor-pointer"
                >
                  10–15 Dog / 15–30 Panther
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOptions((o) => ({
                      ...o,
                      conductorRule: 'auto_thresholds',
                      dogMaxMw: 10,
                      pantherMaxMw: 25,
                      maxFeederMw: 28,
                    }))
                  }
                  className="px-2 py-0.5 text-[11px] bg-white border border-slate-300 hover:border-sky-400 hover:text-sky-800 rounded cursor-pointer"
                >
                  10–25 MW Panther
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="ad-cond-rule" className="block font-medium text-slate-700 mb-1">
                Conductor Selection Mode
              </label>
              <select
                id="ad-cond-rule"
                value={options.conductorRule}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    conductorRule: e.target.value as FeederConductorPreset,
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="auto_thresholds">
                  Auto by MW Capacity (Dog &rarr; Panther &rarr; DC Panther)
                </option>
                <option value="force_dog">Select Dog (SC) for All Sections</option>
                <option value="force_panther">Select Panther (SC) for All Sections</option>
                <option value="force_dc_panther">Select DC Panther for All Sections</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ad-dog-max" className="block font-medium text-slate-700 mb-1">
                  Dog Max Capacity (MW)
                </label>
                <input
                  id="ad-dog-max"
                  type="number"
                  step="0.5"
                  min="1"
                  value={options.dogMaxMw}
                  onChange={(e) =>
                    setOptions({ ...options, dogMaxMw: parseFloat(e.target.value) || 14 })
                  }
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ad-panther-max" className="block font-medium text-slate-700 mb-1">
                  Panther Max Capacity (MW)
                </label>
                <input
                  id="ad-panther-max"
                  type="number"
                  step="0.5"
                  min="1"
                  value={options.pantherMaxMw}
                  onChange={(e) =>
                    setOptions({ ...options, pantherMaxMw: parseFloat(e.target.value) || 25 })
                  }
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ad-light-cond" className="block font-medium text-slate-700 mb-1">
                  Light Conductor (&le; {options.dogMaxMw} MW)
                </label>
                <select
                  id="ad-light-cond"
                  value={options.lightConductorId}
                  onChange={(e) =>
                    setOptions({ ...options, lightConductorId: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortCode} ({c.referenceTempC}°C)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ad-heavy-cond" className="block font-medium text-slate-700 mb-1">
                  Heavy Conductor (&gt; {options.dogMaxMw} MW)
                </label>
                <select
                  id="ad-heavy-cond"
                  value={options.heavyConductorId}
                  onChange={(e) =>
                    setOptions({ ...options, heavyConductorId: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortCode} ({c.referenceTempC}°C)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* PSS Corridor Merging & Road Guidance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label htmlFor="ad-merge-mode" className="block font-medium text-slate-700 mb-1">
                PSS Trunk / Corridor Merging
              </label>
              <select
                id="ad-merge-mode"
                value={options.corridorMergeMode}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    corridorMergeMode: e.target.value as CorridorMergeMode,
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="independent">Independent Feeders to PSS</option>
                <option value="merge_dc">Connect 2 Feeders via DC Panther to PSS</option>
                <option value="merge_mct4">Connect &amp; Merge up to 4 Feeders via MCT3/MCT4</option>
              </select>
            </div>
            <label className="flex items-center gap-2 py-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={options.useRoadGuidance}
                onChange={(e) =>
                  setOptions({ ...options, useRoadGuidance: e.target.checked })
                }
                className="rounded border-slate-300 text-sky-700"
              />
              <span>Guide bends toward imported roads</span>
            </label>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onRun(options)}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
          >
            Generate Tentative Feeders
          </button>
        </div>
      </div>
    </div>
  );
};

interface KmzImportModalProps {
  defaultModelId: string;
  defaultConductorId: string;
  defaultCircuitConfig: CircuitConfigCode;
  fallbackPss: GeoPoint;
  wtgModels: WtgModelRecord[];
  conductors: ConductorRecord[];
  onClose: () => void;
  onApplyImport: (
    result: KmzImportResult,
    mode: 'replace' | 'merge',
    selectedModelId: string
  ) => void;
}

export const KmzImportModal: React.FC<KmzImportModalProps> = ({
  defaultModelId,
  defaultConductorId,
  defaultCircuitConfig,
  fallbackPss,
  wtgModels,
  conductors,
  onClose,
  onApplyImport,
}) => {
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [lineImportMode, setLineImportMode] = useState<KmlLineImportMode>('auto');
  const [selectedModelId, setSelectedModelId] = useState<string>(defaultModelId);
  const [selectedConductorId, setSelectedConductorId] = useState<string>(defaultConductorId);
  const [selectedCircuitConfig, setSelectedCircuitConfig] =
    useState<CircuitConfigCode>(defaultCircuitConfig);
  const [parsed, setParsed] = useState<KmzImportResult | null>(null);
  const [loading, setLoading] = useState(false);

  const reparseIfLoaded = (
    rawKml: string | undefined,
    modelId: string,
    lineMode: KmlLineImportMode,
    condId: string,
    cfg: CircuitConfigCode
  ) => {
    if (!rawKml) return;
    setParsed(
      parseKmlText(rawKml, modelId, {
        lineImportMode: lineMode,
        defaultConductorId: condId,
        defaultCircuitConfig: cfg,
        fallbackPss,
      })
    );
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const res = await parseKmzOrKmlFile(file, selectedModelId, {
        lineImportMode,
        defaultConductorId: selectedConductorId,
        defaultCircuitConfig: selectedCircuitConfig,
        fallbackPss,
      });
      setParsed(res);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kmz-import-title"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl shadow-xl max-h-[92vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="kmz-import-title" className="text-sm font-bold text-slate-900">
            Import KMZ / KML Layout &amp; Existing 33 kV Design
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          <div>
            <label htmlFor="kmz-file" className="block font-medium text-slate-700 mb-1">
              Select .kmz or .kml file
            </label>
            <input
              id="kmz-file"
              type="file"
              accept=".kmz,.kml"
              onChange={handleFile}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-800 hover:file:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="kmz-mode" className="block font-medium text-slate-700 mb-1">
                Import Mode
              </label>
              <select
                id="kmz-mode"
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'replace' | 'merge')}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="replace">Replace Project WTGs &amp; Layers</option>
                <option value="merge">Merge New WTGs &amp; Layers</option>
              </select>
            </div>

            <div>
              <label htmlFor="kmz-wtg-model" className="block font-medium text-slate-700 mb-1">
                Project WTG Model
              </label>
              <select
                id="kmz-wtg-model"
                value={selectedModelId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedModelId(val);
                  reparseIfLoaded(
                    parsed?.rawKmlText,
                    val,
                    lineImportMode,
                    selectedConductorId,
                    selectedCircuitConfig
                  );
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                {wtgModels
                  .filter((m) => m.active || m.id === selectedModelId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.manufacturer} {m.model} ({m.ratedMw} MW)
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-3">
            <div>
              <label htmlFor="kmz-line-mode" className="block font-semibold text-slate-800 mb-1">
                Imported Polylines (LineStrings) Handling
              </label>
              <select
                id="kmz-line-mode"
                value={lineImportMode}
                onChange={(e) => {
                  const mode = e.target.value as KmlLineImportMode;
                  setLineImportMode(mode);
                  reparseIfLoaded(
                    parsed?.rawKmlText,
                    selectedModelId,
                    mode,
                    selectedConductorId,
                    selectedCircuitConfig
                  );
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="auto">Auto-Detect (33 kV / Feeder Lines vs Access Roads)</option>
                <option value="all_33kv">
                  Treat All Imported Lines as 33 kV Feeder Sections (Selectable)
                </option>
                <option value="all_roads">Treat All Lines as Reference Roads Only</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Uploading an already-drawn 33 kV layout? Choose &ldquo;Treat All Imported Lines as 33 kV Feeder Sections&rdquo; to select each line and configure Dog / Panther / DC Panther conductors.
              </p>
            </div>

            {lineImportMode !== 'all_roads' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="kmz-cond" className="block font-medium text-slate-700 mb-1">
                    Initial Conductor for 33 kV Lines
                  </label>
                  <select
                    id="kmz-cond"
                    value={selectedConductorId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedConductorId(val);
                      reparseIfLoaded(
                        parsed?.rawKmlText,
                        selectedModelId,
                        lineImportMode,
                        val,
                        selectedCircuitConfig
                      );
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                  >
                    {conductors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortCode} ({c.referenceTempC}°C)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="kmz-cfg" className="block font-medium text-slate-700 mb-1">
                    Initial Circuit Config
                  </label>
                  <select
                    id="kmz-cfg"
                    value={selectedCircuitConfig}
                    onChange={(e) => {
                      const val = e.target.value as CircuitConfigCode;
                      setSelectedCircuitConfig(val);
                      reparseIfLoaded(
                        parsed?.rawKmlText,
                        selectedModelId,
                        lineImportMode,
                        selectedConductorId,
                        val
                      );
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="SC">Single Circuit (SC)</option>
                    <option value="DC">Double Circuit (DC)</option>
                    <option value="MCT3">MCT3 (3-Circuit)</option>
                    <option value="MCT4">MCT4 (4-Circuit)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {loading && <div className="text-slate-500">Parsing archive...</div>}

          {parsed && (
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
              <div className="font-semibold text-slate-900">Import Validation Summary</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-slate-700 tabular-nums">
                <div>WTGs Parsed: {parsed.diagnostics.wtgsImported}</div>
                <div>PSS Found: {parsed.diagnostics.pssUpdated ? 'Yes' : 'No'}</div>
                <div>Boundaries: {parsed.diagnostics.boundariesImported}</div>
                <div className="font-semibold text-sky-800">
                  33 kV Sections: {parsed.diagnostics.sectionsImported}
                </div>
                <div>Feeders Created: {parsed.diagnostics.feedersCreated}</div>
                <div>Ref Roads: {parsed.diagnostics.roadsImported}</div>
              </div>
              {parsed.diagnostics.errors.map((err, i) => (
                <div key={`e-${i}`} className="text-red-700">
                  Error: {err}
                </div>
              ))}
              {parsed.diagnostics.warnings.map((w, i) => (
                <div key={`w-${i}`} className="text-amber-700">
                  Warning: {w}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.diagnostics.errors.length > 0}
            onClick={() => parsed && onApplyImport(parsed, importMode, selectedModelId)}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-40 rounded-md cursor-pointer"
          >
            Apply Imported Layers
          </button>
        </div>
      </div>
    </div>
  );
};

interface OtherConductorModalProps {
  onClose: () => void;
  onSave: (cond: ConductorRecord) => void;
}

export const OtherConductorModal: React.FC<OtherConductorModalProps> = ({
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('ACSR Wolf (150 mm²)');
  const [shortCode, setShortCode] = useState('Wolf');
  const [material, setMaterial] = useState('ACSR');
  const [areaMm2, setAreaMm2] = useState(158);
  const [rAc, setRAc] = useState(0.228);
  const [refTemp, setRefTemp] = useState<TempReferenceC>(75);
  const [ampacity, setAmpacity] = useState(390);
  const [reactance, setReactance] = useState(0.304);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="other-cond-title"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="other-cond-title" className="text-sm font-bold text-slate-900">
            Define Custom (&ldquo;Other&rdquo;) Conductor
          </h2>
          <button type="button" onClick={onClose} aria-label="Close modal" className="cursor-pointer">
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>
        <div className="p-5 grid grid-cols-2 gap-3 text-xs">
          <div className="col-span-2">
            <label htmlFor="oc-name" className="block font-medium text-slate-700 mb-1">
              Conductor Name
            </label>
            <input
              id="oc-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
            />
          </div>
          <div>
            <label htmlFor="oc-code" className="block font-medium text-slate-700 mb-1">
              Short Code
            </label>
            <input
              id="oc-code"
              type="text"
              value={shortCode}
              onChange={(e) => setShortCode(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
            />
          </div>
          <div>
            <label htmlFor="oc-mat" className="block font-medium text-slate-700 mb-1">
              Material
            </label>
            <input
              id="oc-mat"
              type="text"
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
            />
          </div>
          <div>
            <label htmlFor="oc-area" className="block font-medium text-slate-700 mb-1">
              Area (mm²)
            </label>
            <input
              id="oc-area"
              type="number"
              value={areaMm2}
              onChange={(e) => setAreaMm2(parseFloat(e.target.value) || 100)}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
            />
          </div>
          <div>
            <label htmlFor="oc-r" className="block font-medium text-slate-700 mb-1">
              AC Resistance (Ω/km)
            </label>
            <input
              id="oc-r"
              type="number"
              step="0.0001"
              value={rAc}
              onChange={(e) => setRAc(parseFloat(e.target.value) || 0.2)}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
            />
          </div>
          <div>
            <label htmlFor="oc-temp" className="block font-medium text-slate-700 mb-1">
              Ref Temp (°C)
            </label>
            <select
              id="oc-temp"
              value={refTemp}
              onChange={(e) => setRefTemp(parseInt(e.target.value, 10) as TempReferenceC)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value={45}>45 °C</option>
              <option value={75}>75 °C</option>
              <option value={95}>95 °C</option>
            </select>
          </div>
          <div>
            <label htmlFor="oc-amp" className="block font-medium text-slate-700 mb-1">
              Ampacity (A)
            </label>
            <input
              id="oc-amp"
              type="number"
              value={ampacity}
              onChange={(e) => setAmpacity(parseFloat(e.target.value) || 350)}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="oc-x" className="block font-medium text-slate-700 mb-1">
              Reactance (Ω/km)
            </label>
            <input
              id="oc-x"
              type="number"
              step="0.001"
              value={reactance}
              onChange={(e) => setReactance(parseFloat(e.target.value) || 0.3)}
              className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
            />
          </div>
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onSave({
                id: `cond-user-${Date.now()}`,
                name,
                shortCode,
                material,
                areaMm2,
                acResistanceOhmPerKm: rAc,
                referenceTempC: refTemp,
                tempCoeffPerC: 0.00403,
                ampacityA: ampacity,
                reactanceOhmPerKm: reactance,
                source: 'User-Defined Record',
                remarks: 'Added via section conductor selector',
                isCustom: true,
              })
            }
            className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
          >
            Create &amp; Assign
          </button>
        </div>
      </div>
    </div>
  );
};

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm,
}) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-modal-title"
    className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
  >
    <div className="bg-white border border-slate-200 rounded-lg w-full max-w-sm shadow-xl">
      <div className="px-5 py-4 border-b border-slate-200">
        <h2 id="confirm-modal-title" className="text-sm font-bold text-slate-900">
          {title}
        </h2>
      </div>
      <p className="p-5 text-xs text-slate-600 leading-relaxed">{message}</p>
      <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);

interface HistoryModalProps {
  history: HistoryEntry[];
  onClose: () => void;
  onRestoreEntry: (entry: HistoryEntry) => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  history,
  onClose,
  onRestoreEntry,
}) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="history-modal-title"
    className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
  >
    <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-xl max-h-[80vh] flex flex-col">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
        <h2 id="history-modal-title" className="text-sm font-bold text-slate-900">
          Action History &amp; Restore
        </h2>
        <button type="button" onClick={onClose} aria-label="Close modal" className="cursor-pointer">
          <X className="w-4 h-4 text-slate-400" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {history.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 text-center">
            No edits recorded yet in this session.
          </div>
        ) : (
          [...history].reverse().map((entry) => (
            <div key={entry.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{entry.actionType}</div>
                <div className="text-slate-600 mt-0.5">{entry.summary}</div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                  {new Date(entry.timestamp).toLocaleTimeString()} · {entry.affectedObject}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRestoreEntry(entry)}
                className="px-2.5 py-1 text-xs font-medium text-sky-700 border border-sky-200 hover:bg-sky-50 rounded shrink-0 cursor-pointer"
              >
                Restore
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
);
