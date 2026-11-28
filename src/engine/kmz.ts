import JSZip from 'jszip';
import { FEEDER_COLORS } from '../data/catalog';
import {
  CircuitConfigCode,
  Feeder,
  GeoPoint,
  JunctionNode,
  LineSection,
  ProjectDataSnapshot,
  ReferenceLayers,
  WtgNode,
} from '../types/grid';
import { haversineKm, isValidCoordinate, polylineLengthKm } from './geo';

export type KmlLineImportMode = 'auto' | 'all_33kv' | 'all_roads';

export interface KmzParseOptions {
  lineImportMode?: KmlLineImportMode;
  defaultConductorId?: string;
  defaultCircuitConfig?: CircuitConfigCode;
  fallbackPss?: GeoPoint;
}

export interface KmzImportDiagnostics {
  wtgsImported: number;
  pssUpdated: boolean;
  boundariesImported: number;
  roadsImported: number;
  sectionsImported: number;
  feedersCreated: number;
  existingWtgsImported: number;
  warnings: string[];
  errors: string[];
}

export interface KmzImportResult {
  rawKmlText: string;
  wtgs: WtgNode[];
  pssCoords?: GeoPoint & { name?: string };
  feeders: Feeder[];
  sections: LineSection[];
  junctions: JunctionNode[];
  referenceLayers: ReferenceLayers;
  diagnostics: KmzImportDiagnostics;
}

