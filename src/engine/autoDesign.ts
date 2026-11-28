import { FEEDER_COLORS } from '../data/catalog';
import {
  CircuitConfigCode,
  CorridorMergeMode,
  Feeder,
  FeederConductorPreset,
  GeoPoint,
  LineSection,
  ProjectDataSnapshot,
  SharedTowerArrangement,
  WtgNode,
} from '../types/grid';
import { calculateThreePhaseCurrentA, getEffectiveWtgParams } from './electrical';
import {
  bearingDeg,
  closestPointOnSegment,
  haversineKm,
  polylineLengthKm,
  projectToMeters,
  unprojectFromMeters,
} from './geo';

export interface AutoDesignOptions {
  targetScope: 'all_active' | 'selected_only' | 'unassigned_only';
  maxFeederMw: number;
  maxFeederCurrentA: number;
  maxWtgsPerFeeder: number;
  conductorRule: FeederConductorPreset;
  dogMaxMw: number;
  pantherMaxMw: number;
  lightConductorId: string;
  heavyConductorId: string;
  defaultCircuitConfig: CircuitConfigCode;
  corridorMergeMode: CorridorMergeMode;
  useRoadGuidance: boolean;
}

function selectConductorAndConfig(
  downstreamMw: number,
  options: AutoDesignOptions,
  dogFallback: string,
  pantherFallback: string
): { conductorId: string; circuitConfig: CircuitConfigCode } {
  const lightId = options.lightConductorId || dogFallback;
  const heavyId = options.heavyConductorId || pantherFallback;

  if (options.conductorRule === 'force_dog') {
    return { conductorId: lightId, circuitConfig: 'SC' };
  }
  if (options.conductorRule === 'force_panther') {
    return { conductorId: heavyId, circuitConfig: 'SC' };
  }
  if (options.conductorRule === 'force_dc_panther') {
    return { conductorId: heavyId, circuitConfig: 'DC' };
  }

  // Auto by configurable MW capacity bands:
  // Up to dogMaxMw (e.g. 10-15 MW) -> SC Dog
  // dogMaxMw to pantherMaxMw (e.g. 15-30 MW or 10-25 MW) -> SC Panther
  // Above pantherMaxMw -> DC Panther
  if (downstreamMw <= options.dogMaxMw) {
    return { conductorId: lightId, circuitConfig: 'SC' };
  }
  if (downstreamMw <= options.pantherMaxMw) {
    return { conductorId: heavyId, circuitConfig: 'SC' };
  }
  return { conductorId: heavyId, circuitConfig: 'DC' };
}

/**
 * Generates automatic tentative feeders & preliminary routes around PSS.
 * - Excludes Not Required WTGs.
 * - Groups nearby WTGs by angular sector + feeder MW/current/WTG count limits.
 * - Supports per-feeder conductor rules (Auto by MW thresholds, Dog, Panther, DC Panther).
 * - Supports merging 2 feeders on a DC Panther corridor or up to 4 feeders on an MCT3/MCT4 corridor into PSS.
 */
