import React, { useState } from 'react';
import {
  CalculationSnapshot,
  CircuitConfigCode,
  ConductorRecord,
  CorridorMergeMode,
  Ehv220Line,
  FeederConductorPreset,
  LlfMethod,
  ProjectConfig,
  PssStation,
  TempReferenceC,
  WtgModelRecord,
} from '../types/grid';

interface ProjectSetupViewProps {
  config: ProjectConfig;
  pss: PssStation;
  ehv220: Ehv220Line;
  wtgModels: WtgModelRecord[];
  conductors: ConductorRecord[];
  calc: CalculationSnapshot;
  onUpdateConfig: (patch: Partial<ProjectConfig>) => void;
  onApplyProjectWtgModel: (modelId: string, applyToAllWtgs: boolean) => void;
  onUpdatePss: (patch: Partial<PssStation>) => void;
  onUpdateEhv220: (patch: Partial<Ehv220Line>) => void;
}

export const ProjectSetupView: React.FC<ProjectSetupViewProps> = ({
  config,
  pss,
  ehv220,
  wtgModels,
  conductors,
  calc,
  onUpdateConfig,
  onApplyProjectWtgModel,
  onUpdatePss,
  onUpdateEhv220,
}) => {
  const [applyToAllOnSelect, setApplyToAllOnSelect] = useState(true);
  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Project Setup &amp; Electrical Assumptions
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Scope: 33 kV overhead collector feeder design and electrical loss calculation (underground 33 kV collector design excluded).
            </p>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-xs text-slate-500">Installed Active Capacity</div>
            <div className="text-base font-mono font-bold text-slate-900">
              {calc.totals.totalInstalledMw.toFixed(2)} MW ({calc.totals.activeWtgCount} WTGs)
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 1. Project Details */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              01. Project Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="proj-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Project Name
                </label>
                <input
                  id="proj-name"
                  type="text"
                  value={config.details.name}
                  onChange={(e) =>
                    onUpdateConfig({ details: { ...config.details, name: e.target.value } })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="proj-loc" className="block text-xs font-medium text-slate-700 mb-1">
                  Location
                </label>
                <input
                  id="proj-loc"
                  type="text"
                  value={config.details.location}
                  onChange={(e) =>
                    onUpdateConfig({ details: { ...config.details, location: e.target.value } })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="proj-state" className="block text-xs font-medium text-slate-700 mb-1">
                  State / Region
                </label>
                <input
                  id="proj-state"
                  type="text"
                  value={config.details.state}
                  onChange={(e) =>
                    onUpdateConfig({ details: { ...config.details, state: e.target.value } })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="proj-client" className="block text-xs font-medium text-slate-700 mb-1">
                  Developer / Client
                </label>
                <input
                  id="proj-client"
                  type="text"
                  value={config.details.developerClient}
                  onChange={(e) =>
                    onUpdateConfig({
                      details: { ...config.details, developerClient: e.target.value },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="proj-rev" className="block text-xs font-medium text-slate-700 mb-1">
                  Design Revision
                </label>
                <input
                  id="proj-rev"
                  type="text"
                  value={config.details.designRevision}
                  onChange={(e) =>
                    onUpdateConfig({
                      details: { ...config.details, designRevision: e.target.value },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label htmlFor="proj-wtg-model" className="block text-xs font-semibold text-slate-800">
                    Project WTG Model (Single Model per Project)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyToAllOnSelect}
                      onChange={(e) => setApplyToAllOnSelect(e.target.checked)}
                      className="rounded border-slate-300 text-sky-700"
                    />
                    <span>Apply to all WTGs on change</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    id="proj-wtg-model"
                    value={config.details.projectWtgModelId}
                    onChange={(e) => onApplyProjectWtgModel(e.target.value, applyToAllOnSelect)}
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    {wtgModels
                      .filter((m) => m.active || m.id === config.details.projectWtgModelId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.manufacturer} {m.model} ({m.ratedMw} MW)
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      onApplyProjectWtgModel(config.details.projectWtgModelId, true)
                    }
                    className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sync All WTGs
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Electrical & Temperature Settings */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              02. Electrical &amp; Conductor Temperature Basis
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="elec-kv" className="block text-xs font-medium text-slate-700 mb-1">
                  Nominal Voltage (kV)
                </label>
                <input
                  id="elec-kv"
                  type="number"
                  step="0.5"
                  min="1"
                  value={config.electrical.nominalVoltageKv}
                  onChange={(e) =>
                    onUpdateConfig({
                      electrical: {
                        ...config.electrical,
                        nominalVoltageKv: parseFloat(e.target.value) || 33,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="elec-pf" className="block text-xs font-medium text-slate-700 mb-1">
                  Power Factor (PF)
                </label>
                <input
                  id="elec-pf"
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="1.0"
                  value={config.electrical.powerFactor}
                  onChange={(e) =>
                    onUpdateConfig({
                      electrical: {
                        ...config.electrical,
                        powerFactor: parseFloat(e.target.value) || 0.95,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="elec-hz" className="block text-xs font-medium text-slate-700 mb-1">
                  Frequency (Hz)
                </label>
                <select
                  id="elec-hz"
                  value={config.electrical.frequencyHz}
                  onChange={(e) =>
                    onUpdateConfig({
                      electrical: {
                        ...config.electrical,
                        frequencyHz: parseInt(e.target.value, 10) as 50 | 60,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value={50}>50 Hz</option>
                  <option value={60}>60 Hz</option>
                </select>
              </div>
            </div>

            {config.electrical.powerFactor === 1.0 && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                Unity power factor (PF = 1.0) active. This matches simplified workbook assumptions and will be explicitly documented in all exported reports.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="calc-temp" className="block text-xs font-medium text-slate-700 mb-1">
                  Target Resistance Temp (°C)
                </label>
                <select
                  id="calc-temp"
                  value={config.calculation.targetConductorTempC}
                  onChange={(e) =>
                    onUpdateConfig({
                      calculation: {
                        ...config.calculation,
                        targetConductorTempC: parseInt(e.target.value, 10) as TempReferenceC,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value={45}>45 °C</option>
                  <option value={75}>75 °C (Standard Continuous)</option>
                  <option value={95}>95 °C (Peak Thermal)</option>
                </select>
              </div>

              <div>
                <label htmlFor="calc-share" className="block text-xs font-medium text-slate-700 mb-1">
                  Parallel Circuit Sharing
                </label>
                <select
                  id="calc-share"
                  value={config.calculation.circuitSharingMode}
                  onChange={(e) =>
                    onUpdateConfig({
                      calculation: {
                        ...config.calculation,
                        circuitSharingMode: e.target.value as 'equal_parallel' | 'config_model',
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="config_model">Config Model (Derated)</option>
                  <option value="equal_parallel">Equal Parallel (No Derating)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.calculation.applyTempCorrection}
                onChange={(e) =>
                  onUpdateConfig({
                    calculation: {
                      ...config.calculation,
                      applyTempCorrection: e.target.checked,
                    },
                  })
                }
                className="rounded border-slate-300 text-sky-700"
              />
              <span>
                Apply linear temperature resistance correction when conductor ref temp (45°C / 75°C / 95°C) differs from target
              </span>
            </label>
          </section>

          {/* 3. Energy & Loss Factor Assumptions */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              03. Energy &amp; Loss Load Factor (LLF)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="eng-plf" className="block text-xs font-medium text-slate-700 mb-1">
                  Plant Load Factor (PLF %)
                </label>
                <input
                  id="eng-plf"
                  type="number"
                  step="0.5"
                  min="1"
                  max="100"
                  value={config.energy.plfPercent}
                  onChange={(e) =>
                    onUpdateConfig({
                      energy: { ...config.energy, plfPercent: parseFloat(e.target.value) || 30 },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="eng-hrs" className="block text-xs font-medium text-slate-700 mb-1">
                  Annual Energized Hours
                </label>
                <input
                  id="eng-hrs"
                  type="number"
                  step="10"
                  min="1"
                  max="8784"
                  value={config.energy.annualOperatingHours}
                  onChange={(e) =>
                    onUpdateConfig({
                      energy: {
                        ...config.energy,
                        annualOperatingHours: parseInt(e.target.value, 10) || 8760,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="eng-llf-method" className="block text-xs font-medium text-slate-700 mb-1">
                  LLF Calculation Method
                </label>
                <select
                  id="eng-llf-method"
                  value={config.energy.llfMethod}
                  onChange={(e) =>
                    onUpdateConfig({
                      energy: { ...config.energy, llfMethod: e.target.value as LlfMethod },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="workbook_formula">Workbook: 0.3×PLF + 0.7×PLF²</option>
                  <option value="direct_llf">Direct / Custom LLF</option>
                </select>
              </div>
              <div>
                <label htmlFor="eng-llf-val" className="block text-xs font-medium text-slate-700 mb-1">
                  {config.energy.llfMethod === 'direct_llf' ? 'Custom LLF (0–1)' : 'Computed LLF'}
                </label>
                {config.energy.llfMethod === 'direct_llf' ? (
                  <input
                    id="eng-llf-val"
                    type="number"
                    step="0.005"
                    min="0"
                    max="1"
                    value={config.energy.directLlf}
                    onChange={(e) =>
                      onUpdateConfig({
                        energy: { ...config.energy, directLlf: parseFloat(e.target.value) || 0.2 },
                      })
                    }
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                ) : (
                  <div
                    id="eng-llf-val"
                    className="px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-800"
                  >
                    {calc.totals.llfUsed.toFixed(5)}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 4. Network, Conductor Thresholds & Buffer Defaults */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                04. Feeder Limits, Conductor Thresholds &amp; Buffer
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        dogMaxMw: 15,
                        pantherMaxMw: 30,
                        maxFeederMw: 30,
                        perFeederConductorPreset: 'auto_thresholds',
                      },
                    })
                  }
                  className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-sky-800 border border-slate-200 rounded cursor-pointer"
                >
                  10–15 Dog / 15–30 Panther
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        dogMaxMw: 10,
                        pantherMaxMw: 25,
                        maxFeederMw: 28,
                        perFeederConductorPreset: 'auto_thresholds',
                      },
                    })
                  }
                  className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-sky-800 border border-slate-200 rounded cursor-pointer"
                >
                  10–25 MW Panther
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="net-max-mw" className="block text-xs font-medium text-slate-700 mb-1">
                  Max Feeder MW
                </label>
                <input
                  id="net-max-mw"
                  type="number"
                  step="1"
                  value={config.network.maxFeederMw}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: { ...config.network, maxFeederMw: parseFloat(e.target.value) || 28 },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="net-max-cur" className="block text-xs font-medium text-slate-700 mb-1">
                  Max Feeder Current (A)
                </label>
                <input
                  id="net-max-cur"
                  type="number"
                  step="10"
                  value={config.network.maxFeederCurrentA}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        maxFeederCurrentA: parseFloat(e.target.value) || 550,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="net-max-wtg" className="block text-xs font-medium text-slate-700 mb-1">
                  Max WTGs / Feeder
                </label>
                <input
                  id="net-max-wtg"
                  type="number"
                  step="1"
                  value={config.network.maxWtgsPerFeeder}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        maxWtgsPerFeeder: parseInt(e.target.value, 10) || 8,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="net-buf" className="block text-xs font-medium text-slate-700 mb-1">
                  Default Buffer (%)
                </label>
                <input
                  id="net-buf"
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  value={config.network.defaultBufferPct}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        defaultBufferPct: parseFloat(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="net-def-cond" className="block text-xs font-medium text-slate-700 mb-1">
                  Default Conductor
                </label>
                <select
                  id="net-def-cond"
                  value={config.network.defaultConductorId}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: { ...config.network, defaultConductorId: e.target.value },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortCode} ({c.referenceTempC}°C)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="net-def-cfg" className="block text-xs font-medium text-slate-700 mb-1">
                  Default Config
                </label>
                <select
                  id="net-def-cfg"
                  value={config.network.defaultCircuitConfig}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        defaultCircuitConfig: e.target.value as CircuitConfigCode,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="SC">SC</option>
                  <option value="DC">DC</option>
                  <option value="MCT3">MCT3</option>
                  <option value="MCT4">MCT4</option>
                </select>
              </div>

              <div>
                <label htmlFor="net-dog-max" className="block text-xs font-medium text-slate-700 mb-1">
                  Dog Max Capacity (MW)
                </label>
                <input
                  id="net-dog-max"
                  type="number"
                  step="0.5"
                  min="1"
                  value={config.network.dogMaxMw}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: { ...config.network, dogMaxMw: parseFloat(e.target.value) || 14 },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="net-panther-max" className="block text-xs font-medium text-slate-700 mb-1">
                  Panther Max Capacity (MW)
                </label>
                <input
                  id="net-panther-max"
                  type="number"
                  step="0.5"
                  min="1"
                  value={config.network.pantherMaxMw}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        pantherMaxMw: parseFloat(e.target.value) || 25,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="net-preset-rule" className="block text-xs font-medium text-slate-700 mb-1">
                  Per-Feeder Conductor Rule
                </label>
                <select
                  id="net-preset-rule"
                  value={config.network.perFeederConductorPreset}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        perFeederConductorPreset: e.target.value as FeederConductorPreset,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="auto_thresholds">Auto by MW Thresholds</option>
                  <option value="force_dog">Force SC Dog</option>
                  <option value="force_panther">Force SC Panther</option>
                  <option value="force_dc_panther">Force DC Panther</option>
                </select>
              </div>
              <div>
                <label htmlFor="net-light-cond" className="block text-xs font-medium text-slate-700 mb-1">
                  Light Conductor (&le; Dog)
                </label>
                <select
                  id="net-light-cond"
                  value={config.network.lightConductorId}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: { ...config.network, lightConductorId: e.target.value },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortCode} ({c.referenceTempC}°C)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="net-heavy-cond" className="block text-xs font-medium text-slate-700 mb-1">
                  Heavy Conductor (&le; Panther)
                </label>
                <select
                  id="net-heavy-cond"
                  value={config.network.heavyConductorId}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: { ...config.network, heavyConductorId: e.target.value },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {conductors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortCode} ({c.referenceTempC}°C)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="net-corr-merge" className="block text-xs font-medium text-slate-700 mb-1">
                  PSS Corridor Merging
                </label>
                <select
                  id="net-corr-merge"
                  value={config.network.corridorMergeMode}
                  onChange={(e) =>
                    onUpdateConfig({
                      network: {
                        ...config.network,
                        corridorMergeMode: e.target.value as CorridorMergeMode,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="independent">Independent Feeders</option>
                  <option value="merge_dc">Merge Pairs via DC Panther</option>
                  <option value="merge_mct4">Merge up to 4 via MCT3/MCT4</option>
                </select>
              </div>
            </div>
          </section>

          {/* 5. PSS Substation Transformer Settings */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              05. PSS Step-Up Transformer Inputs
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="pss-name" className="block text-xs font-medium text-slate-700 mb-1">
                  PSS Name
                </label>
                <input
                  id="pss-name"
                  type="text"
                  value={pss.name}
                  onChange={(e) => onUpdatePss({ name: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-lat" className="block text-xs font-medium text-slate-700 mb-1">
                  PSS Latitude
                </label>
                <input
                  id="pss-lat"
                  type="number"
                  step="0.0001"
                  value={pss.lat}
                  onChange={(e) => onUpdatePss({ lat: parseFloat(e.target.value) || pss.lat })}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-lng" className="block text-xs font-medium text-slate-700 mb-1">
                  PSS Longitude
                </label>
                <input
                  id="pss-lng"
                  type="number"
                  step="0.0001"
                  value={pss.lng}
                  onChange={(e) => onUpdatePss({ lng: parseFloat(e.target.value) || pss.lng })}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-num" className="block text-xs font-medium text-slate-700 mb-1">
                  Operating Tx Qty
                </label>
                <input
                  id="pss-num"
                  type="number"
                  min="1"
                  value={pss.numTransformers}
                  onChange={(e) =>
                    onUpdatePss({ numTransformers: Math.max(1, parseInt(e.target.value, 10) || 1) })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-mva-2" className="block text-xs font-medium text-slate-700 mb-1">
                  Tx Rating (MVA)
                </label>
                <input
                  id="pss-mva-2"
                  type="number"
                  step="5"
                  value={pss.txRatingMva}
                  onChange={(e) =>
                    onUpdatePss({ txRatingMva: parseFloat(e.target.value) || 50 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-z" className="block text-xs font-medium text-slate-700 mb-1">
                  Impedance (%)
                </label>
                <input
                  id="pss-z"
                  type="number"
                  step="0.1"
                  value={pss.impedancePct}
                  onChange={(e) =>
                    onUpdatePss({ impedancePct: parseFloat(e.target.value) || 12.5 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-iron" className="block text-xs font-medium text-slate-700 mb-1">
                  Iron Loss / Tx (kW)
                </label>
                <input
                  id="pss-iron"
                  type="number"
                  step="0.5"
                  value={pss.ironLossKwPerTx}
                  onChange={(e) =>
                    onUpdatePss({ ironLossKwPerTx: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-cu" className="block text-xs font-medium text-slate-700 mb-1">
                  Copper Loss / Tx (kW)
                </label>
                <input
                  id="pss-cu"
                  type="number"
                  step="1"
                  value={pss.copperLossKwPerTx}
                  onChange={(e) =>
                    onUpdatePss({ copperLossKwPerTx: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="pss-aux" className="block text-xs font-medium text-slate-700 mb-1">
                  Station Aux (kW)
                </label>
                <input
                  id="pss-aux"
                  type="number"
                  step="1"
                  value={pss.auxConsumptionKw}
                  onChange={(e) =>
                    onUpdatePss({ auxConsumptionKw: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </section>

          {/* 6. 220 kV EHV Line (Separate Component) */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                06. 220 kV EHV Line (Isolated from 33 kV)
              </h2>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ehv220.enabled}
                  onChange={(e) => onUpdateEhv220({ enabled: e.target.checked })}
                  className="rounded border-slate-300 text-sky-700"
                />
                <span>Include EHV Line</span>
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="ehv-kv" className="block text-xs font-medium text-slate-700 mb-1">
                  Voltage (kV)
                </label>
                <input
                  id="ehv-kv"
                  type="number"
                  value={ehv220.voltageKv}
                  onChange={(e) =>
                    onUpdateEhv220({ voltageKv: parseFloat(e.target.value) || 220 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ehv-len" className="block text-xs font-medium text-slate-700 mb-1">
                  Route Length (km)
                </label>
                <input
                  id="ehv-len"
                  type="number"
                  step="0.5"
                  value={ehv220.routeLengthKm}
                  onChange={(e) =>
                    onUpdateEhv220({ routeLengthKm: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ehv-buf" className="block text-xs font-medium text-slate-700 mb-1">
                  Length Buffer (%)
                </label>
                <input
                  id="ehv-buf"
                  type="number"
                  step="1"
                  value={ehv220.bufferPct}
                  onChange={(e) =>
                    onUpdateEhv220({ bufferPct: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ehv-r" className="block text-xs font-medium text-slate-700 mb-1">
                  R_ac (Ω/km)
                </label>
                <input
                  id="ehv-r"
                  type="number"
                  step="0.001"
                  value={ehv220.resistanceOhmPerKm}
                  onChange={(e) =>
                    onUpdateEhv220({ resistanceOhmPerKm: parseFloat(e.target.value) || 0.08 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ehv-ckt" className="block text-xs font-medium text-slate-700 mb-1">
                  Circuits
                </label>
                <input
                  id="ehv-ckt"
                  type="number"
                  min="1"
                  max="4"
                  value={ehv220.numCircuits}
                  onChange={(e) =>
                    onUpdateEhv220({ numCircuits: Math.max(1, parseInt(e.target.value, 10) || 1) })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="ehv-pf" className="block text-xs font-medium text-slate-700 mb-1">
                  EHV PF
                </label>
                <input
                  id="ehv-pf"
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="1"
                  value={ehv220.powerFactor}
                  onChange={(e) =>
                    onUpdateEhv220({ powerFactor: parseFloat(e.target.value) || 0.98 })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
