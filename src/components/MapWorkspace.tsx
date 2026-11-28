import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CalculationSnapshot,
  Feeder,
  FeederZoneShapeMode,
  GeoPoint,
  JunctionNode,
  LayerVisibility,
  LineSection,
  MapBasemapMode,
  MapLayerStyleConfig,
  MapToolMode,
  PssStation,
  ReferenceLayers,
  WtgMarkerShape,
  WtgNode,
} from '../types/grid';
import {
  closestPointOnSegment,
  computeFeederZonePolygon,
  latToNormY,
  lngToNormX,
  metersPerPixelAtLat,
  normXToLng,
  normYToLat,
  polylineLengthKm,
} from '../engine/geo';
import { SelectionTarget } from './LeftNavigator';
import {
  MousePointer2,
  Spline,
  PlusCircle,
  Move,
  MinusCircle,
  Scissors,
  Ruler,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Magnet,
  Globe,
  Layers,
  X,
} from 'lucide-react';

interface MapWorkspaceProps {
  wtgs: WtgNode[];
  junctions: JunctionNode[];
  pss: PssStation;
  feeders: Feeder[];
  sections: LineSection[];
  referenceLayers: ReferenceLayers;
  layers: LayerVisibility;
  layerStyle: MapLayerStyleConfig;
  calc: CalculationSnapshot;
  selection: SelectionTarget;
  toolMode: MapToolMode;
  basemapMode: MapBasemapMode;
  focusCoord: GeoPoint | null;
  onSetToolMode: (mode: MapToolMode) => void;
  onSetBasemapMode: (mode: MapBasemapMode) => void;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  onUpdateLayerStyle: (patch: Partial<MapLayerStyleConfig>) => void;
  onSelect: (target: SelectionTarget) => void;
  onAddSection: (
    fromNodeId: string,
    toNodeId: string | null,
    vertices: GeoPoint[],
    targetFeederId?: string
  ) => void;
  onUpdateSectionVertices: (sectionId: string, vertices: GeoPoint[], commitHistory: boolean) => void;
  onSplitSection: (sectionId: string, splitPoint: GeoPoint, segIndex: number) => void;
  onToggleWtgNotRequired: (wtgId: string) => void;
  onDisconnectWtg: (wtgId: string) => void;
  onDeleteSection: (sectionId: string) => void;
  onToggleSectionNotRequired: (sectionId: string) => void;
}

interface ViewTransform {
  centerLat: number;
  centerLng: number;
  zoom: number;
}

interface ContextMenuState {
  x: number;
  y: number;
  target: { type: 'wtg' | 'section' | 'pss'; id: string };
}

function tileUrlForMode(mode: MapBasemapMode, x: number, y: number, z: number): string {
  const sub = ((x + y) % 4 + 4) % 4;
  if (mode === 'google_hybrid') {
    return `https://mt${sub}.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}`;
  }
  if (mode === 'google_sat') {
    return `https://mt${sub}.google.com/vt/lyrs=s&x=${x}&y=${y}&z=${z}`;
  }
  if (mode === 'google_terrain') {
    return `https://mt${sub}.google.com/vt/lyrs=p&x=${x}&y=${y}&z=${z}`;
  }
  if (mode === 'google_streets') {
    return `https://mt${sub}.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}`;
  }
  if (mode === 'osm') {
    return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  }
  return '';
}

function buildSmoothClosedPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 3) return '';
  const n = pts.length;
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  const start = mid(pts[n - 1], pts[0]);
  const cmds: string[] = [`M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`];
  for (let i = 0; i < n; i++) {
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % n];
    const m = mid(pCurr, pNext);
    cmds.push(`Q ${pCurr.x.toFixed(1)} ${pCurr.y.toFixed(1)} ${m.x.toFixed(1)} ${m.y.toFixed(1)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

export const MapWorkspace: React.FC<MapWorkspaceProps> = ({
  wtgs,
  junctions,
  pss,
  feeders,
  sections,
  referenceLayers,
  layers,
  layerStyle,
  calc,
  selection,
  toolMode,
  basemapMode,
  focusCoord,
  onSetToolMode,
  onSetBasemapMode,
  onToggleLayer,
  onUpdateLayerStyle,
  onSelect,
  onAddSection,
  onUpdateSectionVertices,
  onSplitSection,
  onToggleWtgNotRequired,
  onDisconnectWtg,
  onDeleteSection,
  onToggleSectionNotRequired,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const tileLayerRef = useRef<HTMLDivElement>(null);
  const svgPanGroupRef = useRef<SVGGElement>(null);
  const coordReadoutRef = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ width: 960, height: 640 });
  const [snapToRoad, setSnapToRoad] = useState(true);
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [isPanningUi, setIsPanningUi] = useState(false);
  const [cursorGeo, setCursorGeo] = useState<GeoPoint>({ lat: pss.lat, lng: pss.lng });

  const origin = useMemo(() => ({ lat: pss.lat, lng: pss.lng }), [pss.lat, pss.lng]);
  const isSatellite = basemapMode === 'google_hybrid' || basemapMode === 'google_sat';

  const computeFitView = useCallback((): ViewTransform => {
    const pts: GeoPoint[] = [
      { lat: pss.lat, lng: pss.lng },
      ...wtgs.map((w) => ({ lat: w.lat, lng: w.lng })),
      ...referenceLayers.boundaries.flatMap((b) => b.points),
    ];
    const nxs = pts.map((p) => lngToNormX(p.lng));
    const nys = pts.map((p) => latToNormY(p.lat));
    const minX = Math.min(...nxs);
    const maxX = Math.max(...nxs);
    const minY = Math.min(...nys);
    const maxY = Math.max(...nys);

    const centerLat = normYToLat((minY + maxY) / 2);
    const centerLng = normXToLng((minX + maxX) / 2);

    const spanX = Math.max(0.00008, maxX - minX);
    const spanY = Math.max(0.00008, maxY - minY);
    const padFactor = 0.8;
    const worldPxX = (size.width * padFactor) / spanX;
    const worldPxY = (size.height * padFactor) / spanY;
    const worldPx = Math.min(worldPxX, worldPxY);
    const zoom = Math.max(8, Math.min(17.5, Math.log2(worldPx / 256)));

    return { centerLat, centerLng, zoom };
  }, [pss.lat, pss.lng, wtgs, referenceLayers.boundaries, size.width, size.height]);

  const [view, setView] = useState<ViewTransform>(() => computeFitView());
  const initializedRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, entry.contentRect.width);
        const h = Math.max(300, entry.contentRect.height);
        setSize({ width: w, height: h });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!initializedRef.current && size.width > 300) {
      setView(computeFitView());
      initializedRef.current = true;
    }
  }, [size.width, computeFitView]);

  useEffect(() => {
    if (focusCoord) {
      setView((v) => ({
        ...v,
        centerLat: focusCoord.lat,
        centerLng: focusCoord.lng,
        zoom: Math.max(v.zoom, 14.5),
      }));
    }
  }, [focusCoord]);

  const worldSizePx = 256 * Math.pow(2, view.zoom);
  const centerNx = lngToNormX(view.centerLng);
  const centerNy = latToNormY(view.centerLat);
  const pxPerMeter = 1 / Math.max(0.05, metersPerPixelAtLat(view.centerLat, view.zoom));

  const geoToScreen = useCallback(
    (pt: GeoPoint) => {
      const sx = size.width / 2 + (lngToNormX(pt.lng) - centerNx) * worldSizePx;
      const sy = size.height / 2 + (latToNormY(pt.lat) - centerNy) * worldSizePx;
      return { x: sx, y: sy };
    },
    [size.width, size.height, centerNx, centerNy, worldSizePx]
  );

  const screenToGeo = useCallback(
    (sx: number, sy: number): GeoPoint => {
      const nx = centerNx + (sx - size.width / 2) / worldSizePx;
      const ny = centerNy + (sy - size.height / 2) / worldSizePx;
      return {
        lat: normYToLat(Math.max(0.001, Math.min(0.999, ny))),
        lng: normXToLng(nx),
      };
    },
    [size.width, size.height, centerNx, centerNy, worldSizePx]
  );

  // Visible XYZ slippy tiles for Google Earth / OSM basemap (with 1-tile overscan buffer for smooth panning)
  const visibleTiles = useMemo(() => {
    if (basemapMode === 'cad_grid') return [];
    const zTile = Math.max(1, Math.min(19, Math.round(view.zoom)));
    const nTiles = Math.pow(2, zTile);
    const tilePx = Math.pow(2, view.zoom - zTile) * 256;

    const leftNx = centerNx - size.width / (2 * worldSizePx);
    const rightNx = centerNx + size.width / (2 * worldSizePx);
    const topNy = centerNy - size.height / (2 * worldSizePx);
    const bottomNy = centerNy + size.height / (2 * worldSizePx);

    const txMin = Math.floor(leftNx * nTiles) - 1;
    const txMax = Math.floor(rightNx * nTiles) + 1;
    const tyMin = Math.max(0, Math.floor(topNy * nTiles) - 1);
    const tyMax = Math.min(nTiles - 1, Math.floor(bottomNy * nTiles) + 1);

    const tiles: { key: string; url: string; left: number; top: number; size: number }[] = [];
    if ((txMax - txMin + 1) * (tyMax - tyMin + 1) > 110) return tiles;

    for (let ty = tyMin; ty <= tyMax; ty++) {
      for (let tx = txMin; tx <= txMax; tx++) {
        const wrappedX = ((tx % nTiles) + nTiles) % nTiles;
        const left = size.width / 2 + (tx / nTiles - centerNx) * worldSizePx;
        const top = size.height / 2 + (ty / nTiles - centerNy) * worldSizePx;
        tiles.push({
          key: `${basemapMode}-${zTile}-${wrappedX}-${ty}-${tx}`,
          url: tileUrlForMode(basemapMode, wrappedX, ty, zTile),
          left,
          top,
          size: tilePx + 0.6,
        });
      }
    }
    return tiles;
  }, [basemapMode, view.zoom, centerNx, centerNy, size.width, size.height, worldSizePx]);

  // Interactive Drawing / Measuring / Dragging States
  const [drawState, setDrawState] = useState<{
    fromNodeId: string;
    vertices: GeoPoint[];
  } | null>(null);

  const [measurePts, setMeasurePts] = useState<GeoPoint[]>([]);
  const [draggingVertex, setDraggingVertex] = useState<{
    sectionId: string;
    vertexIndex: number;
    originalVertices: GeoPoint[];
  } | null>(null);

  // Zero-re-render GPU panning refs
  const panDragRef = useRef<{
    active: boolean;
    dragging: boolean;
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    startCenterNx: number;
    startCenterNy: number;
  } | null>(null);
  const panRafRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  // Reset GPU drag transforms atomically with the committed React view update (prevents frame flicker)
  useLayoutEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (svgPanGroupRef.current) {
      svgPanGroupRef.current.setAttribute('transform', 'translate(0, 0)');
    }
  }, [view]);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    setDrawState(null);
    setMeasurePts([]);
    setContextMenu(null);
  }, [toolMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawState(null);
        setMeasurePts([]);
        setContextMenu(null);
        setLayerPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const feederMap = useMemo(() => new Map(feeders.map((f) => [f.id, f])), [feeders]);
  const sectionCalcMap = useMemo(
    () => new Map(calc.sectionResults.map((s) => [s.sectionId, s])),
    [calc.sectionResults]
  );

  const findNearestNode = (geo: GeoPoint, maxDistPx = 18): { id: string; pt: GeoPoint } | null => {
    const cursorScreen = geoToScreen(geo);
    const candidates: { id: string; pt: GeoPoint }[] = [
      { id: pss.id, pt: { lat: pss.lat, lng: pss.lng } },
      ...wtgs.map((w) => ({ id: w.id, pt: { lat: w.lat, lng: w.lng } })),
      ...junctions.map((j) => ({ id: j.id, pt: { lat: j.lat, lng: j.lng } })),
    ];
    let best: { id: string; pt: GeoPoint } | null = null;
    let bestPx = maxDistPx;
    for (const c of candidates) {
      const s = geoToScreen(c.pt);
      const d = Math.hypot(s.x - cursorScreen.x, s.y - cursorScreen.y);
      if (d < bestPx) {
        bestPx = d;
        best = c;
      }
    }
    return best;
  };

  const snapPointIfRoad = (geo: GeoPoint): GeoPoint => {
    if (!snapToRoad || referenceLayers.roads.length === 0) return geo;
    const snapMeters = Math.min(120, 14 / pxPerMeter);
    let bestPt = geo;
    let bestDist = snapMeters;
    for (const road of referenceLayers.roads) {
      for (let i = 1; i < road.points.length; i++) {
        const res = closestPointOnSegment(geo, road.points[i - 1], road.points[i], origin);
        if (res.distMeters < bestDist) {
          bestDist = res.distMeters;
          bestPt = res.point;
        }
      }
    }
    return bestPt;
  };

  const getLocalSvgPoint = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const commitPanOffset = useCallback(() => {
    const p = panDragRef.current;
    if (!p) return;
    if (panRafRef.current !== null) {
      cancelAnimationFrame(panRafRef.current);
      panRafRef.current = null;
    }
    const wasDragging = p.dragging;
    const dx = p.dx;
    const dy = p.dy;
    const sNx = p.startCenterNx;
    const sNy = p.startCenterNy;
    panDragRef.current = null;
    setIsPanningUi(false);

    if (wasDragging) {
      const nextNx = sNx - dx / worldSizePx;
      const nextNy = Math.max(0.001, Math.min(0.999, sNy - dy / worldSizePx));
      setView((v) => ({
        ...v,
        centerLng: normXToLng(nextNx),
        centerLat: normYToLat(nextNy),
      }));
      // Ensure click event right after mouseup is ignored
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 30);
    } else {
      suppressClickRef.current = false;
    }
  }, [worldSizePx]);

  useEffect(() => {
    const onWinMouseUp = () => {
      if (panDragRef.current?.active) {
        commitPanOffset();
      }
    };
    window.addEventListener('mouseup', onWinMouseUp);
    return () => window.removeEventListener('mouseup', onWinMouseUp);
  }, [commitPanOffset]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setContextMenu(null);
    if (
      e.button === 1 ||
      (e.button === 0 && e.altKey) ||
      (e.button === 0 && toolMode === 'select')
    ) {
      const { x, y } = getLocalSvgPoint(e);
      suppressClickRef.current = false;
      panDragRef.current = {
        active: true,
        dragging: false,
        startX: x,
        startY: y,
        dx: 0,
        dy: 0,
        startCenterNx: centerNx,
        startCenterNy: centerNy,
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const { x, y } = getLocalSvgPoint(e);
    const geo = screenToGeo(x, y);

    if (coordReadoutRef.current) {
      coordReadoutRef.current.textContent = `${geo.lat.toFixed(5)}°, ${geo.lng.toFixed(5)}°`;
    }
    if (drawState || measurePts.length > 0) {
      setCursorGeo(geo);
    }

    if (draggingVertex) {
      const sec = sections.find((s) => s.id === draggingVertex.sectionId);
      if (sec) {
        const snapped = snapPointIfRoad(geo);
        const updated = sec.vertices.map((v, idx) =>
          idx === draggingVertex.vertexIndex ? snapped : v
        );
        onUpdateSectionVertices(sec.id, updated, false);
      }
      return;
    }

    const p = panDragRef.current;
    if (p?.active) {
      const dx = x - p.startX;
      const dy = y - p.startY;
      p.dx = dx;
      p.dy = dy;
      if (!p.dragging && Math.hypot(dx, dy) > 4) {
        p.dragging = true;
        suppressClickRef.current = true;
        setIsPanningUi(true);
      }
      if (p.dragging && panRafRef.current === null) {
        panRafRef.current = requestAnimationFrame(() => {
          panRafRef.current = null;
          const cur = panDragRef.current;
          if (!cur) return;
          if (tileLayerRef.current) {
            tileLayerRef.current.style.transform = `translate3d(${cur.dx}px, ${cur.dy}px, 0px)`;
          }
          if (svgPanGroupRef.current) {
            svgPanGroupRef.current.setAttribute('transform', `translate(${cur.dx}, ${cur.dy})`);
          }
        });
      }
    }
  };

  const handleMouseUp = () => {
    if (draggingVertex) {
      const sec = sections.find((s) => s.id === draggingVertex.sectionId);
      if (sec) {
        onUpdateSectionVertices(sec.id, sec.vertices, true);
      }
      setDraggingVertex(null);
    }
    if (panDragRef.current?.active) {
      commitPanOffset();
    }
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (suppressClickRef.current) return;
    if (toolMode === 'select' && e.target === e.currentTarget) {
      onSelect(null);
      return;
    }
    const { x, y } = getLocalSvgPoint(e);
    const rawGeo = screenToGeo(x, y);

    if (toolMode === 'measure') {
      setMeasurePts((prev) => [...prev, rawGeo]);
      return;
    }

    if (toolMode === 'draw_line') {
      const snappedNode = findNearestNode(rawGeo, 20);
      if (!drawState) {
        if (snappedNode) {
          setDrawState({
            fromNodeId: snappedNode.id,
            vertices: [snappedNode.pt],
          });
        }
      } else {
        if (snappedNode && snappedNode.id !== drawState.fromNodeId) {
          const finalVerts = [...drawState.vertices, snappedNode.pt];
          onAddSection(drawState.fromNodeId, snappedNode.id, finalVerts);
          setDrawState(null);
        } else {
          const pt = snapPointIfRoad(rawGeo);
          setDrawState((prev) =>
            prev ? { ...prev, vertices: [...prev.vertices, pt] } : null
          );
        }
      }
    }
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent) => {
    if (toolMode === 'draw_line' && drawState && drawState.vertices.length >= 1) {
      const { x, y } = getLocalSvgPoint(e);
      const rawGeo = screenToGeo(x, y);
      const pt = snapPointIfRoad(rawGeo);
      const finalVerts = [...drawState.vertices, pt];
      onAddSection(drawState.fromNodeId, null, finalVerts);
      setDrawState(null);
    } else if (toolMode === 'measure') {
      setMeasurePts([]);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const { x, y } = getLocalSvgPoint(e);
    const beforeGeo = screenToGeo(x, y);
    const deltaZoom = e.deltaY < 0 ? 0.35 : -0.35;
    const nextZoom = Math.max(5, Math.min(19, view.zoom + deltaZoom));
    const nextWorldPx = 256 * Math.pow(2, nextZoom);
    const nextCenterNx = lngToNormX(beforeGeo.lng) - (x - size.width / 2) / nextWorldPx;
    const nextCenterNy = Math.max(
      0.001,
      Math.min(0.999, latToNormY(beforeGeo.lat) - (y - size.height / 2) / nextWorldPx)
    );
    setView({
      centerLng: normXToLng(nextCenterNx),
      centerLat: normYToLat(nextCenterNy),
      zoom: nextZoom,
    });
  };

  const handleSectionClick = (e: React.MouseEvent, sec: LineSection) => {
    if (suppressClickRef.current) return;
    e.stopPropagation();
    const { x, y } = getLocalSvgPoint(e);
    const clickGeo = screenToGeo(x, y);

    if (toolMode === 'add_vertex' || toolMode === 'split_section') {
      let bestIdx = 1;
      let bestPt = clickGeo;
      let bestDist = Infinity;
      for (let i = 1; i < sec.vertices.length; i++) {
        const res = closestPointOnSegment(clickGeo, sec.vertices[i - 1], sec.vertices[i], origin);
        if (res.distMeters < bestDist) {
          bestDist = res.distMeters;
          bestPt = res.point;
          bestIdx = i;
        }
      }
      if (toolMode === 'add_vertex') {
        const nextVerts = [...sec.vertices];
        nextVerts.splice(bestIdx, 0, bestPt);
        onUpdateSectionVertices(sec.id, nextVerts, true);
        onSelect({ type: 'section', id: sec.id });
      } else {
        onSplitSection(sec.id, bestPt, bestIdx);
      }
      return;
    }

    onSelect({ type: 'section', id: sec.id });
  };

  const scaleBar = useMemo(() => {
    const targetMeters = 100 / pxPerMeter;
    const steps = [25, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 25000];
    const chosen = steps.find((s) => s >= targetMeters) ?? 10000;
    const px = chosen * pxPerMeter;
    const label = chosen >= 1000 ? `${chosen / 1000} km` : `${chosen} m`;
    return { px, label };
  }, [pxPerMeter]);

  // Subtle CAD graticule lines aligned to pixel grid (visible cleanly in CAD Grid or as fallback)
  const gridLines = useMemo(() => {
    if (basemapMode !== 'cad_grid') return { xs: [], ys: [] };
    const stepPx = 96;
    const xs: number[] = [];
    for (let x = stepPx; x < size.width; x += stepPx) xs.push(x);
    const ys: number[] = [];
    for (let y = stepPx; y < size.height; y += stepPx) ys.push(y);
    return { xs, ys };
  }, [basemapMode, size.width, size.height]);

  const tools: { id: MapToolMode; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: 'Select', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'draw_line', label: 'Draw', icon: <Spline className="w-3.5 h-3.5" /> },
    { id: 'add_vertex', label: 'Add Vtx', icon: <PlusCircle className="w-3.5 h-3.5" /> },
    { id: 'move_vertex', label: 'Move Vtx', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'delete_vertex', label: 'Del Vtx', icon: <MinusCircle className="w-3.5 h-3.5" /> },
    { id: 'split_section', label: 'Split', icon: <Scissors className="w-3.5 h-3.5" /> },
    { id: 'measure', label: 'Measure', icon: <Ruler className="w-3.5 h-3.5" /> },
  ];

  const liveDrawLenKm = useMemo(() => {
    if (!drawState) return 0;
    return polylineLengthKm([...drawState.vertices, cursorGeo]);
  }, [drawState, cursorGeo]);

  const measureTotalKm = useMemo(() => {
    if (measurePts.length === 0) return 0;
    return polylineLengthKm([...measurePts, cursorGeo]);
  }, [measurePts, cursorGeo]);

  const toolHint: Record<MapToolMode, string> = {
    select: 'Click WTG, section, or PSS to inspect. Drag background to pan, scroll to zoom.',
    draw_line: drawState
      ? `Click map to place bends avoiding dwellings/roads (${liveDrawLenKm.toFixed(3)} km). Click target WTG or double-click to finish.`
      : 'Click PSS, WTG, or Junction to start drawing a 33 kV feeder section.',
    add_vertex: 'Click anywhere along an existing line section to insert a bend vertex.',
    move_vertex: 'Drag any intermediate bend vertex (blue circle) to adjust route alignment.',
    delete_vertex: 'Click an intermediate bend vertex to remove it.',
    split_section: 'Click any line section to split it into two independent segments via a Junction.',
    measure: `Click points on map to measure distance (${measureTotalKm.toFixed(3)} km). Double-click or Esc to clear.`,
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-slate-100 relative overflow-hidden">
      {/* Drawing & Google Earth Basemap Toolbar */}
      <div className="bg-white border-b border-slate-200 px-2 py-1 flex items-center justify-between gap-1.5 shrink-0 flex-wrap">
        <div className="flex items-center gap-0.5" role="toolbar" aria-label="Map drawing tools">
          {tools.map((t) => {
            const active = toolMode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSetToolMode(t.id)}
                className={`inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5">
            <Globe className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
            <label htmlFor="basemap-select" className="sr-only">
              Map Background Layer
            </label>
            <select
              id="basemap-select"
              value={basemapMode}
              onChange={(e) => onSetBasemapMode(e.target.value as MapBasemapMode)}
              title="Switch map background (Google Earth / OSM / CAD Grid)"
              className="text-[11px] font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer pr-0.5 max-w-[132px]"
            >
              <option value="google_hybrid">Google Earth Hybrid</option>
              <option value="google_sat">Google Earth Satellite</option>
              <option value="google_terrain">Google Earth Terrain</option>
              <option value="google_streets">Google Earth Streets</option>
              <option value="osm">OpenStreetMap</option>
              <option value="cad_grid">Clean CAD Grid</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setLayerPanelOpen((o) => !o)}
            title="Configure basemap, feeder zones, and layer visibility"
            className={`inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              layerPanelOpen
                ? 'bg-sky-700 border-sky-700 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Layers</span>
          </button>

          <button
            type="button"
            onClick={() => setSnapToRoad((s) => !s)}
            title="Snap bends to nearby road corridors"
            className={`inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              snapToRoad
                ? 'bg-sky-50 border-sky-300 text-sky-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Snap</span>
          </button>

          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, zoom: Math.min(19, v.zoom + 0.6) }))}
            aria-label="Zoom in"
            className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, zoom: Math.max(5, v.zoom - 0.6) }))}
            aria-label="Zoom out"
            className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView(computeFitView())}
            aria-label="Zoom to fit project"
            className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Floating Layer Setup Popover */}
      {layerPanelOpen && (
        <div
          role="dialog"
          aria-label="Layer Setup"
          className="absolute top-11 right-3 z-30 w-72 bg-white border border-slate-200 rounded-lg shadow-xl p-3 text-xs space-y-3 max-h-[82vh] overflow-y-auto"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div className="font-bold text-slate-900">Layer Setup &amp; Feeder Zones</div>
            <button
              type="button"
              onClick={() => setLayerPanelOpen(false)}
              aria-label="Close Layer Setup"
              className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div>
            <label htmlFor="layer-basemap-type" className="block text-[11px] font-medium text-slate-600 mb-1">
              Basemap Layer Type
            </label>
            <select
              id="layer-basemap-type"
              value={basemapMode}
              onChange={(e) => onSetBasemapMode(e.target.value as MapBasemapMode)}
              className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
            >
              <option value="google_hybrid">Google Earth Hybrid (Sat + Roads)</option>
              <option value="google_sat">Google Earth Satellite Only</option>
              <option value="google_terrain">Google Earth Terrain / Topo</option>
              <option value="google_streets">Google Earth Streets / Dwellings</option>
              <option value="osm">OpenStreetMap</option>
              <option value="cad_grid">Clean CAD Grid</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="layer-zone-shape" className="block text-[11px] font-medium text-slate-600 mb-1">
                Feeder Zone Shape
              </label>
              <select
                id="layer-zone-shape"
                value={layerStyle.feederZoneShape}
                onChange={(e) =>
                  onUpdateLayerStyle({ feederZoneShape: e.target.value as FeederZoneShapeMode })
                }
                className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
              >
                <option value="polygon_hull">Polygon (Hull)</option>
                <option value="rounded_zone">Rounded Zone</option>
                <option value="corridor_envelope">Corridor Envelope</option>
                <option value="off">Off</option>
              </select>
            </div>
            <div>
              <label htmlFor="layer-zone-opacity" className="block text-[11px] font-medium text-slate-600 mb-1">
                Zone Opacity
              </label>
              <select
                id="layer-zone-opacity"
                value={layerStyle.feederZoneOpacity}
                onChange={(e) =>
                  onUpdateLayerStyle({ feederZoneOpacity: parseFloat(e.target.value) })
                }
                className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
              >
                <option value={0.1}>10% Light</option>
                <option value={0.14}>14% Default</option>
                <option value={0.24}>24% Medium</option>
                <option value={0.34}>34% Strong</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="layer-wtg-shape" className="block text-[11px] font-medium text-slate-600 mb-1">
              WTG Marker Shape
            </label>
            <select
              id="layer-wtg-shape"
              value={layerStyle.wtgMarkerShape}
              onChange={(e) =>
                onUpdateLayerStyle({ wtgMarkerShape: e.target.value as WtgMarkerShape })
              }
              className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
            >
              <option value="circle">Circle (Standard)</option>
              <option value="turbine">3-Blade Wind Turbine</option>
              <option value="triangle">Triangle Marker</option>
            </select>
          </div>

          <div className="border-t border-slate-100 pt-2">
            <div className="text-[11px] font-semibold text-slate-700 mb-1">Visible Map Layers</div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { key: 'feederZones', label: 'Feeder Polygons' },
                  { key: 'feeders', label: '33 kV Lines' },
                  { key: 'wtgs', label: 'WTGs' },
                  { key: 'roads', label: 'Roads / Normal' },
                  { key: 'boundaries', label: 'Boundaries' },
                  { key: 'labels', label: 'Labels' },
                  { key: 'sectionMetrics', label: 'Section km' },
                  { key: 'pss', label: 'PSS Station' },
                ] as { key: keyof LayerVisibility; label: string }[]
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer py-0.5"
                >
                  <input
                    type="checkbox"
                    checked={layers[item.key]}
                    onChange={() => onToggleLayer(item.key)}
                    className="rounded border-slate-300"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {feeders.length > 0 && (
            <div className="border-t border-slate-100 pt-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-slate-700">
                  Show Feeder Groups ({feeders.length - layerStyle.hiddenFeederIds.length}/
                  {feeders.length})
                </span>
                {layerStyle.hiddenFeederIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateLayerStyle({ hiddenFeederIds: [] })}
                    className="text-[10px] text-sky-700 hover:underline cursor-pointer"
                  >
                    Show All
                  </button>
                )}
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {feeders.map((f) => {
                  const visible = !layerStyle.hiddenFeederIds.includes(f.id);
                  const wCount = wtgs.filter((w) => w.feederId === f.id && w.status === 'active').length;
                  return (
                    <label
                      key={f.id}
                      className="flex items-center justify-between gap-2 text-[11px] text-slate-700 cursor-pointer py-0.5 px-1 rounded hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={visible}
                          onChange={() => {
                            const nextHidden = visible
                              ? [...layerStyle.hiddenFeederIds, f.id]
                              : layerStyle.hiddenFeederIds.filter((id) => id !== f.id);
                            onUpdateLayerStyle({ hiddenFeederIds: nextHidden });
                          }}
                          className="rounded border-slate-300"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: f.color }}
                        />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {wCount} WTG
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Map Viewport: XYZ Tile Layer + SVG Vector CAD Layer */}
      <div
        ref={containerRef}
        data-testid="map-canvas-container"
        className={`flex-1 relative overflow-hidden select-none ${
          isSatellite ? 'bg-slate-900' : 'bg-slate-100'
        } ${
          toolMode === 'draw_line' || toolMode === 'measure'
            ? 'cursor-crosshair'
            : isPanningUi
            ? 'cursor-grabbing'
            : toolMode === 'select'
            ? 'cursor-grab'
            : 'cursor-default'
        }`}
        onWheel={handleWheel}
      >
        {/* Google Earth / OSM XYZ Slippy Tiles Underlay */}
        {basemapMode !== 'cad_grid' && (
          <div
            ref={tileLayerRef}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden"
            style={{ willChange: 'transform' }}
          >
            {visibleTiles.map((tile) => (
              <img
                key={tile.key}
                src={tile.url}
                alt=""
                draggable={false}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                style={{
                  position: 'absolute',
                  left: `${tile.left}px`,
                  top: `${tile.top}px`,
                  width: `${tile.size}px`,
                  height: `${tile.size}px`,
                  maxWidth: 'none',
                }}
              />
            ))}
          </div>
        )}

        <svg
          width={size.width}
          height={size.height}
          className="block relative z-10 bg-transparent"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onClick={handleCanvasClick}
          onDoubleClick={handleCanvasDoubleClick}
        >
          {/* Clean CAD Grid Graticule */}
          <g aria-hidden="true">
            {gridLines.xs.map((x, i) => (
              <line
                key={`gx-${i}`}
                x1={x}
                y1={0}
                x2={x}
                y2={size.height}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
            ))}
            {gridLines.ys.map((y, i) => (
              <line
                key={`gy-${i}`}
                x1={0}
                y1={y}
                x2={size.width}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
            ))}
          </g>

          {/* Geo-locked SVG Vector Pan Group (translated via GPU during drag) */}
          <g ref={svgPanGroupRef}>
          {/* Feeder Zone Polygons / Shapes (WTGs per feeder) */}
          {layers.feederZones &&
            layerStyle.feederZoneShape !== 'off' &&
            feeders
              .filter((f) => !layerStyle.hiddenFeederIds.includes(f.id))
              .map((feeder) => {
                const feederWtgs = wtgs.filter(
                  (w) => w.feederId === feeder.id && w.status === 'active'
                );
                const wPts: GeoPoint[] = feederWtgs.map((w) => ({ lat: w.lat, lng: w.lng }));
                const extraPts: GeoPoint[] =
                  layerStyle.feederZoneShape === 'corridor_envelope'
                    ? sections
                        .filter((s) => s.feederId === feeder.id && s.status === 'active')
                        .flatMap((s) => s.vertices)
                    : [];
                const allPts = [...wPts, ...extraPts];
                if (allPts.length === 0) return null;

                const hullGeo = computeFeederZonePolygon(allPts, 240);
                if (hullGeo.length < 3) return null;
                const screenPts = hullGeo.map((p) => geoToScreen(p));
                const ptsAttr = screenPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                const fillOpacity =
                  feeder.status === 'not_required' ? 0.05 : layerStyle.feederZoneOpacity;
                const labelAnchor = screenPts.reduce(
                  (best, p) => (p.y < best.y ? p : best),
                  screenPts[0]
                );

                return (
                  <g key={`zone-${feeder.id}`} className="pointer-events-none">
                    {layerStyle.feederZoneShape === 'rounded_zone' ? (
                      <path
                        d={buildSmoothClosedPath(screenPts)}
                        fill={feeder.color}
                        fillOpacity={fillOpacity}
                        stroke={feeder.color}
                        strokeOpacity={0.78}
                        strokeWidth={1.8}
                        strokeDasharray={feeder.status === 'not_required' ? '4 4' : undefined}
                      />
                    ) : (
                      <polygon
                        points={ptsAttr}
                        fill={feeder.color}
                        fillOpacity={fillOpacity}
                        stroke={feeder.color}
                        strokeOpacity={0.78}
                        strokeWidth={1.8}
                        strokeLinejoin="round"
                        strokeDasharray={feeder.status === 'not_required' ? '4 4' : '6 3'}
                      />
                    )}
                    {layers.labels && (
                      <text
                        x={labelAnchor.x}
                        y={labelAnchor.y - 6}
                        textAnchor="middle"
                        className="text-[10px] font-bold"
                        fill={feeder.color}
                        style={{
                          paintOrder: 'stroke',
                          stroke: '#ffffff',
                          strokeWidth: 3.5,
                        }}
                      >
                        {`${feeder.name} (${feederWtgs.length} WTGs)`}
                      </text>
                    )}
                  </g>
                );
              })}

          {/* Project Boundaries */}
          {layers.boundaries &&
            referenceLayers.boundaries.map((b) => {
              const pts = b.points
                .map((p) => {
                  const s = geoToScreen(p);
                  return `${s.x},${s.y}`;
                })
                .join(' ');
              return (
                <polygon
                  key={b.id}
                  points={pts}
                  fill={isSatellite ? 'rgba(255,255,255,0.05)' : 'rgba(148, 163, 184, 0.06)'}
                  stroke={isSatellite ? '#fde047' : '#64748b'}
                  strokeWidth={1.6}
                  strokeDasharray="8 5"
                />
              );
            })}

          {/* Access Roads / Imported Normal Lines (Clickable to configure as 33 kV Conductor) */}
          {layers.roads &&
            referenceLayers.roads.map((r) => {
              const pts = r.points
                .map((p) => {
                  const s = geoToScreen(p);
                  return `${s.x},${s.y}`;
                })
                .join(' ');
              const isSelectedRoad = selection?.type === 'road' && selection.id === r.id;
              return (
                <g key={r.id}>
                  <polyline
                    points={pts}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (suppressClickRef.current) return;
                      if (toolMode === 'select') {
                        e.stopPropagation();
                        onSelect({ type: 'road', id: r.id });
                      }
                    }}
                  />
                  {isSelectedRoad && (
                    <polyline
                      points={pts}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth={9}
                      strokeOpacity={0.35}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                    />
                  )}
                  <polyline
                    points={pts}
                    fill="none"
                    stroke={
                      isSelectedRoad
                        ? '#0284c7'
                        : isSatellite
                        ? 'rgba(255,255,255,0.45)'
                        : '#cbd5e1'
                    }
                    strokeWidth={isSelectedRoad ? 4.5 : isSatellite ? 4 : 6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none"
                  />
                  <polyline
                    points={pts}
                    fill="none"
                    stroke="#f8fafc"
                    strokeWidth={1.2}
                    strokeDasharray="6 6"
                    className="pointer-events-none"
                  />
                </g>
              );
            })}

          {/* Existing WTGs Reference Layer */}
          {layers.existingWtgs &&
            referenceLayers.existingWtgs.map((ex) => {
              const s = geoToScreen({ lat: ex.lat, lng: ex.lng });
              return (
                <g key={ex.id} transform={`translate(${s.x}, ${s.y})`}>
                  <polygon
                    points="0,-7 6,5 -6,5"
                    fill="#94a3b8"
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  {layers.labels && (
                    <text
                      y={16}
                      textAnchor="middle"
                      className={`text-[10px] font-medium pointer-events-none ${
                        isSatellite ? 'fill-white' : 'fill-slate-600'
                      }`}
                      style={
                        isSatellite
                          ? { paintOrder: 'stroke', stroke: '#0f172a', strokeWidth: 3 }
                          : undefined
                      }
                    >
                      {ex.name}
                    </text>
                  )}
                </g>
              );
            })}

          {/* 33 kV Overhead Feeder Line Sections */}
          {layers.feeders &&
            sections
              .filter((sec) => !layerStyle.hiddenFeederIds.includes(sec.feederId))
              .map((sec) => {
              const feeder = feederMap.get(sec.feederId);
              const sCalc = sectionCalcMap.get(sec.id);
              const isSelected = selection?.type === 'section' && selection.id === sec.id;
              const isNR = feeder?.status === 'not_required' || sec.status === 'not_required';
              const stroke = sCalc?.overloaded
                ? '#dc2626'
                : isNR
                ? '#94a3b8'
                : feeder?.color ?? '#0369a1';

              const ptsStr = sec.vertices
                .map((v) => {
                  const s = geoToScreen(v);
                  return `${s.x},${s.y}`;
                })
                .join(' ');

              const midIdx = Math.floor(sec.vertices.length / 2);
              const p1 = geoToScreen(sec.vertices[Math.max(0, midIdx - 1)]);
              const p2 = geoToScreen(sec.vertices[midIdx]);
              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const segLenPx = Math.hypot(dx, dy) || 1;
              const nx = -dy / segLenPx;
              const ny = dx / segLenPx;
              const labelX = (p1.x + p2.x) / 2 + nx * 13;
              const labelY = (p1.y + p2.y) / 2 + ny * 13;

              return (
                <g key={sec.id}>
                  {/* Wide transparent hit target */}
                  <polyline
                    points={ptsStr}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-pointer"
                    onClick={(e) => handleSectionClick(e, sec)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const loc = getLocalSvgPoint(e);
                      onSelect({ type: 'section', id: sec.id });
                      setContextMenu({
                        x: loc.x,
                        y: loc.y,
                        target: { type: 'section', id: sec.id },
                      });
                    }}
                  />
                  {/* White contrast halo over satellite tiles */}
                  {isSatellite && (
                    <polyline
                      points={ptsStr}
                      fill="none"
                      stroke="#ffffff"
                      strokeOpacity={0.85}
                      strokeWidth={(isSelected ? 4 : isNR ? 2 : 3) + 2.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                    />
                  )}
                  {isSelected && (
                    <polyline
                      points={ptsStr}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth={7}
                      strokeOpacity={0.35}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                    />
                  )}
                  <polyline
                    points={ptsStr}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isSelected ? 4 : isNR ? 2 : 3}
                    strokeDasharray={isNR ? '6 4' : undefined}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none"
                  />

                  {/* Intermediate bend vertex handles */}
                  {(isSelected ||
                    toolMode === 'move_vertex' ||
                    toolMode === 'delete_vertex') &&
                    sec.vertices.slice(1, -1).map((v, vOffset) => {
                      const vIdx = vOffset + 1;
                      const vs = geoToScreen(v);
                      return (
                        <circle
                          key={`${sec.id}-v-${vIdx}`}
                          cx={vs.x}
                          cy={vs.y}
                          r={toolMode === 'move_vertex' || toolMode === 'delete_vertex' ? 6 : 4.5}
                          fill={toolMode === 'delete_vertex' ? '#fee2e2' : '#ffffff'}
                          stroke={toolMode === 'delete_vertex' ? '#dc2626' : '#0369a1'}
                          strokeWidth={2}
                          className="cursor-pointer"
                          onMouseDown={(e) => {
                            if (toolMode === 'move_vertex') {
                              e.stopPropagation();
                              setDraggingVertex({
                                sectionId: sec.id,
                                vertexIndex: vIdx,
                                originalVertices: sec.vertices,
                              });
                            }
                          }}
                          onClick={(e) => {
                            if (toolMode === 'delete_vertex') {
                              e.stopPropagation();
                              const nextVerts = sec.vertices.filter((_, idx) => idx !== vIdx);
                              onUpdateSectionVertices(sec.id, nextVerts, true);
                            }
                          }}
                        />
                      );
                    })}

                  {layers.sectionMetrics && sCalc && (
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className={`text-[9.5px] font-mono pointer-events-none ${
                        isSatellite ? 'fill-slate-900 font-semibold' : 'fill-slate-700'
                      }`}
                      style={{
                        paintOrder: 'stroke',
                        stroke: isSatellite ? '#ffffff' : '#f8fafc',
                        strokeWidth: isSatellite ? 4 : 3.5,
                      }}
                    >
                      {`${sec.id} · ${sCalc.measuredLengthKm.toFixed(2)}km`}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Junction Nodes (deduplicated at shared corridor merge points) */}
          {junctions
            .filter(
              (j, idx, arr) =>
                arr.findIndex(
                  (o) =>
                    o.name === j.name &&
                    Math.abs(o.lat - j.lat) < 1e-6 &&
                    Math.abs(o.lng - j.lng) < 1e-6
                ) === idx
            )
            .map((j) => {
              const s = geoToScreen({ lat: j.lat, lng: j.lng });
              return (
                <g key={j.id} transform={`translate(${s.x}, ${s.y})`}>
                  <circle
                    r={5.5}
                    fill="#0f172a"
                    stroke="#ffffff"
                    strokeWidth={1.8}
                    className="cursor-pointer"
                  />
                  {layers.labels && (
                    <text
                      y={-10}
                      textAnchor="middle"
                      className="text-[10px] font-mono font-semibold fill-slate-900 pointer-events-none"
                      style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3.5 }}
                    >
                      {j.name}
                    </text>
                  )}
                </g>
              );
            })}

          {/* WTG Markers */}
          {layers.wtgs &&
            wtgs.map((w) => {
              const s = geoToScreen({ lat: w.lat, lng: w.lng });
              const feeder = w.feederId ? feederMap.get(w.feederId) : null;
              const isSelected = selection?.type === 'wtg' && selection.id === w.id;
              const isNR = w.status === 'not_required';
              const fill = isNR ? '#cbd5e1' : feeder?.color ?? '#f59e0b';

              return (
                <g
                  key={w.id}
                  transform={`translate(${s.x}, ${s.y})`}
                  className="cursor-pointer"
                  onClick={(e) => {
                    if (suppressClickRef.current) return;
                    if (toolMode === 'draw_line') return;
                    e.stopPropagation();
                    onSelect({ type: 'wtg', id: w.id });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const loc = getLocalSvgPoint(e);
                    onSelect({ type: 'wtg', id: w.id });
                    setContextMenu({
                      x: loc.x,
                      y: loc.y,
                      target: { type: 'wtg', id: w.id },
                    });
                  }}
                >
                  {isSelected && (
                    <circle
                      r={13}
                      fill="none"
                      stroke={isSatellite ? '#38bdf8' : '#0369a1'}
                      strokeWidth={2.2}
                    />
                  )}
                  {!w.feederId && !isNR && (
                    <circle
                      r={10}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth={1.8}
                      strokeDasharray="3 2"
                    />
                  )}
                  {layerStyle.wtgMarkerShape === 'triangle' ? (
                    <polygon
                      points="0,-8 7,6 -7,6"
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                  ) : layerStyle.wtgMarkerShape === 'turbine' ? (
                    <g>
                      <circle r={7.5} fill={fill} stroke="#ffffff" strokeWidth={1.8} />
                      <path
                        d="M 0,0 L 0,-6 M 0,0 L 5.2,3 M 0,0 L -5.2,3"
                        stroke="#ffffff"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                    </g>
                  ) : (
                    <circle r={7} fill={fill} stroke="#ffffff" strokeWidth={2} />
                  )}
                  {w.selected && (
                    <circle r={3} fill="#ffffff" className="pointer-events-none" />
                  )}
                  {layers.labels && (
                    <text
                      y={19}
                      textAnchor="middle"
                      className={`text-[11px] font-semibold pointer-events-none ${
                        isNR ? 'fill-slate-600' : 'fill-slate-900'
                      }`}
                      style={{
                        paintOrder: 'stroke',
                        stroke: isSatellite ? '#ffffff' : '#f1f5f9',
                        strokeWidth: isSatellite ? 4 : 3.5,
                      }}
                    >
                      {w.name}
                      {isNR ? ' (NR)' : ''}
                    </text>
                  )}
                </g>
              );
            })}

          {/* PSS Substation Marker */}
          {layers.pss && (
            <g
              transform={`translate(${geoToScreen({ lat: pss.lat, lng: pss.lng }).x}, ${
                geoToScreen({ lat: pss.lat, lng: pss.lng }).y
              })`}
              className="cursor-pointer"
              onClick={(e) => {
                if (toolMode === 'draw_line') return;
                e.stopPropagation();
                onSelect({ type: 'pss', id: pss.id });
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const loc = getLocalSvgPoint(e);
                onSelect({ type: 'pss', id: pss.id });
                setContextMenu({
                  x: loc.x,
                  y: loc.y,
                  target: { type: 'pss', id: pss.id },
                });
              }}
            >
              {selection?.type === 'pss' && (
                <rect
                  x={-15}
                  y={-15}
                  width={30}
                  height={30}
                  rx={4}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2}
                />
              )}
              <rect
                x={-10}
                y={-10}
                width={20}
                height={20}
                rx={2}
                fill="#0f172a"
                stroke="#ffffff"
                strokeWidth={2.5}
              />
              <text
                y={24}
                textAnchor="middle"
                className="text-[11px] font-bold fill-slate-900 pointer-events-none"
                style={{
                  paintOrder: 'stroke',
                  stroke: '#ffffff',
                  strokeWidth: 4,
                }}
              >
                {pss.name}
              </text>
            </g>
          )}

          {/* Active Draw Line Rubber-Band Preview */}
          {drawState && (
            <g className="pointer-events-none">
              <polyline
                points={[...drawState.vertices, cursorGeo]
                  .map((pt) => {
                    const s = geoToScreen(pt);
                    return `${s.x},${s.y}`;
                  })
                  .join(' ')}
                fill="none"
                stroke={isSatellite ? '#38bdf8' : '#0369a1'}
                strokeWidth={2.8}
                strokeDasharray="6 4"
              />
              {drawState.vertices.map((pt, idx) => {
                const s = geoToScreen(pt);
                return (
                  <circle
                    key={`draw-v-${idx}`}
                    cx={s.x}
                    cy={s.y}
                    r={4}
                    fill="#ffffff"
                    stroke="#0369a1"
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          )}

          {/* Active Measure Polyline */}
          {measurePts.length > 0 && (
            <g className="pointer-events-none">
              <polyline
                points={[...measurePts, cursorGeo]
                  .map((pt) => {
                    const s = geoToScreen(pt);
                    return `${s.x},${s.y}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={2.2}
                strokeDasharray="4 4"
              />
              {measurePts.map((pt, idx) => {
                const s = geoToScreen(pt);
                const cumKm = polylineLengthKm(measurePts.slice(0, idx + 1));
                return (
                  <g key={`m-${idx}`} transform={`translate(${s.x}, ${s.y})`}>
                    <circle r={4} fill="#b45309" stroke="#ffffff" strokeWidth={1.5} />
                    {idx > 0 && (
                      <text
                        y={-8}
                        textAnchor="middle"
                        className="text-[10px] font-mono fill-amber-900"
                        style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3 }}
                      >
                        {cumKm.toFixed(3)} km
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}
          </g>
        </svg>

        {/* North Arrow Overlay */}
        <div
          aria-hidden="true"
          className="absolute top-3 right-3 z-20 w-10 h-10 bg-white/90 border border-slate-200 rounded-full flex flex-col items-center justify-center pointer-events-none"
        >
          <span className="text-[10px] font-bold text-slate-900 leading-none">N</span>
          <svg width="12" height="14" viewBox="0 0 12 14" className="mt-0.5">
            <polygon points="6,0 11,12 6,9 1,12" fill="#0f172a" />
          </svg>
        </div>

        {/* Scale Bar + Live Coordinate Readout */}
        <div className="absolute bottom-3 right-3 z-20 bg-white/95 border border-slate-200 rounded-md px-3 py-1.5 flex items-center gap-4 text-[11px] font-mono tabular-nums text-slate-700 pointer-events-none">
          <div className="flex items-center gap-2">
            <div
              className="h-1.5 border-x-2 border-b-2 border-slate-900"
              style={{ width: `${Math.round(scaleBar.px)}px` }}
            />
            <span>{scaleBar.label}</span>
          </div>
          <span className="text-slate-300">|</span>
          <span ref={coordReadoutRef}>
            {cursorGeo.lat.toFixed(5)}°, {cursorGeo.lng.toFixed(5)}°
          </span>
        </div>

        {/* Quiet Active Tool Hint */}
        <div className="absolute bottom-3 left-3 z-20 max-w-md bg-white/95 border border-slate-200 rounded-md px-3 py-1.5 text-[11px] text-slate-600 pointer-events-none">
          {toolHint[toolMode]}
        </div>

        {/* Context Menu */}
        {contextMenu && (
          <div
            role="menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="absolute z-30 w-52 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs"
          >
            {contextMenu.target.type === 'wtg' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const w = wtgs.find((x) => x.id === contextMenu.target.id);
                    if (w) {
                      onSetToolMode('draw_line');
                      setDrawState({ fromNodeId: w.id, vertices: [{ lat: w.lat, lng: w.lng }] });
                    }
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  Start feeder line from WTG
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleWtgNotRequired(contextMenu.target.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  Toggle Not Required status
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDisconnectWtg(contextMenu.target.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-red-600 cursor-pointer"
                >
                  Disconnect WTG from feeder
                </button>
              </>
            )}
            {contextMenu.target.type === 'pss' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSetToolMode('draw_line');
                  setDrawState({ fromNodeId: pss.id, vertices: [{ lat: pss.lat, lng: pss.lng }] });
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-800 cursor-pointer"
              >
                Start new feeder from PSS
              </button>
            )}
            {contextMenu.target.type === 'section' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleSectionNotRequired(contextMenu.target.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  Toggle section Not Required
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSetToolMode('add_vertex');
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  Add bend vertex
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDeleteSection(contextMenu.target.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-red-50 text-red-600 cursor-pointer"
                >
                  Delete line section
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