function parseCoordinatesString(raw: string): GeoPoint[] {
  const tokens = raw.trim().split(/\s+/);
  const pts: GeoPoint[] = [];
  for (const tok of tokens) {
    const parts = tok.split(',');
    if (parts.length >= 2) {
      const lng = parseFloat(parts[0]);
      const lat = parseFloat(parts[1]);
      if (isValidCoordinate(lat, lng)) {
        pts.push({ lat, lng });
      }
    }
  }
  return pts;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function inferConductorAndConfigFromLabel(
  label: string,
  defaultConductorId: string,
  defaultCircuitConfig: CircuitConfigCode
): { conductorId: string; circuitConfig: CircuitConfigCode } {
  const l = label.toLowerCase();
  let conductorId = defaultConductorId;
  if (l.includes('panther')) conductorId = 'cond-panther-75';
  else if (l.includes('dog')) conductorId = 'cond-dog-75';
  else if (l.includes('zebra')) conductorId = 'cond-zebra-75';
  else if (l.includes('aaac')) conductorId = 'cond-aaac-232-75';

  let circuitConfig: CircuitConfigCode = defaultCircuitConfig;
  if (l.includes('mct4') || l.includes('mct-4')) circuitConfig = 'MCT4';
  else if (l.includes('mct3') || l.includes('mct-3')) circuitConfig = 'MCT3';
  else if (/\bdc\b|double/i.test(l)) circuitConfig = 'DC';
  else if (/\bsc\b|single/i.test(l)) circuitConfig = 'SC';

  return { conductorId, circuitConfig };
}

function isLikelyCollector33kVLine(rawName: string, folderCtx: string): boolean {
  const combined = `${folderCtx} ${rawName}`.toLowerCase();
  const looksLikeRoad = /\b(road|track|highway|path|access|haul|street|village|dwelling)\b/i.test(
    combined
  );
  if (looksLikeRoad && !/33\s*kv|feeder|collector/i.test(combined)) return false;

  return /\b(33\s*kv|feeder|collector|oh\s*line|line\s*section|circuit|ckt|string|panther|dog|zebra|conductor|f-?\d+|s-?\d+)\b/i.test(
    combined
  );
}

function buildSectionsFromRawPolylines(
  rawLines: {
    name: string;
    folderName: string;
    folderCtx: string;
    points: GeoPoint[];
  }[],
  wtgs: WtgNode[],
  pssCoord: GeoPoint,
  pssId: string,
  defaultConductorId: string,
  defaultCircuitConfig: CircuitConfigCode
): { feeders: Feeder[]; sections: LineSection[]; junctions: JunctionNode[] } {
  if (rawLines.length === 0) {
    return { feeders: [], sections: [], junctions: [] };
  }

  const feeders: Feeder[] = [];
  const feederMap = new Map<string, Feeder>();
  const junctions: JunctionNode[] = [];
  const sections: LineSection[] = [];

  const getOrCreateFeeder = (rawLabel: string): Feeder => {
    const clean = rawLabel.trim() || 'Feeder 01 (Imported)';
    if (feederMap.has(clean)) return feederMap.get(clean)!;
    const num = feeders.length + 1;
    const id = `F-${String(num).padStart(2, '0')}`;
    const f: Feeder = {
      id,
      name: clean,
      color: FEEDER_COLORS[(num - 1) % FEEDER_COLORS.length],
      status: 'active',
      pssId,
      bufferOverridePct: null,
      routingNote: 'Imported 33 kV line from KMZ/KML',
    };
    feeders.push(f);
    feederMap.set(clean, f);
    return f;
  };

  const snapOrCreateNode = (
    pt: GeoPoint,
    feederId: string
  ): { id: string; pt: GeoPoint } => {
    const snapKm = 0.18; // 180 m snap tolerance to PSS / WTG
    if (haversineKm(pt, pssCoord) <= snapKm) {
      return { id: pssId, pt: { ...pssCoord } };
    }
    let bestWtg: WtgNode | null = null;
    let bestWtgDist = snapKm;
    for (const w of wtgs) {
      const d = haversineKm(pt, { lat: w.lat, lng: w.lng });
      if (d < bestWtgDist) {
        bestWtgDist = d;
        bestWtg = w;
      }
    }
    if (bestWtg) {
      return { id: bestWtg.id, pt: { lat: bestWtg.lat, lng: bestWtg.lng } };
    }

    let bestJ: JunctionNode | null = null;
    let bestJDist = 0.08; // 80 m junction reuse
    for (const j of junctions) {
      const d = haversineKm(pt, { lat: j.lat, lng: j.lng });
      if (d < bestJDist) {
        bestJDist = d;
        bestJ = j;
      }
    }
    if (bestJ) {
      return { id: bestJ.id, pt: { lat: bestJ.lat, lng: bestJ.lng } };
    }

    const jNum = junctions.length + 1;
    const jId = `J-${jNum}`;
    const jNode: JunctionNode = {
      id: jId,
      name: jId,
      lat: pt.lat,
      lng: pt.lng,
      feederId,
    };
    junctions.push(jNode);
    return { id: jId, pt: { ...pt } };
  };

  rawLines.forEach((line, idx) => {
    const feederLabel =
      line.folderName &&
      !/^(02_33kv_feeders|conductors|lines|root|document)$/i.test(line.folderName)
        ? line.folderName
        : 'Feeder 01 (Imported)';
    const feeder = getOrCreateFeeder(feederLabel);

    const startSnap = snapOrCreateNode(line.points[0], feeder.id);
    const endSnap = snapOrCreateNode(line.points[line.points.length - 1], feeder.id);

    // Ensure flow direction puts PSS (or earlier node) as fromNodeId if end is PSS
    let fromId = startSnap.id;
    let toId = endSnap.id;
    let vertices = [startSnap.pt, ...line.points.slice(1, -1), endSnap.pt];
    if (endSnap.id === pssId && startSnap.id !== pssId) {
      fromId = endSnap.id;
      toId = startSnap.id;
      vertices = [...vertices].reverse();
    }

    // Associate snapped WTGs with this feeder
    for (const w of wtgs) {
      if ((w.id === fromId || w.id === toId) && !w.feederId) {
        w.feederId = feeder.id;
      }
    }

    const inferred = inferConductorAndConfigFromLabel(
      `${line.folderCtx} ${line.name}`,
      defaultConductorId,
      defaultCircuitConfig
    );

    const secId = `${feeder.id.replace('-', '')}-S${idx + 1}`;
    sections.push({
      id: secId,
      feederId: feeder.id,
      fromNodeId: fromId,
      toNodeId: toId,
      vertices,
      measuredLengthKm: polylineLengthKm(vertices),
      bufferOverridePct: null,
      conductorId: inferred.conductorId,
      circuitConfig: inferred.circuitConfig,
      status: 'active',
    });
  });

  return { feeders, sections, junctions };
}

export function parseKmlText(
  kmlText: string,
  defaultModelId: string,
  options: KmzParseOptions = {}
): KmzImportResult {
  const {
    lineImportMode = 'auto',
    defaultConductorId = 'cond-dog-75',
    defaultCircuitConfig = 'SC',
    fallbackPss,
  } = options;

  const parser = new DOMParser();
  const doc = parser.parseFromString(kmlText, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    return {
      rawKmlText: kmlText,
      wtgs: [],
      feeders: [],
      sections: [],
      junctions: [],
      referenceLayers: { boundaries: [], roads: [], existingWtgs: [] },
      diagnostics: {
        wtgsImported: 0,
        pssUpdated: false,
        boundariesImported: 0,
        roadsImported: 0,
        sectionsImported: 0,
        feedersCreated: 0,
        existingWtgsImported: 0,
        warnings: [],
        errors: ['Invalid KML XML structure; unable to parse placemarks.'],
      },
    };
  }

  const diagnostics: KmzImportDiagnostics = {
    wtgsImported: 0,
    pssUpdated: false,
    boundariesImported: 0,
    roadsImported: 0,
    sectionsImported: 0,
    feedersCreated: 0,
    existingWtgsImported: 0,
    warnings: [],
    errors: [],
  };

  const wtgs: WtgNode[] = [];
  let pssCoords: (GeoPoint & { name?: string }) | undefined;
  const referenceLayers: ReferenceLayers = {
    boundaries: [],
    roads: [],
    existingWtgs: [],
  };
  const collectorLineCandidates: {
    name: string;
    folderName: string;
    folderCtx: string;
    points: GeoPoint[];
  }[] = [];

  const seenIds = new Set<string>();
  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));

  const getFolderNames = (el: Element): string[] => {
    const names: string[] = [];
    let cur: Element | null = el.parentElement;
    while (cur) {
      if (cur.tagName === 'Folder' || cur.tagName === 'Document') {
        const n = Array.from(cur.children).find((c) => c.tagName === 'name');
        if (n?.textContent) names.push(n.textContent.trim());
      }
      cur = cur.parentElement;
    }
    return names;
  };

  placemarks.forEach((pm, idx) => {
    const nameEl = Array.from(pm.children).find((c) => c.tagName === 'name');
    const rawName = (nameEl?.textContent ?? `PM-${idx + 1}`).trim();
    const folderNames = getFolderNames(pm);
    const folderCtx = folderNames.join(' ').toLowerCase();
    const lowerName = rawName.toLowerCase();

    const pointEl = pm.getElementsByTagName('Point')[0];
    const lineEl = pm.getElementsByTagName('LineString')[0];
    const polyEl = pm.getElementsByTagName('Polygon')[0];

    if (pointEl) {
      const coordText = pointEl.getElementsByTagName('coordinates')[0]?.textContent ?? '';
      const pts = parseCoordinatesString(coordText);
      if (pts.length === 0) {
        diagnostics.errors.push(`Placemark "${rawName}" has missing or invalid Point coordinates.`);
        return;
      }
      const pt = pts[0];

      if (
        lowerName.includes('pss') ||
        lowerName.includes('gss') ||
        lowerName.includes('substation') ||
        folderCtx.includes('pss') ||
        folderCtx.includes('substation')
      ) {
        pssCoords = { lat: pt.lat, lng: pt.lng, name: rawName };
        diagnostics.pssUpdated = true;
      } else if (lowerName.includes('existing') || folderCtx.includes('existing')) {
        referenceLayers.existingWtgs.push({
          id: `EX-${referenceLayers.existingWtgs.length + 1}`,
          name: rawName,
          lat: pt.lat,
          lng: pt.lng,
        });
        diagnostics.existingWtgsImported++;
      } else {
        let id = rawName.replace(/\s+/g, '-');
        if (seenIds.has(id)) {
          diagnostics.warnings.push(`Duplicate placemark ID "${id}" renamed automatically.`);
          id = `${id}-${idx + 1}`;
        }
        seenIds.add(id);

        const nearDup = wtgs.find(
          (existing) => haversineKm({ lat: existing.lat, lng: existing.lng }, pt) * 1000 < 15
        );
        if (nearDup) {
          diagnostics.warnings.push(
            `Placemark "${rawName}" is within 15 m of "${nearDup.name}".`
          );
        }

        wtgs.push({
          id,
          name: rawName,
          lat: pt.lat,
          lng: pt.lng,
          originalLat: pt.lat,
          originalLng: pt.lng,
          modelId: defaultModelId,
          status: 'active',
          feederId: null,
          selected: false,
        });
        diagnostics.wtgsImported++;
      }
    } else if (polyEl) {
      const coordText = polyEl.getElementsByTagName('coordinates')[0]?.textContent ?? '';
      const pts = parseCoordinatesString(coordText);
      if (pts.length >= 3) {
        referenceLayers.boundaries.push({
          id: `BND-${referenceLayers.boundaries.length + 1}`,
          name: rawName,
          points: pts,
        });
        diagnostics.boundariesImported++;
      } else {
        diagnostics.warnings.push(`Polygon "${rawName}" skipped (< 3 valid vertices).`);
      }
    } else if (lineEl) {
      const coordText = lineEl.getElementsByTagName('coordinates')[0]?.textContent ?? '';
      const pts = parseCoordinatesString(coordText);
      if (pts.length >= 2) {
        if (lowerName.includes('boundary') || folderCtx.includes('boundary')) {
          referenceLayers.boundaries.push({
            id: `BND-${referenceLayers.boundaries.length + 1}`,
            name: rawName,
            points: pts,
          });
          diagnostics.boundariesImported++;
        } else {
          const treatAs33kV =
            lineImportMode === 'all_33kv' ||
            (lineImportMode === 'auto' && isLikelyCollector33kVLine(rawName, folderCtx));

          if (treatAs33kV) {
            // Find nearest meaningful feeder folder (ignore conductor subfolder names like "SC Dog")
            const parentFolder =
              folderNames.find(
                (fn) =>
                  !/^(conductors|lines|sc |dc |mct|02_33kv)/i.test(fn) &&
                  !/^(document)$/i.test(fn)
              ) ?? folderNames[0] ?? 'Feeder 01 (Imported)';
            collectorLineCandidates.push({
              name: rawName,
              folderName: parentFolder,
              folderCtx,
              points: pts,
            });
          } else {
            referenceLayers.roads.push({
              id: `RD-${referenceLayers.roads.length + 1}`,
              name: rawName,
              points: pts,
            });
            diagnostics.roadsImported++;
          }
        }
      } else {
        diagnostics.warnings.push(`LineString "${rawName}" skipped (< 2 valid vertices).`);
      }
    }
  });

  const pssAnchor: GeoPoint = pssCoords ?? fallbackPss ?? (wtgs[0] ? { lat: wtgs[0].lat, lng: wtgs[0].lng } : { lat: 23.35, lng: 69.25 });
  const built = buildSectionsFromRawPolylines(
    collectorLineCandidates,
    wtgs,
    pssAnchor,
    'PSS-01',
    defaultConductorId,
    defaultCircuitConfig
  );
  diagnostics.sectionsImported = built.sections.length;
  diagnostics.feedersCreated = built.feeders.length;

  return {
    rawKmlText: kmlText,
    wtgs,
    pssCoords,
    feeders: built.feeders,
    sections: built.sections,
    junctions: built.junctions,
    referenceLayers,
    diagnostics,
  };
}

