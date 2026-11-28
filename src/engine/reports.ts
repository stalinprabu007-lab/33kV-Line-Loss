import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CalculationSnapshot, ProjectDataSnapshot } from '../types/grid';
import { projectToMeters } from './geo';

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportWorkbookXlsx(
  state: ProjectDataSnapshot,
  calc: CalculationSnapshot
) {
  const wb = XLSX.utils.book_new();
  const { config, pss, ehv220 } = state;
  const { totals, pssResult, ehvResult } = calc;

  // Sheet 1: Project Assumptions & Scope
  const assumptionsRows = [
    ['33 kV Overhead Feeder Network Design & Loss Calculation Report'],
    ['Scope Note', '33 kV overhead collector design & electrical loss calculation only; underground 33 kV cable sizing is excluded.'],
    [],
    ['Project Name', config.details.name],
    ['Location / State', `${config.details.location}, ${config.details.state}`],
    ['Developer / Client', config.details.developerClient],
    ['Design Revision', config.details.designRevision],
    ['Formula Version', calc.formulaVersion],
    ['Calculation Timestamp', calc.timestamp],
    [],
    ['Nominal Collector Voltage (kV)', config.electrical.nominalVoltageKv],
    ['Power Factor (PF)', config.electrical.powerFactor],
    ['Frequency (Hz)', config.electrical.frequencyHz],
    ['Plant Load Factor (PLF %)', config.energy.plfPercent],
    ['Annual Energized Hours', config.energy.annualOperatingHours],
    ['LLF Method', totals.llfFormulaLabel],
    ['Loss Load Factor (LLF)', Number(totals.llfUsed.toFixed(5))],
    ['Target Conductor Temperature (°C)', config.calculation.targetConductorTempC],
    ['Temperature Correction Applied', config.calculation.applyTempCorrection ? 'Yes' : 'No (use reference temp)'],
    ['Circuit Sharing Method', config.calculation.circuitSharingMode === 'config_model' ? 'Configuration-specific thermal & sharing model' : 'Equal parallel sharing'],
    ['Default Line-Length Buffer (%)', config.network.defaultBufferPct],
  ];
  const wsAssumptions = XLSX.utils.aoa_to_sheet(assumptionsRows);
  XLSX.utils.book_append_sheet(wb, wsAssumptions, 'Assumptions');

  // Sheet 2: Overall Summary
  const overallRows = [
    ['Loss Component', 'Power Loss (kW)', 'Annual Energy Loss (MWh)', 'Loss % (Component Basis)', 'Notes / Boundary'],
    ['WTG Unit Transformers & Internal', Number(totals.wtgTxAndInternalLossKw.toFixed(2)), Number(totals.wtgTxAndInternalLossMwh.toFixed(2)), Number((totals.totalInstalledMw > 0 ? (totals.wtgTxAndInternalLossKw / (totals.totalInstalledMw * 1000)) * 100 : 0).toFixed(3)), 'Active WTGs only; Not Required excluded'],
    ['33 kV Overhead Collector Network', Number(totals.collector33kVLossKw.toFixed(2)), Number(totals.collector33kVLossMwh.toFixed(2)), Number(totals.collector33kVLossPct.toFixed(3)), 'Section-by-section downstream loading'],
    ['PSS Step-Up Transformers', Number(totals.pssLossKw.toFixed(2)), Number(totals.pssLossMwh.toFixed(2)), Number(totals.pssLossPct.toFixed(3)), `${pss.numTransformers} × ${pss.txRatingMva} MVA (${pss.voltageRatio})`],
    ['220 kV EHV Evacuation Line', Number(totals.ehv220LossKw.toFixed(2)), Number(totals.ehv220LossMwh.toFixed(2)), Number(totals.ehv220LossPct.toFixed(3)), ehv220.enabled ? `${ehv220.routeLengthKm} km (+${ehv220.bufferPct}% buf)` : 'Disabled'],
    ['Total Collector + Evacuation Losses', Number(totals.overallLossKw.toFixed(2)), Number(totals.overallLossMwh.toFixed(2)), Number(totals.overallLossPct.toFixed(3)), 'Each component counted once'],
  ];
  const wsOverall = XLSX.utils.aoa_to_sheet(overallRows);
  XLSX.utils.book_append_sheet(wb, wsOverall, 'Overall_Summary');

  // Sheet 3: WTG-Wise
  const wtgRows = calc.wtgResults.map((w) => ({
    'WTG ID': w.wtgId,
    'WTG Name': w.wtgName,
    'Model': w.modelName,
    'Status': w.status,
    'Feeder': w.feederId ?? 'Unassigned',
    'Rated MW': w.ratedMw,
    'Override Flag': w.hasOverride ? 'Yes' : 'No',
    'Tx Rating (MVA)': w.txRatingMva,
    'Tx Loading (pu)': Number(w.txLoadingPu.toFixed(3)),
    'Iron Loss (kW)': Number(w.ironLossKw.toFixed(3)),
    'Copper Loss at Loading (kW)': Number(w.copperLossAtLoadingKw.toFixed(3)),
    'Aux Loss (kW)': Number(w.auxLossKw.toFixed(3)),
    'Internal LV Loss (kW)': Number(w.internalLvLossKw.toFixed(3)),
    'Total WTG Loss (kW)': Number(w.totalPowerLossKw.toFixed(3)),
    'Annual Energy Loss (MWh)': Number(w.annualEnergyLossMwh.toFixed(2)),
  }));
  const wsWtg = XLSX.utils.json_to_sheet(wtgRows);
  XLSX.utils.book_append_sheet(wb, wsWtg, 'WTG_Wise');

  // Sheet 4: Feeder Summary
  const feederRows = calc.feederResults.map((f) => ({
    'Feeder ID': f.feederId,
    'Feeder Name': f.feederName,
    'Status': f.status,
    'Connected to PSS': f.connectedToPss ? 'Yes' : 'No',
    'Active WTGs': f.activeWtgCount,
    'Connected MW': Number(f.totalCapacityMw.toFixed(2)),
    'Sections': f.sectionCount,
    'Measured Length (km)': Number(f.totalMeasuredLengthKm.toFixed(3)),
    'Design Length (km)': Number(f.totalDesignLengthKm.toFixed(3)),
    'Max Current (A)': Number(f.maxCurrentA.toFixed(1)),
    'Max Loading (%)': Number(f.maxLoadingPct.toFixed(1)),
    '33 kV Line Loss (kW)': Number(f.totalPowerLossKw.toFixed(2)),
    'Loss (%)': Number(f.lossPercent.toFixed(3)),
    'Annual Loss (MWh)': Number(f.annualEnergyLossMwh.toFixed(2)),
  }));
  const wsFeeder = XLSX.utils.json_to_sheet(feederRows);
  XLSX.utils.book_append_sheet(wb, wsFeeder, 'Feeder_Summary');

  // Sheet 5: Line-Section Detail
  const sectionRows = calc.sectionResults.map((s) => ({
    'Section ID': s.sectionId,
    'Feeder': s.feederName,
    'From': s.fromLabel,
    'To': s.toLabel,
    'Status': s.status,
    'Measured Length (km)': Number(s.measuredLengthKm.toFixed(4)),
    'Buffer (%)': s.bufferPct,
    'Added Length (km)': Number(s.addedLengthKm.toFixed(4)),
    'Design Length (km)': Number(s.designLengthKm.toFixed(4)),
    'Downstream MW': Number(s.downstreamMw.toFixed(2)),
    'Total Current (A)': Number(s.totalCurrentA.toFixed(1)),
    'Conductor': s.conductorName,
    'Config': s.circuitConfig,
    'Ref Temp (°C)': s.referenceTempC,
    'Applied Temp (°C)': s.appliedTempC,
    'R Applied (Ohm/km)': Number(s.rAppliedOhmPerKm.toFixed(4)),
    'Loading (%)': Number(s.maxConductorLoadingPct.toFixed(1)),
    'Power Loss (kW)': Number(s.powerLossKw.toFixed(3)),
    'Loss (%)': Number(s.lossPercent.toFixed(4)),
    'Annual Loss (MWh)': Number(s.annualEnergyLossMwh.toFixed(2)),
  }));
  const wsSection = XLSX.utils.json_to_sheet(sectionRows);
  XLSX.utils.book_append_sheet(wb, wsSection, 'Line_Section_Detail');

  // Sheet 6: PSS & 220 kV EHV
  const pssEhvRows = [
    ['PSS Step-Up Transformer Summary'],
    ['Transformers', pssResult.numTransformers, 'Total MVA', pssResult.totalRatingMva],
    ['Incoming Collector MW', Number(pssResult.incomingCollectorMw.toFixed(2)), 'Loading %', Number(pssResult.loadingPct.toFixed(1))],
    ['Iron Loss (kW)', Number(pssResult.ironLossKw.toFixed(2)), 'Copper Loss (kW)', Number(pssResult.copperLossKw.toFixed(2))],
    ['Aux Loss (kW)', Number(pssResult.auxLossKw.toFixed(2)), 'Total PSS Loss (kW)', Number(pssResult.totalPowerLossKw.toFixed(2))],
    ['PSS Loss (%)', Number(pssResult.lossPercent.toFixed(3)), 'Annual PSS Loss (MWh)', Number(pssResult.annualEnergyLossMwh.toFixed(2))],
    [],
    ['220 kV EHV Evacuation Line Summary (Separate from 33 kV Collector)'],
    ['Enabled', ehvResult.enabled ? 'Yes' : 'No', 'Evacuation Power (MW)', Number(ehvResult.evacuationMw.toFixed(2))],
    ['Voltage (kV)', ehvResult.voltageKv, 'Circuits', ehvResult.numCircuits],
    ['Measured Length (km)', Number(ehvResult.measuredLengthKm.toFixed(3)), 'Design Length (km)', Number(ehvResult.designLengthKm.toFixed(3))],
    ['Current / Circuit (A)', Number(ehvResult.currentPerCircuitA.toFixed(1)), 'Conductor Loading (%)', Number(ehvResult.conductorLoadingPct.toFixed(1))],
    ['R Applied (Ohm/km)', Number(ehvResult.rAppliedOhmPerKm.toFixed(4)), 'EHV Power Loss (kW)', Number(ehvResult.powerLossKw.toFixed(2))],
    ['EHV Loss (%)', Number(ehvResult.lossPercent.toFixed(3)), 'Annual EHV Loss (MWh)', Number(ehvResult.annualEnergyLossMwh.toFixed(2))],
  ];
  const wsPssEhv = XLSX.utils.aoa_to_sheet(pssEhvRows);
  XLSX.utils.book_append_sheet(wb, wsPssEhv, 'PSS_and_220kV_EHV');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const safeName = config.details.name.replace(/[^a-z0-9_-]/gi, '_');
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${safeName}_33kV_Loss_Schedules.xlsx`
  );
}

export function exportReportPdf(
  state: ProjectDataSnapshot,
  calc: CalculationSnapshot
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { config } = state;
  const { totals, pssResult, ehvResult } = calc;

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(`${config.details.name} — 33 kV Overhead Collector Loss Report`, 14, 15);

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Location: ${config.details.location}, ${config.details.state} | Client: ${config.details.developerClient} | Rev: ${config.details.designRevision} | PF: ${config.electrical.powerFactor} | Temp: ${config.calculation.targetConductorTempC}°C | LLF: ${totals.llfUsed.toFixed(4)} (${totals.llfFormulaLabel})`,
    14,
    21
  );
  doc.text(
    `Scope: 33 kV overhead collector design & electrical loss calculation only (underground collector cable design excluded).`,
    14,
    26
  );

  // Overall Summary Table
  autoTable(doc, {
    startY: 31,
    head: [['Component', 'Power Loss (kW)', 'Annual Energy (MWh)', 'Loss %', 'Notes']],
    body: [
      ['WTG Unit Transformers & Internal', totals.wtgTxAndInternalLossKw.toFixed(2), totals.wtgTxAndInternalLossMwh.toFixed(2), `${(totals.totalInstalledMw > 0 ? (totals.wtgTxAndInternalLossKw / (totals.totalInstalledMw * 1000)) * 100 : 0).toFixed(3)}%`, `${totals.activeWtgCount} active WTGs (${totals.notRequiredWtgCount} Not Required excluded)`],
      ['33 kV Overhead Collector Lines', totals.collector33kVLossKw.toFixed(2), totals.collector33kVLossMwh.toFixed(2), `${totals.collector33kVLossPct.toFixed(3)}%`, `${calc.feederResults.filter(f => f.status === 'active').length} active feeders`],
      ['PSS Step-Up Transformers', totals.pssLossKw.toFixed(2), totals.pssLossMwh.toFixed(2), `${totals.pssLossPct.toFixed(3)}%`, `${pssResult.numTransformers} × ${state.pss.txRatingMva} MVA @ ${pssResult.loadingPct.toFixed(1)}% load`],
      ['220 kV EHV Line (Separate)', totals.ehv220LossKw.toFixed(2), totals.ehv220LossMwh.toFixed(2), `${totals.ehv220LossPct.toFixed(3)}%`, ehvResult.enabled ? `${ehvResult.designLengthKm.toFixed(2)} km design length` : 'Disabled'],
      ['TOTAL PROJECT LOSSES', totals.overallLossKw.toFixed(2), totals.overallLossMwh.toFixed(2), `${totals.overallLossPct.toFixed(3)}%`, `${totals.totalInstalledMw.toFixed(2)} MW installed`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [3, 105, 161], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });

  // Feeder Summary Table
  const afterOverallY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  autoTable(doc, {
    startY: afterOverallY,
    head: [['Feeder', 'Status', 'WTGs', 'MW', 'Meas. km', 'Design km', 'Max I (A)', 'Loss (kW)', 'Loss %', 'Annual (MWh)']],
    body: calc.feederResults.map((f) => [
      f.feederName,
      f.status === 'active' ? 'Active' : 'Not Required',
      f.activeWtgCount,
      f.totalCapacityMw.toFixed(2),
      f.totalMeasuredLengthKm.toFixed(3),
      f.totalDesignLengthKm.toFixed(3),
      f.maxCurrentA.toFixed(1),
      f.totalPowerLossKw.toFixed(2),
      `${f.lossPercent.toFixed(3)}%`,
      f.annualEnergyLossMwh.toFixed(2),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });

  // Page 2: Section Detail
  doc.addPage();
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('33 kV Line-Section Calculation Schedule', 14, 14);
  autoTable(doc, {
    startY: 18,
    head: [['Section', 'Feeder', 'From -> To', 'Meas. km', 'Buf %', 'Design km', 'MW', 'I (A)', 'Conductor', 'Cfg', 'Temp °C', 'Load %', 'Loss (kW)']],
    body: calc.sectionResults.map((s) => [
      s.sectionId,
      s.feederName,
      `${s.fromLabel} -> ${s.toLabel}`,
      s.measuredLengthKm.toFixed(3),
      `${s.bufferPct}%`,
      s.designLengthKm.toFixed(3),
      s.downstreamMw.toFixed(2),
      s.totalCurrentA.toFixed(1),
      s.conductorName.split(' ')[1] ?? s.conductorName,
      s.circuitConfig,
      `${s.appliedTempC}°C`,
      `${s.maxConductorLoadingPct.toFixed(1)}%`,
      s.powerLossKw.toFixed(2),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [3, 105, 161], fontSize: 7 },
    bodyStyles: { fontSize: 7 },
  });

  const safeName = config.details.name.replace(/[^a-z0-9_-]/gi, '_');
  doc.save(`${safeName}_33kV_Loss_Report.pdf`);
}

export function generateDrawingSvgString(
  state: ProjectDataSnapshot,
  calc: CalculationSnapshot
): string {
  const width = 1400;
  const height = 920;
  const pad = 90;

  const allPts = [
    { lat: state.pss.lat, lng: state.pss.lng },
    ...state.wtgs.map((w) => ({ lat: w.lat, lng: w.lng })),
    ...state.referenceLayers.boundaries.flatMap((b) => b.points),
  ];

  const origin = { lat: state.pss.lat, lng: state.pss.lng };
  const projected = allPts.map((p) => projectToMeters(p, origin));
  const xs = projected.map((p) => p.x);
  const ys = projected.map((p) => p.y);
  const minX = Math.min(...xs, -2000);
  const maxX = Math.max(...xs, 2000);
  const minY = Math.min(...ys, -2000);
  const maxY = Math.max(...ys, 2000);

  const spanX = Math.max(500, maxX - minX);
  const spanY = Math.max(500, maxY - minY);
  const drawW = width - pad * 2 - 260; // room on right for legend/title block
  const drawH = height - pad * 2;
  const scale = Math.min(drawW / spanX, drawH / spanY);

  const toSvg = (lat: number, lng: number) => {
    const m = projectToMeters({ lat, lng }, origin);
    const x = pad + (m.x - minX) * scale;
    const y = height - pad - (m.y - minY) * scale;
    return { x, y };
  };

  const secMap = new Map(calc.sectionResults.map((s) => [s.sectionId, s]));
  const feederMap = new Map(state.feeders.map((f) => [f.id, f]));

  const boundaryPaths = state.referenceLayers.boundaries
    .map((b) => {
      const d = b.points
        .map((p, idx) => {
          const s = toSvg(p.lat, p.lng);
          return `${idx === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
        })
        .join(' ');
      return `<path d="${d}" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="8 5" />`;
    })
    .join('\n');

  const roadPaths = state.referenceLayers.roads
    .map((r) => {
      const d = r.points
        .map((p, idx) => {
          const s = toSvg(p.lat, p.lng);
          return `${idx === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
        })
        .join(' ');
      return `<path d="${d}" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('\n');

  const sectionPaths = state.sections
    .map((sec) => {
      const f = feederMap.get(sec.feederId);
      const sr = secMap.get(sec.id);
      const isNR = f?.status === 'not_required' || sec.status === 'not_required';
      const stroke = sr?.overloaded ? '#dc2626' : isNR ? '#94a3b8' : f?.color ?? '#0369a1';
      const d = sec.vertices
        .map((v, idx) => {
          const s = toSvg(v.lat, v.lng);
          return `${idx === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
        })
        .join(' ');
      const midPt = sec.vertices[Math.floor(sec.vertices.length / 2)];
      const prevPt = sec.vertices[Math.max(0, Math.floor(sec.vertices.length / 2) - 1)];
      const mSvg = toSvg((midPt.lat + prevPt.lat) / 2, (midPt.lng + prevPt.lng) / 2);
      const condShort = state.conductors.find((c) => c.id === sec.conductorId)?.shortCode ?? sec.conductorId;
      const lbl = `${sec.id}: ${sec.circuitConfig} ${condShort} (${sec.measuredLengthKm.toFixed(2)}km)`;
      return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${isNR ? 1.5 : 2.8}" ${isNR ? 'stroke-dasharray="5 4"' : ''} stroke-linecap="round" stroke-linejoin="round" />
      <text x="${mSvg.x.toFixed(1)}" y="${(mSvg.y - 6).toFixed(1)}" font-family="JetBrains Mono, monospace" font-size="9" fill="#334155" text-anchor="middle">${lbl}</text>`;
    })
    .join('\n');

  const wtgNodes = state.wtgs
    .map((w) => {
      const s = toSvg(w.lat, w.lng);
      const f = w.feederId ? feederMap.get(w.feederId) : null;
      const fill = w.status === 'not_required' ? '#cbd5e1' : f?.color ?? '#475569';
      return `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="7" fill="${fill}" stroke="#ffffff" stroke-width="2" />
      <text x="${s.x.toFixed(1)}" y="${(s.y + 18).toFixed(1)}" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="600" fill="#0f172a" text-anchor="middle">${w.name}${w.status === 'not_required' ? ' (NR)' : ''}</text>`;
    })
    .join('\n');

  const pssSvg = toSvg(state.pss.lat, state.pss.lng);
  const scaleMeters = 1000;
  const scalePx = scaleMeters * scale;

  const legendItems = calc.feederResults
    .map((f, i) => {
      const y = 170 + i * 26;
      return `<rect x="1140" y="${y - 9}" width="18" height="4" fill="${f.status === 'not_required' ? '#94a3b8' : f.color}" />
      <text x="1166" y="${y - 4}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" fill="#0f172a">${f.feederName} (${f.totalCapacityMw.toFixed(1)} MW)</text>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width:100%;height:auto;display:block;">
  <rect width="${width}" height="${height}" fill="#ffffff" />
  <rect x="20" y="20" width="${width - 40}" height="${height - 40}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
  <rect x="1120" y="20" width="260" height="${height - 40}" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />

  ${boundaryPaths}
  ${roadPaths}
  ${sectionPaths}
  ${wtgNodes}

  <rect x="${(pssSvg.x - 10).toFixed(1)}" y="${(pssSvg.y - 10).toFixed(1)}" width="20" height="20" fill="#0f172a" stroke="#ffffff" stroke-width="2" />
  <text x="${pssSvg.x.toFixed(1)}" y="${(pssSvg.y + 24).toFixed(1)}" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">${state.pss.name}</text>

  <!-- North Arrow -->
  <g transform="translate(1070, 70)">
    <circle cx="0" cy="0" r="22" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2" />
    <polygon points="0,-16 -6,6 0,2 6,6" fill="#0f172a" />
    <text x="0" y="16" font-family="Plus Jakarta Sans, sans-serif" font-size="9" font-weight="700" fill="#0f172a" text-anchor="middle">N</text>
  </g>

  <!-- Scale Bar -->
  <g transform="translate(50, ${height - 55})">
    <line x1="0" y1="0" x2="${scalePx.toFixed(1)}" y2="0" stroke="#0f172a" stroke-width="2.5" />
    <line x1="0" y1="-5" x2="0" y2="5" stroke="#0f172a" stroke-width="2" />
    <line x1="${scalePx.toFixed(1)}" y1="-5" x2="${scalePx.toFixed(1)}" y2="5" stroke="#0f172a" stroke-width="2" />
    <text x="${(scalePx / 2).toFixed(1)}" y="-8" font-family="JetBrains Mono, monospace" font-size="10" fill="#0f172a" text-anchor="middle">1.0 km</text>
  </g>

  <!-- Title Block & Legend -->
  <text x="1140" y="55" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="700" fill="#0f172a">33 kV Collector Layout</text>
  <text x="1140" y="75" font-family="Plus Jakarta Sans, sans-serif" font-size="11" fill="#475569">${state.config.details.name}</text>
  <text x="1140" y="92" font-family="Plus Jakarta Sans, sans-serif" font-size="10" fill="#64748b">${state.config.details.location}, ${state.config.details.state}</text>
  <line x1="1140" y1="108" x2="1360" y2="108" stroke="#e2e8f0" />
  <text x="1140" y="132" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" fill="#0f172a">Feeder Legend</text>
  ${legendItems}

  <line x1="1140" y1="460" x2="1360" y2="460" stroke="#e2e8f0" />
  <text x="1140" y="485" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" fill="#0f172a">Electrical Basis</text>
  <text x="1140" y="505" font-family="JetBrains Mono, monospace" font-size="10" fill="#334155">Voltage: ${state.config.electrical.nominalVoltageKv} kV | PF: ${state.config.electrical.powerFactor}</text>
  <text x="1140" y="522" font-family="JetBrains Mono, monospace" font-size="10" fill="#334155">Cond Temp: ${state.config.calculation.targetConductorTempC}°C</text>
  <text x="1140" y="539" font-family="JetBrains Mono, monospace" font-size="10" fill="#334155">Default Buffer: ${state.config.network.defaultBufferPct}%</text>
  <text x="1140" y="556" font-family="JetBrains Mono, monospace" font-size="10" fill="#334155">33kV Loss: ${calc.totals.collector33kVLossKw.toFixed(1)} kW (${calc.totals.collector33kVLossPct.toFixed(2)}%)</text>
</svg>`;
}

export function exportDrawingSvg(
  state: ProjectDataSnapshot,
  calc: CalculationSnapshot
) {
  const svg = generateDrawingSvgString(state, calc);
  const safeName = state.config.details.name.replace(/[^a-z0-9_-]/gi, '_');
  triggerDownload(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    `${safeName}_33kV_Feeder_Drawing.svg`
  );
}