export function generateAutomaticTentativeFeeders(
  state: ProjectDataSnapshot,
  options: AutoDesignOptions
): ProjectDataSnapshot {
  const next: ProjectDataSnapshot = structuredClone(state);
  const wtgModelMap = new Map(next.wtgModels.map((m) => [m.id, m]));
  const pssPoint: GeoPoint = { lat: next.pss.lat, lng: next.pss.lng };

  // Determine candidate WTGs (NEVER include Not Required WTGs)
  const candidates = next.wtgs.filter((w) => {
    if (w.status === 'not_required') return false;
    if (options.targetScope === 'selected_only') return w.selected;
    if (options.targetScope === 'unassigned_only') return !w.feederId;
    return true;
  });

  if (candidates.length === 0) {
    return next;
  }

  if (options.targetScope === 'all_active') {
    next.feeders = [];
    next.sections = [];
    next.junctions = [];
    for (const w of next.wtgs) {
      w.feederId = null;
    }
  } else if (options.targetScope === 'selected_only') {
    const candIds = new Set(candidates.map((c) => c.id));
    next.sections = next.sections.filter(
      (s) => !candIds.has(s.fromNodeId) && !candIds.has(s.toNodeId)
    );
    for (const w of next.wtgs) {
      if (candIds.has(w.id)) w.feederId = null;
    }
    const activeFeederIds = new Set(next.sections.map((s) => s.feederId));
    next.feeders = next.feeders.filter((f) => activeFeederIds.has(f.id));
  }

  // Sort candidates by bearing around PSS so sectors stay spatially cohesive
  const getMw = (w: WtgNode) => getEffectiveWtgParams(w, wtgModelMap.get(w.modelId)).ratedMw;
  const sorted = [...candidates].sort((a, b) => {
    const ba = bearingDeg(pssPoint, { lat: a.lat, lng: a.lng });
    const bb = bearingDeg(pssPoint, { lat: b.lat, lng: b.lng });
    return ba - bb;
  });

  // Pack into clusters respecting maxFeederMw, maxFeederCurrentA, maxWtgsPerFeeder
  const clusters: WtgNode[][] = [];
  let currentCluster: WtgNode[] = [];
  let currentMw = 0;

  for (const w of sorted) {
    const mw = getMw(w);
    const nextMw = currentMw + mw;
    const nextCurrentA = calculateThreePhaseCurrentA(
      nextMw * 1000,
      next.config.electrical.nominalVoltageKv,
      next.config.electrical.powerFactor
    );

    const exceeds =
      currentCluster.length > 0 &&
      (currentCluster.length >= options.maxWtgsPerFeeder ||
        nextMw > options.maxFeederMw ||
        nextCurrentA > options.maxFeederCurrentA);

    if (exceeds) {
      clusters.push(currentCluster);
      currentCluster = [w];
      currentMw = mw;
    } else {
      currentCluster.push(w);
      currentMw = nextMw;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const hasRoadData = options.useRoadGuidance && next.referenceLayers.roads.length > 0;
  const dogCond = next.conductors.find((c) => c.shortCode.toLowerCase().includes('dog'));
  const pantherCond = next.conductors.find((c) => c.shortCode.toLowerCase().includes('panther'));
  const dogFallback = dogCond?.id ?? next.conductors[0]?.id ?? 'cond-dog-75';
  const pantherFallback = pantherCond?.id ?? dogFallback;

  const existingFeederNums = next.feeders.map((f) => {
    const m = f.id.match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  });
  let feederNum = existingFeederNums.length > 0 ? Math.max(...existingFeederNums) + 1 : 1;

  // Build feeder objects + internal MST edges per cluster
  interface PlannedFeeder {
    feeder: Feeder;
    cluster: WtgNode[];
    totalMw: number;
    meanBearing: number;
    entryWtg: WtgNode;
    internalEdges: { fromId: string; toId: string; downstreamMw: number }[];
  }

  const plannedFeeders: PlannedFeeder[] = [];

  for (const cluster of clusters) {
    const feederId = `F-${String(feederNum).padStart(2, '0')}`;
    const feederColor = FEEDER_COLORS[(feederNum - 1) % FEEDER_COLORS.length];
    feederNum++;

    const totalMw = cluster.reduce((s, w) => s + getMw(w), 0);
    const feeder: Feeder = {
      id: feederId,
      name: `Feeder ${feederId.replace('F-', '')} (Auto)`,
      color: feederColor,
      status: 'active',
      pssId: next.pss.id,
      bufferOverridePct: null,
      routingNote: hasRoadData
        ? 'Preliminary auto-route with road-corridor proximity guidance (editable)'
        : 'Preliminary radial auto-route (no verified road alignment claimed; redraw manually as needed)',
    };
    next.feeders.push(feeder);

    for (const cw of cluster) {
      const target = next.wtgs.find((x) => x.id === cw.id);
      if (target) target.feederId = feederId;
    }

    // Closest WTG in cluster to PSS acts as feeder entry node
    const sortedByPssDist = [...cluster].sort(
      (a, b) =>
        haversineKm(pssPoint, { lat: a.lat, lng: a.lng }) -
        haversineKm(pssPoint, { lat: b.lat, lng: b.lng })
    );
    const entryWtg = sortedByPssDist[0];

    // Build internal MST among cluster WTGs rooted at entryWtg
    const inTree = new Set<string>([entryWtg.id]);
    const remaining = new Set(cluster.filter((w) => w.id !== entryWtg.id).map((w) => w.id));
    const nodePosMap = new Map<string, GeoPoint>(
      cluster.map((cw) => [cw.id, { lat: cw.lat, lng: cw.lng }])
    );

    const edges: { fromId: string; toId: string }[] = [];
    while (remaining.size > 0) {
      let bestFrom = entryWtg.id;
      let bestTo = '';
      let bestDist = Infinity;

      for (const u of inTree) {
        const pu = nodePosMap.get(u)!;
        for (const v of remaining) {
          const pv = nodePosMap.get(v)!;
          const d = haversineKm(pu, pv);
          if (d < bestDist) {
            bestDist = d;
            bestFrom = u;
            bestTo = v;
          }
        }
      }
      if (!bestTo) break;
      edges.push({ fromId: bestFrom, toId: bestTo });
      inTree.add(bestTo);
      remaining.delete(bestTo);
    }

    const childrenMap = new Map<string, string[]>();
    for (const e of edges) {
      if (!childrenMap.has(e.fromId)) childrenMap.set(e.fromId, []);
      childrenMap.get(e.fromId)!.push(e.toId);
    }
    const subtreeMw = (nodeId: string): number => {
      const w = cluster.find((x) => x.id === nodeId);
      let sum = w ? getMw(w) : 0;
      for (const ch of childrenMap.get(nodeId) ?? []) sum += subtreeMw(ch);
      return sum;
    };

    const internalEdges = edges.map((e) => ({
      ...e,
      downstreamMw: subtreeMw(e.toId),
    }));

    const avgLat = cluster.reduce((s, w) => s + w.lat, 0) / cluster.length;
    const avgLng = cluster.reduce((s, w) => s + w.lng, 0) / cluster.length;

    plannedFeeders.push({
      feeder,
      cluster,
      totalMw,
      meanBearing: bearingDeg(pssPoint, { lat: avgLat, lng: avgLng }),
      entryWtg,
      internalEdges,
    });
  }

  // Helper to create a section with optional road-bend guidance
  const pushSection = (
    feederId: string,
    secIdx: number,
    fromId: string,
    toId: string,
    pFrom: GeoPoint,
    pTo: GeoPoint,
    downstreamMw: number,
    sharedTower?: {
      arrangement: SharedTowerArrangement;
      config: CircuitConfigCode;
      corridorId: string;
      lateralOffsetMeters: number;
      viaPoints?: GeoPoint[];
    }
  ) => {
    const vertices: GeoPoint[] = [pFrom];

    if (sharedTower?.viaPoints && sharedTower.viaPoints.length > 0) {
      // Slight lateral offset for shared corridor visualization so parallel feeder circuits don't overlap identically
      const fm = projectToMeters(pFrom, pssPoint);
      const tm = projectToMeters(pTo, pssPoint);
      const dx = tm.x - fm.x;
      const dy = tm.y - fm.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (const vp of sharedTower.viaPoints) {
        const vm = projectToMeters(vp, pssPoint);
        vertices.push(
          unprojectFromMeters(
            vm.x + nx * sharedTower.lateralOffsetMeters,
            vm.y + ny * sharedTower.lateralOffsetMeters,
            pssPoint
          )
        );
      }
    } else if (hasRoadData) {
      const mid: GeoPoint = {
        lat: (pFrom.lat + pTo.lat) / 2,
        lng: (pFrom.lng + pTo.lng) / 2,
      };
      let nearestRoadPt: GeoPoint | null = null;
      let minRoadDistM = 450;
      for (const road of next.referenceLayers.roads) {
        for (let ri = 1; ri < road.points.length; ri++) {
          const res = closestPointOnSegment(mid, road.points[ri - 1], road.points[ri], pssPoint);
          if (res.distMeters < minRoadDistM) {
            minRoadDistM = res.distMeters;
            nearestRoadPt = res.point;
          }
        }
      }
      if (
        nearestRoadPt &&
        haversineKm(pFrom, nearestRoadPt) > 0.05 &&
        haversineKm(nearestRoadPt, pTo) > 0.05
      ) {
        vertices.push(nearestRoadPt);
      }
    }

    vertices.push(pTo);

    const sel = selectConductorAndConfig(
      downstreamMw,
      options,
      dogFallback,
      pantherFallback
    );

    const sec: LineSection = {
      id: `${feederId.replace('-', '')}-S${secIdx}`,
      feederId,
      fromNodeId: fromId,
      toNodeId: toId,
      vertices,
      measuredLengthKm: polylineLengthKm(vertices),
      bufferOverridePct: null,
      conductorId: sharedTower ? options.heavyConductorId || pantherFallback : sel.conductorId,
      circuitConfig: sharedTower ? sharedTower.config : sel.circuitConfig,
      sharedTowerArrangement: sharedTower?.arrangement ?? 'dedicated',
      sharedCorridorId: sharedTower?.corridorId,
      status: 'active',
    };
    next.sections.push(sec);
  };

  // Emit internal cluster sections for every feeder
  const feederSecCounter = new Map<string, number>();
  const nextSecIdx = (fid: string) => {
    const c = (feederSecCounter.get(fid) ?? 0) + 1;
    feederSecCounter.set(fid, c);
    return c;
  };

  for (const pf of plannedFeeders) {
    for (const e of pf.internalEdges) {
      const wFrom = pf.cluster.find((w) => w.id === e.fromId)!;
      const wTo = pf.cluster.find((w) => w.id === e.toId)!;
      pushSection(
        pf.feeder.id,
        nextSecIdx(pf.feeder.id),
        e.fromId,
        e.toId,
        { lat: wFrom.lat, lng: wFrom.lng },
        { lat: wTo.lat, lng: wTo.lng },
        e.downstreamMw
      );
    }
  }

  // Group feeders into PSS corridors depending on corridorMergeMode
  const groupSize =
    options.corridorMergeMode === 'merge_mct4'
      ? 4
      : options.corridorMergeMode === 'merge_dc'
      ? 2
      : 1;

  for (let i = 0; i < plannedFeeders.length; i += groupSize) {
    const group = plannedFeeders.slice(i, i + groupSize);

    if (group.length <= 1) {
      const pf = group[0];
      pushSection(
        pf.feeder.id,
        nextSecIdx(pf.feeder.id),
        next.pss.id,
        pf.entryWtg.id,
        pssPoint,
        { lat: pf.entryWtg.lat, lng: pf.entryWtg.lng },
        pf.totalMw
      );
      continue;
    }

    // Create a shared Corridor Merge Junction 0.6-1.1 km out from PSS along the dominant corridor axis
    const entryMeters = group.map((pf) =>
      projectToMeters({ lat: pf.entryWtg.lat, lng: pf.entryWtg.lng }, pssPoint)
    );
    const avgEntryM = entryMeters.reduce(
      (acc, m) => ({ x: acc.x + m.x / group.length, y: acc.y + m.y / group.length }),
      { x: 0, y: 0 }
    );
    const avgRadiusM =
      entryMeters.reduce((sum, m) => sum + Math.hypot(m.x, m.y), 0) / group.length;
    let dirX = avgEntryM.x;
    let dirY = avgEntryM.y;
    let dirLen = Math.hypot(dirX, dirY);

    // If opposing feeders cancel out around PSS, anchor corridor exit toward closest entry WTG
    if (dirLen < 350) {
      const closestM = [...entryMeters].sort(
        (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)
      )[0];
      dirX = closestM?.x ?? 0;
      dirY = closestM?.y ?? 800;
      dirLen = Math.hypot(dirX, dirY) || 1;
    }

    const trunkDistM = Math.max(600, Math.min(1150, avgRadiusM * 0.45));
    const ux = dirX / dirLen;
    const uy = dirY / dirLen;
    const mergePt = unprojectFromMeters(ux * trunkDistM, uy * trunkDistM, pssPoint);
    const corridorId = `CORR-${Math.floor(i / groupSize) + 1}`;
    const towerCfg: CircuitConfigCode =
      group.length === 2 ? 'DC' : group.length === 3 ? 'MCT3' : 'MCT4';
    const arrangement: SharedTowerArrangement =
      group.length === 2
        ? 'shared_dc'
        : group.length === 3
        ? 'shared_mct3'
        : 'shared_mct4';

    group.forEach((pf, gIdx) => {
      const jId = `J-${corridorId}-${pf.feeder.id}`;
      next.junctions.push({
        id: jId,
        name: `${corridorId} (${towerCfg})`,
        lat: mergePt.lat,
        lng: mergePt.lng,
        feederId: pf.feeder.id,
      });

      pf.feeder.routingNote = `${towerCfg} shared corridor (${group.length} feeders merged into PSS on ${corridorId})`;

      const midBend = unprojectFromMeters(ux * trunkDistM * 0.5, uy * trunkDistM * 0.5, pssPoint);
      const offsetM = (gIdx - (group.length - 1) / 2) * 28;

      // Trunk from PSS -> Merge Junction (shared multi-circuit tower)
      pushSection(
        pf.feeder.id,
        nextSecIdx(pf.feeder.id),
        next.pss.id,
        jId,
        pssPoint,
        mergePt,
        pf.totalMw,
        {
          arrangement,
          config: towerCfg,
          corridorId,
          lateralOffsetMeters: offsetM,
          viaPoints: [midBend],
        }
      );

      // Lead from Merge Junction -> Feeder Entry WTG
      pushSection(
        pf.feeder.id,
        nextSecIdx(pf.feeder.id),
        jId,
        pf.entryWtg.id,
        mergePt,
        { lat: pf.entryWtg.lat, lng: pf.entryWtg.lng },
        pf.totalMw
      );
    });
  }

  return next;
}