export async function parseKmzOrKmlFile(
  file: File,
  defaultModelId: string,
  options: KmzParseOptions = {}
): Promise<KmzImportResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.kmz')) {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const kmlFile =
      zip.file('doc.kml') ??
      Object.values(zip.files).find((f) => f.name.toLowerCase().endsWith('.kml'));
    if (!kmlFile) {
      return {
        rawKmlText: '',
        wtgs: [],
        feeders: [],
        sections: [],
        junctions: [],
        referenceLayers: { boundaries: [], roads: [], existingWtgs: [] },
        diagnostics: {
          wtgsImported: 0,
          pssUpdated: false,
          boundariesImported: 0,
          roadsImported: 0,
          sectionsImported: 0,
          feedersCreated: 0,
          existingWtgsImported: 0,
          warnings: [],
          errors: ['KMZ archive does not contain a .kml file.'],
        },
      };
    }
    const kmlText = await kmlFile.async('string');
    return parseKmlText(kmlText, defaultModelId, options);
  }

  const text = await file.text();
  return parseKmlText(text, defaultModelId, options);
}

/**
 * Converts a normal/road polyline on the map into a selectable, loss-calculated 33 kV LineSection,
 * snapping endpoints to PSS, WTGs, or Junctions within 180 m.
 */
