import React, { useState } from 'react';
import {
  ConductorRecord,
  TempReferenceC,
  WtgModelRecord,
  WtgNode,
} from '../types/grid';
import { Copy, Plus, Power, Check } from 'lucide-react';

interface DatabasesViewProps {
  wtgModels: WtgModelRecord[];
  conductors: ConductorRecord[];
  wtgs: WtgNode[];
  onSaveWtgModel: (model: WtgModelRecord) => void;
  onDuplicateWtgModel: (modelId: string) => void;
  onToggleWtgModelActive: (modelId: string) => void;
  onAssignModelToSelectedWtgs: (modelId: string) => void;
  onSaveConductor: (cond: ConductorRecord) => void;
}

export const DatabasesView: React.FC<DatabasesViewProps> = ({
  wtgModels,
  conductors,
  wtgs,
  onSaveWtgModel,
  onDuplicateWtgModel,
  onToggleWtgModelActive,
  onAssignModelToSelectedWtgs,
  onSaveConductor,
}) => {
  const [subTab, setSubTab] = useState<'wtg' | 'conductor'>('wtg');
  const [editingWtg, setEditingWtg] = useState<WtgModelRecord | null>(null);
  const [editingCond, setEditingCond] = useState<ConductorRecord | null>(null);
  const [assignMessage, setAssignMessage] = useState<string | null>(null);

  const selectedWtgCount = wtgs.filter((w) => w.selected).length;

  const handleNewWtg = () => {
    setEditingWtg({
      id: `wtg-custom-${Date.now()}`,
      manufacturer: 'Custom OEM',
      model: 'New Turbine 3.6 MW',
      ratedMw: 3.6,
      generatorVoltageKv: 0.69,
      frequencyHz: 50,
      revision: 'Rev 1.0',
      unitTxRatingMva: 4.0,
      unitTxQty: 1,
      ironLossKw: 4.4,
      copperLossKw: 29.0,
      impedancePct: 6.5,
      txLoadingBasis: 'rated_mva',
      auxConsumptionKw: 20.0,
      includeAuxInBoundary: false,
      internalLvLossKw: 3.5,
      includeInternalLvInBoundary: false,
      source: 'User-Defined Entry',
      effectiveDate: new Date().toISOString().slice(0, 10),
      remarks: '',
      isManufacturerSupplied: false,
      active: true,
    });
  };

  const handleNewConductor = () => {
    setEditingCond({
      id: `cond-custom-${Date.now()}`,
      name: 'Custom Conductor',
      shortCode: 'Custom',
      material: 'ACSR / AAAC',
      areaMm2: 150,
      acResistanceOhmPerKm: 0.22,
      referenceTempC: 75,
      tempCoeffPerC: 0.00403,
      ampacityA: 380,
      reactanceOhmPerKm: 0.305,
      source: 'User-Defined Entry',
      remarks: '',
      isCustom: true,
    });
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              WTG &amp; Conductor Engineering Databases
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Manage turbine unit transformer loss curves and conductor AC resistance with explicit reference temperatures (45°C, 75°C, 95°C).
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('wtg')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                subTab === 'wtg' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              WTG &amp; Unit Transformer ({wtgModels.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('conductor')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                subTab === 'conductor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Conductors ({conductors.length})
            </button>
          </div>
        </div>

        {assignMessage && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2 rounded-md text-xs flex items-center justify-between">
            <span>{assignMessage}</span>
            <button
              type="button"
              onClick={() => setAssignMessage(null)}
              className="text-emerald-700 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* WTG MODEL DATABASE */}
        {subTab === 'wtg' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600">
                {selectedWtgCount > 0
                  ? `${selectedWtgCount} WTGs currently checked in Navigator for bulk model assignment.`
                  : 'Select WTGs in the Left Navigator checkbox column to bulk-assign a turbine model.'}
              </p>
              <button
                type="button"
                onClick={handleNewWtg}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add WTG Model
              </button>
            </div>

            {editingWtg && (
              <div className="bg-white border border-sky-300 rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-900">
                    Edit WTG Model &amp; Unit Transformer Record
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingWtg(null)}
                    className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="m-mfg" className="block text-xs font-medium text-slate-700 mb-1">
                      Manufacturer
                    </label>
                    <input
                      id="m-mfg"
                      type="text"
                      value={editingWtg.manufacturer}
                      onChange={(e) =>
                        setEditingWtg({ ...editingWtg, manufacturer: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-model" className="block text-xs font-medium text-slate-700 mb-1">
                      Model
                    </label>
                    <input
                      id="m-model"
                      type="text"
                      value={editingWtg.model}
                      onChange={(e) => setEditingWtg({ ...editingWtg, model: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-mw" className="block text-xs font-medium text-slate-700 mb-1">
                      Rated MW
                    </label>
                    <input
                      id="m-mw"
                      type="number"
                      step="0.05"
                      value={editingWtg.ratedMw}
                      onChange={(e) =>
                        setEditingWtg({ ...editingWtg, ratedMw: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-genkv" className="block text-xs font-medium text-slate-700 mb-1">
                      Gen Voltage (kV)
                    </label>
                    <input
                      id="m-genkv"
                      type="number"
                      step="0.01"
                      value={editingWtg.generatorVoltageKv}
                      onChange={(e) =>
                        setEditingWtg({
                          ...editingWtg,
                          generatorVoltageKv: parseFloat(e.target.value) || 0.69,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-txmva" className="block text-xs font-medium text-slate-700 mb-1">
                      Unit Tx MVA
                    </label>
                    <input
                      id="m-txmva"
                      type="number"
                      step="0.1"
                      value={editingWtg.unitTxRatingMva}
                      onChange={(e) =>
                        setEditingWtg({
                          ...editingWtg,
                          unitTxRatingMva: parseFloat(e.target.value) || 3.6,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-iron" className="block text-xs font-medium text-slate-700 mb-1">
                      Iron Loss (kW)
                    </label>
                    <input
                      id="m-iron"
                      type="number"
                      step="0.1"
                      value={editingWtg.ironLossKw}
                      onChange={(e) =>
                        setEditingWtg({
                          ...editingWtg,
                          ironLossKw: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-cu" className="block text-xs font-medium text-slate-700 mb-1">
                      Copper Loss (kW)
                    </label>
                    <input
                      id="m-cu"
                      type="number"
                      step="0.1"
                      value={editingWtg.copperLossKw}
                      onChange={(e) =>
                        setEditingWtg({
                          ...editingWtg,
                          copperLossKw: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-aux" className="block text-xs font-medium text-slate-700 mb-1">
                      Aux Load (kW)
                    </label>
                    <input
                      id="m-aux"
                      type="number"
                      step="0.5"
                      value={editingWtg.auxConsumptionKw}
                      onChange={(e) =>
                        setEditingWtg({
                          ...editingWtg,
                          auxConsumptionKw: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-lv" className="block text-xs font-medium text-slate-700 mb-1">
                      Internal LV Loss (kW)
                    </label>
                    <input
                      id="m-lv"
                      type="number"
                      step="0.1"
                      value={editingWtg.internalLvLossKw}
                      onChange={(e) =>
                        setEditingWtg({
                          ...editingWtg,
                          internalLvLossKw: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="m-src" className="block text-xs font-medium text-slate-700 mb-1">
                      Data Source &amp; Quality
                    </label>
                    <input
                      id="m-src"
                      type="text"
                      value={editingWtg.source}
                      onChange={(e) => setEditingWtg({ ...editingWtg, source: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingWtg.includeAuxInBoundary}
                        onChange={(e) =>
                          setEditingWtg({
                            ...editingWtg,
                            includeAuxInBoundary: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 text-sky-700"
                      />
                      <span>Include Aux in Boundary</span>
                    </label>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveWtgModel(editingWtg);
                      setEditingWtg(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save WTG Model
                  </button>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold">Manufacturer &amp; Model</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Rated MW</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Tx MVA</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Iron (kW)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Copper (kW)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Z (%)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Aux (kW)</th>
                    <th className="py-2.5 px-3 font-semibold">Source / Basis</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {wtgModels.map((m) => (
                    <tr key={m.id} className={m.active ? 'hover:bg-slate-50' : 'bg-slate-50/70 opacity-60'}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {m.manufacturer} {m.model}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {m.generatorVoltageKv} kV · {m.frequencyHz} Hz · {m.revision}
                          {!m.active && ' · Deactivated'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{Number(m.ratedMw.toFixed(3))}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{m.unitTxRatingMva.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{m.ironLossKw.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{m.copperLossKw.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{m.impedancePct.toFixed(1)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {m.auxConsumptionKw.toFixed(1)}
                        {m.includeAuxInBoundary ? ' (incl)' : ''}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-700">{m.source}</div>
                        <div className="text-[11px] text-slate-500">
                          {m.isManufacturerSupplied ? 'Manufacturer-supplied' : 'User-assumed'} · {m.effectiveDate}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => setEditingWtg({ ...m })}
                          className="px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50 rounded cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateWtgModel(m.id)}
                          title="Duplicate WTG model"
                          className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 inline" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWtgModelActive(m.id)}
                          title={m.active ? 'Deactivate model' : 'Activate model'}
                          className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5 inline" />
                        </button>
                        {selectedWtgCount > 0 && m.active && (
                          <button
                            type="button"
                            onClick={() => {
                              onAssignModelToSelectedWtgs(m.id);
                              setAssignMessage(
                                `Assigned ${m.manufacturer} ${m.model} to ${selectedWtgCount} selected WTG(s).`
                              );
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-white bg-sky-700 hover:bg-sky-800 rounded cursor-pointer"
                          >
                            Assign ({selectedWtgCount})
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CONDUCTOR DATABASE */}
        {subTab === 'conductor' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600">
                Reference temperature (45°C, 75°C, 95°C) is preserved per conductor record and never mixed without correction.
              </p>
              <button
                type="button"
                onClick={handleNewConductor}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Custom Conductor
              </button>
            </div>

            {editingCond && (
              <div className="bg-white border border-sky-300 rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-900">Edit Conductor Record</h2>
                  <button
                    type="button"
                    onClick={() => setEditingCond(null)}
                    className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="c-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Conductor Name
                    </label>
                    <input
                      id="c-name"
                      type="text"
                      value={editingCond.name}
                      onChange={(e) => setEditingCond({ ...editingCond, name: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-code" className="block text-xs font-medium text-slate-700 mb-1">
                      Short Code
                    </label>
                    <input
                      id="c-code"
                      type="text"
                      value={editingCond.shortCode}
                      onChange={(e) =>
                        setEditingCond({ ...editingCond, shortCode: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-area" className="block text-xs font-medium text-slate-700 mb-1">
                      Area (mm²)
                    </label>
                    <input
                      id="c-area"
                      type="number"
                      value={editingCond.areaMm2}
                      onChange={(e) =>
                        setEditingCond({
                          ...editingCond,
                          areaMm2: parseFloat(e.target.value) || 100,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-r" className="block text-xs font-medium text-slate-700 mb-1">
                      AC Resistance (Ω/km)
                    </label>
                    <input
                      id="c-r"
                      type="number"
                      step="0.0001"
                      value={editingCond.acResistanceOhmPerKm}
                      onChange={(e) =>
                        setEditingCond({
                          ...editingCond,
                          acResistanceOhmPerKm: parseFloat(e.target.value) || 0.2,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-tref" className="block text-xs font-medium text-slate-700 mb-1">
                      Reference Temp (°C)
                    </label>
                    <select
                      id="c-tref"
                      value={editingCond.referenceTempC}
                      onChange={(e) =>
                        setEditingCond({
                          ...editingCond,
                          referenceTempC: parseInt(e.target.value, 10) as TempReferenceC,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value={45}>45 °C</option>
                      <option value={75}>75 °C</option>
                      <option value={95}>95 °C</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="c-amp" className="block text-xs font-medium text-slate-700 mb-1">
                      Ampacity (A)
                    </label>
                    <input
                      id="c-amp"
                      type="number"
                      value={editingCond.ampacityA}
                      onChange={(e) =>
                        setEditingCond({
                          ...editingCond,
                          ampacityA: parseFloat(e.target.value) || 300,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-x" className="block text-xs font-medium text-slate-700 mb-1">
                      Reactance (Ω/km)
                    </label>
                    <input
                      id="c-x"
                      type="number"
                      step="0.001"
                      value={editingCond.reactanceOhmPerKm}
                      onChange={(e) =>
                        setEditingCond({
                          ...editingCond,
                          reactanceOhmPerKm: parseFloat(e.target.value) || 0.3,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveConductor(editingCond);
                      setEditingCond(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save Conductor
                  </button>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold">Conductor</th>
                    <th className="py-2.5 px-3 font-semibold">Material</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Area (mm²)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">R_ac (Ω/km)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Ref Temp</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Ampacity (A)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">X (Ω/km)</th>
                    <th className="py-2.5 px-3 font-semibold">Source</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {conductors.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {c.name}
                        {c.isCustom && (
                          <span className="ml-1.5 text-[11px] font-normal text-sky-700">
                            · Custom
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{c.material}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{c.areaMm2}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {c.acResistanceOhmPerKm.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{c.referenceTempC} °C</td>
                      <td className="py-2.5 px-3 text-right font-mono">{c.ampacityA}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {c.reactanceOhmPerKm.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{c.source}</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingCond({ ...c })}
                          className="px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50 rounded cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
