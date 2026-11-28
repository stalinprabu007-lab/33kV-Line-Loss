import React, { useMemo, useState } from 'react';
import { CalculationSnapshot, ProjectDataSnapshot } from '../types/grid';
import {
  exportDrawingSvg,
  exportReportPdf,
  exportWorkbookXlsx,
  generateDrawingSvgString,
  triggerDownload,
} from '../engine/reports';
import { exportProjectToKml, exportProjectToKmzBlob } from '../engine/kmz';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Info,
} from 'lucide-react';

export type ReportSubTab =
  | 'overall'
  | 'wtg'
  | 'feeder'
  | 'section'
  | 'pss_ehv'
  | 'validation'
  | 'drawing';

interface ReportsViewProps {
  project: ProjectDataSnapshot;
  calc: CalculationSnapshot;
  initialSubTab?: ReportSubTab;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  project,
  calc,
  initialSubTab = 'overall',
}) => {
  const [subTab, setSubTab] = useState<ReportSubTab>(initialSubTab);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const { config } = project;
  const { totals, pssResult, ehvResult } = calc;

  const drawingSvg = useMemo(
    () => (subTab === 'drawing' ? generateDrawingSvgString(project, calc) : ''),
    [subTab, project, calc]
  );

  const handleExportKmz = async () => {
    const blob = await exportProjectToKmzBlob(project);
    const safeName = config.details.name.replace(/[^a-z0-9_-]/gi, '_');
    triggerDownload(blob, `${safeName}_33kV_Layout.kmz`);
    setExportStatus('KMZ layout archive exported.');
  };

  const handleExportKml = () => {
    const kml = exportProjectToKml(project);
    const safeName = config.details.name.replace(/[^a-z0-9_-]/gi, '_');
    triggerDownload(
      new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }),
      `${safeName}_33kV_Layout.kml`
    );
    setExportStatus('KML layout file exported.');
  };

  const tabs: { id: ReportSubTab; label: string }[] = [
    { id: 'overall', label: 'Overall Summary' },
    { id: 'wtg', label: `WTG-Wise (${calc.wtgResults.length})` },
    { id: 'feeder', label: `Feeder Summary (${calc.feederResults.length})` },
    { id: 'section', label: `Line-Section Detail (${calc.sectionResults.length})` },
    { id: 'pss_ehv', label: 'PSS & 220 kV EHV' },
    { id: 'validation', label: `Validation (${calc.validationIssues.length})` },
    { id: 'drawing', label: 'Drawing Sheet' },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header & Export Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Electrical Loss Reports &amp; Deliverables
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {config.details.name} · {config.details.location}, {config.details.state} ·{' '}
              {config.details.designRevision}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportReportPdf(project, calc);
                setExportStatus('PDF calculation report generated.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => {
                exportWorkbookXlsx(project, calc);
                setExportStatus('Excel (.xlsx) schedules downloaded.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportKmz}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-sky-700" />
              Export KMZ
            </button>
            <button
              type="button"
              onClick={handleExportKml}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-slate-600" />
              Export KML
            </button>
            <button
              type="button"
              onClick={() => {
                exportDrawingSvg(project, calc);
                setExportStatus('Vector SVG drawing downloaded.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-slate-600" />
              Drawing SVG
            </button>
          </div>
        </div>

        {exportStatus && (
          <div className="bg-sky-50 border border-sky-200 text-sky-900 px-4 py-2 rounded-md text-xs flex items-center justify-between">
            <span>{exportStatus}</span>
            <button
              type="button"
              onClick={() => setExportStatus(null)}
              className="text-sky-800 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Traceable Assumptions Strip */}
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
          <div>
            <div className="text-slate-500">Collector Voltage</div>
            <div className="font-mono font-semibold text-slate-900">
              {config.electrical.nominalVoltageKv} kV (3-Ph)
            </div>
          </div>
          <div>
            <div className="text-slate-500">Power Factor</div>
            <div className="font-mono font-semibold text-slate-900">
              {config.electrical.powerFactor}
              {config.electrical.powerFactor === 1.0 ? ' (Unity)' : ''}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Target Temp</div>
            <div className="font-mono font-semibold text-slate-900">
              {config.calculation.targetConductorTempC} °C{' '}
              {config.calculation.applyTempCorrection ? '(Corrected)' : '(Ref)'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">PLF / Hours</div>
            <div className="font-mono font-semibold text-slate-900">
              {config.energy.plfPercent}% · {config.energy.annualOperatingHours} h
            </div>
          </div>
          <div>
            <div className="text-slate-500">LLF Method</div>
            <div className="font-mono font-semibold text-slate-900 truncate" title={totals.llfFormulaLabel}>
              {totals.llfUsed.toFixed(4)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Default Buffer</div>
            <div className="font-mono font-semibold text-slate-900">
              {config.network.defaultBufferPct}%
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* OVERALL SUMMARY */}
        {subTab === 'overall' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Connected Capacity</div>
                <div className="text-2xl font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {totals.connectedActiveMw.toFixed(2)} MW
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {totals.activeWtgCount} active · {totals.notRequiredWtgCount} Not Required
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">33 kV Overhead Collector Loss</div>
                <div className="text-2xl font-mono font-bold text-sky-800 tabular-nums mt-1">
                  {totals.collector33kVLossKw.toFixed(2)} kW
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums mt-1">
                  {totals.collector33kVLossPct.toFixed(3)}% · {totals.collector33kVLossMwh.toFixed(1)} MWh/yr
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">PSS + 220 kV EHV Loss</div>
                <div className="text-2xl font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {(totals.pssLossKw + totals.ehv220LossKw).toFixed(2)} kW
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums mt-1">
                  PSS {totals.pssLossKw.toFixed(1)} kW · EHV {totals.ehv220LossKw.toFixed(1)} kW
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Total Overall Losses</div>
                <div className="text-2xl font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {totals.overallLossPct.toFixed(3)}%
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums mt-1">
                  {totals.overallLossKw.toFixed(1)} kW · {totals.overallLossMwh.toFixed(1)} MWh/yr
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4 font-semibold">System Boundary Component</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Rated Power Loss (kW)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Annual Energy Loss (MWh)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Component Loss (%)</th>
                    <th className="py-2.5 px-4 font-semibold">Method &amp; Boundary Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      WTG Unit Transformers &amp; Internal
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.wtgTxAndInternalLossKw.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.wtgTxAndInternalLossMwh.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {(totals.totalInstalledMw > 0
                        ? (totals.wtgTxAndInternalLossKw / (totals.totalInstalledMw * 1000)) * 100
                        : 0
                      ).toFixed(3)}
                      %
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      No-load iron + loading² copper ({totals.activeWtgCount} active WTGs)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      33 kV Overhead Collector Network
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-sky-800">
                      {totals.collector33kVLossKw.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.collector33kVLossMwh.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.collector33kVLossPct.toFixed(3)}%
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      Section-by-section downstream current, buffered design length, {config.calculation.targetConductorTempC}°C
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      PSS Step-Up Transformers
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.pssLossKw.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.pssLossMwh.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.pssLossPct.toFixed(3)}%
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {pssResult.numTransformers} × {project.pss.txRatingMva} MVA @{' '}
                      {pssResult.loadingPct.toFixed(1)}% loading
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      220 kV EHV Evacuation Line
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.ehv220LossKw.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.ehv220LossMwh.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {totals.ehv220LossPct.toFixed(3)}%
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {ehvResult.enabled
                        ? `Isolated from 33 kV · ${ehvResult.designLengthKm.toFixed(2)} km · ${ehvResult.numCircuits} ckt`
                        : 'Disabled'}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td className="py-3 px-4">Total System Electrical Losses</td>
                    <td className="py-3 px-4 text-right font-mono">
                      {totals.overallLossKw.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      {totals.overallLossMwh.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      {totals.overallLossPct.toFixed(3)}%
                    </td>
                    <td className="py-3 px-4 font-normal text-slate-600">
                      Gross annual est. generation: {totals.grossAnnualGenerationMwh.toFixed(0)} MWh
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* WTG-WISE REPORT */}
        {subTab === 'wtg' && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 font-semibold">WTG ID</th>
                  <th className="py-2.5 px-3 font-semibold">Model</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Feeder</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Rated MW</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Tx MVA</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Iron (kW)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Copper (kW)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Aux/LV (kW)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Total (kW)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Annual (MWh)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {calc.wtgResults.map((w) => (
                  <tr key={w.wtgId} className={w.status === 'not_required' ? 'opacity-50' : 'hover:bg-slate-50'}>
                    <td className="py-2 px-3 font-semibold text-slate-900">
                      {w.wtgName}
                      {w.hasOverride && <span className="ml-1 text-[10px] text-amber-700">*ov</span>}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{w.modelName}</td>
                    <td className="py-2 px-3">
                      {w.status === 'active' ? 'Active' : 'Not Required'}
                    </td>
                    <td className="py-2 px-3 font-mono">{w.feederId ?? 'Unassigned'}</td>
                    <td className="py-2 px-3 text-right font-mono">{w.ratedMw.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right font-mono">{w.txRatingMva.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right font-mono">{w.ironLossKw.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right font-mono">
                      {w.copperLossAtLoadingKw.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {(w.auxLossKw + w.internalLvLossKw).toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                      {w.totalPowerLossKw.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {w.annualEnergyLossMwh.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* FEEDER SUMMARY */}
        {subTab === 'feeder' && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 font-semibold">Feeder</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right">WTGs</th>
                  <th className="py-2.5 px-3 font-semibold text-right">MW</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Sections</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Meas. km</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Design km</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Max I (A)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Max Load %</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Loss (kW)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Loss %</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Annual (MWh)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {calc.feederResults.map((f) => (
                  <tr key={f.feederId} className={f.status === 'not_required' ? 'opacity-50' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{f.feederName}</td>
                    <td className="py-2.5 px-3">
                      {f.status === 'active' ? 'Active' : 'Not Required'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{f.activeWtgCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {f.totalCapacityMw.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{f.sectionCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {f.totalMeasuredLengthKm.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {f.totalDesignLengthKm.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{f.maxCurrentA.toFixed(1)}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono ${
                        f.maxLoadingPct > 100 ? 'text-red-600 font-semibold' : ''
                      }`}
                    >
                      {f.maxLoadingPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-sky-800">
                      {f.totalPowerLossKw.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{f.lossPercent.toFixed(3)}%</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {f.annualEnergyLossMwh.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* LINE-SECTION DETAIL */}
        {subTab === 'section' && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 font-semibold">Section</th>
                  <th className="py-2.5 px-3 font-semibold">From → To</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Meas. km</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Buf %</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Design km</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Load MW</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Current A</th>
                  <th className="py-2.5 px-3 font-semibold">Conductor / Cfg</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Temp °C</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Amp %</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Loss kW</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Loss %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {calc.sectionResults.map((s) => (
                  <tr
                    key={s.sectionId}
                    className={
                      s.status === 'not_required'
                        ? 'opacity-50'
                        : s.overloaded
                        ? 'bg-red-50/50'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      {s.sectionId}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {s.fromLabel} → {s.toLabel}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {s.measuredLengthKm.toFixed(3)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{s.bufferPct}%</td>
                    <td className="py-2 px-3 text-right font-mono">
                      {s.designLengthKm.toFixed(3)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {s.downstreamMw.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {s.totalCurrentA.toFixed(1)}
                    </td>
                    <td className="py-2 px-3">
                      {s.conductorName} · {s.circuitConfig}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {s.appliedTempC}° (ref {s.referenceTempC}°)
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono ${
                        s.overloaded ? 'text-red-600 font-bold' : ''
                      }`}
                    >
                      {s.maxConductorLoadingPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-sky-800">
                      {s.powerLossKw.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{s.lossPercent.toFixed(3)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PSS & 220 KV EHV */}
        {subTab === 'pss_ehv' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs tabular-nums">
              <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                PSS Step-Up Transformer Losses
              </h2>
              <div className="flex justify-between">
                <span className="text-slate-600">Transformer Configuration</span>
                <span className="font-mono font-semibold">
                  {pssResult.numTransformers} × {project.pss.txRatingMva} MVA ({project.pss.voltageRatio})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Incoming Collector Power</span>
                <span className="font-mono">{pssResult.incomingCollectorMw.toFixed(2)} MW</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Transformer Loading</span>
                <span className="font-mono">{pssResult.loadingPct.toFixed(1)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">No-Load Iron Loss (Total)</span>
                <span className="font-mono">{pssResult.ironLossKw.toFixed(2)} kW</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Copper Loss at Loading</span>
                <span className="font-mono">{pssResult.copperLossKw.toFixed(2)} kW</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Station Auxiliary Consumption</span>
                <span className="font-mono">{pssResult.auxLossKw.toFixed(2)} kW</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-900">
                <span>Total PSS Loss</span>
                <span className="font-mono text-sky-800">
                  {pssResult.totalPowerLossKw.toFixed(2)} kW ({pssResult.lossPercent.toFixed(3)}%) ·{' '}
                  {pssResult.annualEnergyLossMwh.toFixed(1)} MWh/yr
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs tabular-nums">
              <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                220 kV EHV Line Losses (Separate from 33 kV)
              </h2>
              <div className="flex justify-between">
                <span className="text-slate-600">Status &amp; Voltage</span>
                <span className="font-mono font-semibold">
                  {ehvResult.enabled ? `Enabled · ${ehvResult.voltageKv} kV` : 'Disabled'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Evacuation Power</span>
                <span className="font-mono">{ehvResult.evacuationMw.toFixed(2)} MW</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Measured / Design Length</span>
                <span className="font-mono">
                  {ehvResult.measuredLengthKm.toFixed(2)} / {ehvResult.designLengthKm.toFixed(2)} km
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Current / Circuit ({ehvResult.numCircuits} ckt)</span>
                <span className="font-mono">
                  {ehvResult.currentPerCircuitA.toFixed(1)} A ({ehvResult.conductorLoadingPct.toFixed(1)}% load)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Applied Resistance</span>
                <span className="font-mono">{ehvResult.rAppliedOhmPerKm.toFixed(4)} Ω/km</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-900">
                <span>Total 220 kV Line Loss</span>
                <span className="font-mono text-sky-800">
                  {ehvResult.powerLossKw.toFixed(2)} kW ({ehvResult.lossPercent.toFixed(3)}%) ·{' '}
                  {ehvResult.annualEnergyLossMwh.toFixed(1)} MWh/yr
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ENGINEERING VALIDATION CHECKS */}
        {subTab === 'validation' && (
          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
            {calc.validationIssues.map((issue) => (
              <div key={issue.id} className="px-4 py-3 flex items-start gap-3 text-xs">
                {issue.severity === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                ) : issue.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : issue.area === 'Loss boundary' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <div className="font-semibold text-slate-900">
                    {issue.area}
                    {issue.objectId && (
                      <span className="ml-2 font-mono text-[11px] font-normal text-slate-500">
                        [{issue.objectId}]
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 mt-0.5">{issue.message}</p>
                </div>
                <span
                  className={`font-semibold uppercase text-[10px] tracking-wider ${
                    issue.severity === 'error'
                      ? 'text-red-700'
                      : issue.severity === 'warning'
                      ? 'text-amber-700'
                      : 'text-slate-500'
                  }`}
                >
                  {issue.severity}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* DRAWING SHEET PREVIEW */}
        {subTab === 'drawing' && (
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                33 kV Collector Layout Drawing (with Legend, Scale Bar &amp; North Arrow)
              </h2>
              <button
                type="button"
                onClick={() => exportDrawingSvg(project, calc)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
              >
                Download Vector SVG
              </button>
            </div>
            <div
              className="w-full overflow-auto border border-slate-200 rounded bg-slate-50"
              dangerouslySetInnerHTML={{ __html: drawingSvg }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