export function convertRoadToSection(
  project: ProjectDataSnapshot,
  roadId: string,
  targetFeederId: string | 'NEW',
  conductorId: string,
  circuitConfig: CircuitConfigCode
): { nextProject: ProjectDataSnapshot; newSectionId: string | null } {
  const road = project.referenceLayers.roads.find((r) => r.id === roadId);
  if (!road || road.points.length < 2) {
    return { nextProject: project, newSectionId: null };
  }

  const next = structuredClone(project);
  let destFeederId = targetFeederId;
  if (destFeederId === 'NEW') {
    const existingNums = next.feeders.map((f) => {
      const m = f.id.match(/(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    });
    const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;
    destFeederId = `F-${String(nextNum).padStart(2, '0')}`;
    next.feeders.push({
      id: destFeederId,
      name: `Feeder ${String(nextNum).padStart(2, '0')} (${road.name})`,
      color: FEEDER_COLORS[(nextNum - 1) % FEEDER_COLORS.length],
      status: 'active',
      pssId: next.pss.id,
      bufferOverridePct: null,
      routingNote: `Converted from imported line "${road.name}"`,
    });
  }

  const snapOrCreate = (pt: GeoPoint): { id: string; pt: GeoPoint } => {
    const snapKm = 0.18;
    const pssPt = { lat: next.pss.lat, lng: next.pss.lng };
    if (haversineKm(pt, pssPt) <= snapKm) {
      return { id: next.pss.id, pt: pssPt };
    }
    let bestWtg: WtgNode | null = null;
    let bestDist = snapKm;
    for (const w of next.wtgs) {
      const d = haversineKm(pt, { lat: w.lat, lng: w.lng });
      if (d < bestDist) {
        bestDist = d;
        bestWtg = w;
      }
    }
    if (bestWtg) {
      if (!bestWtg.feederId) bestWtg.feederId = destFeederId;
      return { id: bestWtg.id, pt: { lat: bestWtg.lat, lng: bestWtg.lng } };
    }
    for (const j of next.junctions) {
      if (haversineKm(pt, { lat: j.lat, lng: j.lng }) <= 0.08) {
        return { id: j.id, pt: { lat: j.lat, lng: j.lng } };
      }
    }
    const jNum = next.junctions.length + 1;
    const jId = `J-${jNum}`;
    next.junctions.push({
      id: jId,
      name: jId,
      lat: pt.lat,
      lng: pt.lng,
      feederId: destFeederId,
    });
    return { id: jId, pt: { ...pt } };
  };

  const sSnap = snapOrCreate(road.points[0]);
  const eSnap = snapOrCreate(road.points[road.points.length - 1]);
  let fromId = sSnap.id;
  let toId = eSnap.id;
  let vertices = [sSnap.pt, ...road.points.slice(1, -1), eSnap.pt];
  if (eSnap.id === next.pss.id && sSnap.id !== next.pss.id) {
    fromId = eSnap.id;
    toId = sSnap.id;
    vertices = [...vertices].reverse();
  }

  const secNum = next.sections.filter((s) => s.feederId === destFeederId).length + 1;
  const newSectionId = `${destFeederId.replace('-', '')}-S${secNum}-CVT`;
  next.sections.push({
    id: newSectionId,
    feederId: destFeederId,
    fromNodeId: fromId,
    toNodeId: toId,
    vertices,
    measuredLengthKm: polylineLengthKm(vertices),
    bufferOverridePct: null,
    conductorId,
    circuitConfig,
    status: 'active',
  });

  next.referenceLayers.roads = next.referenceLayers.roads.filter((r) => r.id !== roadId);
  return { nextProject: next, newSectionId };
}

export function exportProjectToKml(state: ProjectDataSnapshot): string {
  const { config, pss, wtgs, feeders, sections, conductors, wtgModels, referenceLayers } = state;
  const condMap = new Map(conductors.map((c) => [c.id, c]));
  const modelMap = new Map(wtgModels.map((m) => [m.id, m]));

  const hexToKmlColor = (hex: string): string => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 'ff0369a1';
    const r = clean.slice(0, 2);
    const g = clean.slice(2, 4);
    const b = clean.slice(4, 6);
    return `ff${b}${g}${r}`;
  };

  const styles = feeders
    .map(
      (f) => `
    <Style id="style-${escapeXml(f.id)}">
      <LineStyle>
        <color>${f.status === 'not_required' ? 'ff94a3b8' : hexToKmlColor(f.color)}</color>
        <width>${f.status === 'not_required' ? 2 : 3.5}</width>
      </LineStyle>
      <IconStyle>
        <color>${f.status === 'not_required' ? 'ff94a3b8' : hexToKmlColor(f.color)}</color>
        <scale>0.95</scale>
      </IconStyle>
    </Style>`
    )
    .join('\n');

  const formatWtgPlacemark = (w: WtgNode, styleId?: string) => {
    const model = modelMap.get(w.modelId);
    const mw = w.override?.ratedMw ?? model?.ratedMw ?? 0;
    return `
        <Placemark>
          <name>${escapeXml(w.name)}${w.status === 'not_required' ? ' [Not Required]' : ''}</name>
          <description>${escapeXml(
            `WTG ID: ${w.id}\nModel: ${model ? `${model.manufacturer} ${model.model}` : w.modelId}\nRated MW: ${mw.toFixed(2)} MW\nFeeder: ${w.feederId ?? 'Unassigned'}\nStatus: ${w.status}\nOriginal Coords: ${w.originalLat.toFixed(6)}, ${w.originalLng.toFixed(6)}`
          )}</description>
          ${styleId ? `<styleUrl>#${escapeXml(styleId)}</styleUrl>` : ''}
          <Point>
            <coordinates>${w.lng.toFixed(6)},${w.lat.toFixed(6)},0</coordinates>
          </Point>
        </Placemark>`;
  };

  // Separate folder per feeder containing: WTGs + Conductor-grouped Line Sections
  const feederFolders = feeders
    .map((f) => {
      const fWtgs = wtgs.filter((w) => w.feederId === f.id);
      const fSections = sections.filter((s) => s.feederId === f.id);

      const wtgFolderXml = fWtgs
        .map((w) => formatWtgPlacemark(w, `style-${f.id}`))
        .join('\n');

      // Group sections inside this feeder by Conductor + Circuit Configuration (e.g. "DC Panther", "SC Dog")
      const byConductorType = new Map<string, typeof fSections>();
      for (const s of fSections) {
        const cond = condMap.get(s.conductorId);
        const typeLabel = `${s.circuitConfig} ${cond?.shortCode ?? s.conductorId}${
          s.sharedTowerArrangement && s.sharedTowerArrangement !== 'dedicated'
            ? ` (${s.sharedTowerArrangement.replace('shared_', 'Shared ').toUpperCase()})`
            : ''
        }`;
        if (!byConductorType.has(typeLabel)) byConductorType.set(typeLabel, []);
        byConductorType.get(typeLabel)!.push(s);
      }

      const conductorSubfoldersXml = Array.from(byConductorType.entries())
        .map(([typeLabel, list]) => {
          const secPlacemarks = list
            .map((s) => {
              const cond = condMap.get(s.conductorId);
              const coords = s.vertices
                .map((v) => `${v.lng.toFixed(6)},${v.lat.toFixed(6)},0`)
                .join(' ');
              const buf = s.bufferOverridePct ?? f.bufferOverridePct ?? config.network.defaultBufferPct;
              const designKm = s.measuredLengthKm * (1 + buf / 100);
              return `
          <Placemark>
            <name>${escapeXml(`${s.id} (${s.fromNodeId} -> ${s.toNodeId})`)}</name>
            <description>${escapeXml(
              `Feeder: ${f.name}\nConductor: ${cond?.name ?? s.conductorId} (Ref ${cond?.referenceTempC ?? 75}°C)\nConfig: ${s.circuitConfig}\nMeasured Length: ${s.measuredLengthKm.toFixed(3)} km\nBuffer: ${buf}%\nDesign Length: ${designKm.toFixed(3)} km\nStatus: ${s.status}`
            )}</description>
            <styleUrl>#style-${escapeXml(f.id)}</styleUrl>
            <LineString>
              <tessellate>1</tessellate>
              <coordinates>${coords}</coordinates>
            </LineString>
          </Placemark>`;
            })
            .join('\n');

          return `
        <Folder>
          <name>${escapeXml(typeLabel)}</name>
          ${secPlacemarks}
        </Folder>`;
        })
        .join('\n');

      return `
      <Folder>
        <name>${escapeXml(f.name)}${f.status === 'not_required' ? ' [Not Required]' : ''}</name>
        <Folder>
          <name>WTGs (${fWtgs.length})</name>
          ${wtgFolderXml}
        </Folder>
        <Folder>
          <name>Conductors &amp; Line Sections (${fSections.length})</name>
          ${conductorSubfoldersXml}
        </Folder>
      </Folder>`;
    })
    .join('\n');

  const unassignedWtgsXml = wtgs
    .filter((w) => !w.feederId)
    .map((w) => formatWtgPlacemark(w))
    .join('\n');

  const boundaryPlacemarks = referenceLayers.boundaries
    .map((b) => {
      const coords = b.points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)},0`).join(' ');
      return `
      <Placemark>
        <name>${escapeXml(b.name)}</name>
        <Polygon>
          <outerBoundaryIs>
            <LinearRing>
              <coordinates>${coords}</coordinates>
            </LinearRing>
          </outerBoundaryIs>
        </Polygon>
      </Placemark>`;
    })
    .join('\n');

  const roadPlacemarks = referenceLayers.roads
    .map((r) => {
      const coords = r.points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)},0`).join(' ');
      return `
      <Placemark>
        <name>${escapeXml(r.name)}</name>
        <LineString>
          <tessellate>1</tessellate>
          <coordinates>${coords}</coordinates>
        </LineString>
      </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(config.details.name)} — 33 kV Collector Layout</name>
    <description>${escapeXml(
      `${config.details.location}, ${config.details.state} | Rev: ${config.details.designRevision}`
    )}</description>
    ${styles}
    <Folder>
      <name>01_PSS_Substation</name>
      <Placemark>
        <name>${escapeXml(pss.name)}</name>
        <description>${escapeXml(`${pss.numTransformers} x ${pss.txRatingMva} MVA (${pss.voltageRatio})`)}</description>
        <Point>
          <coordinates>${pss.lng.toFixed(6)},${pss.lat.toFixed(6)},0</coordinates>
        </Point>
      </Placemark>
    </Folder>
    <Folder>
      <name>02_33kV_Feeders</name>
      ${feederFolders}
    </Folder>
    <Folder>
      <name>03_Unassigned_WTGs</name>
      ${unassignedWtgsXml}
    </Folder>
    <Folder>
      <name>04_Reference_Layers</name>
      <Folder>
        <name>Project_Boundary</name>
        ${boundaryPlacemarks}
      </Folder>
      <Folder>
        <name>Roads</name>
        ${roadPlacemarks}
      </Folder>
    </Folder>
  </Document>
</kml>`;
}

export async function exportProjectToKmzBlob(state: ProjectDataSnapshot): Promise<Blob> {
  const kml = exportProjectToKml(state);
  const zip = new JSZip();
  zip.file('doc.kml', kml);
  return zip.generateAsync({ type: 'blob' });
}
