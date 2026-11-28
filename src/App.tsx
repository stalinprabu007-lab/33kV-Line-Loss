/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createBlankProject,
  createDefaultConfig,
  createSampleProject,
  DEFAULT_WTG_MODELS,
  FEEDER_COLORS,
} from './data/catalog';
import { generateAutomaticTentativeFeeders, AutoDesignOptions } from './engine/autoDesign';
import { runFullCalculation } from './engine/electrical';
import { haversineKm, polylineLengthKm } from './engine/geo';
import { convertRoadToSection, exportProjectToKmzBlob, KmzImportResult } from './engine/kmz';
import { triggerDownload } from './engine/reports';
import {
  AppViewTab,
  CircuitConfigCode,
  ConductorRecord,
  Ehv220Line,
  Feeder,
  GeoPoint,
  HistoryEntry,
  LayerVisibility,
  LineSection,
  MapBasemapMode,
  MapLayerStyleConfig,
  MapToolMode,
  ProjectConfig,
  ProjectDataSnapshot,
  PssStation,
  WtgModelRecord,
  WtgNode,
  WtgProjectOverride,
} from './types/grid';
import { TopBar } from './components/TopBar';
import { LeftNavigator, SelectionTarget } from './components/LeftNavigator';
import { MapWorkspace } from './components/MapWorkspace';
import { RightInspector } from './components/RightInspector';
import { ProjectSetupView } from './components/ProjectSetupView';
import { DatabasesView } from './components/DatabasesView';
import { ReportsView, ReportSubTab } from './components/ReportsView';
import {
  AutoDesignModal,
  ConfirmModal,
  HistoryModal,
  KmzImportModal,
  OtherConductorModal,
} from './components/Modals';
import {
  Download,
  FilePlus2,
  FolderOpen,
  History,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';

const STORAGE_KEY = 'gridline_33kv_project_v1';

function normalizeLoadedProject(parsed: ProjectDataSnapshot): ProjectDataSnapshot {
  const def = createDefaultConfig();
  const existingModels = Array.isArray(parsed.wtgModels) ? [...parsed.wtgModels] : [];
  const existingIds = new Set(existingModels.map((m) => m.id));
  for (const m of DEFAULT_WTG_MODELS) {
    if (!existingIds.has(m.id)) {
      existingModels.push(structuredClone(m));
    }
  }
  const projectWtgModelId =
    parsed.config?.details?.projectWtgModelId ??
    parsed.wtgs?.[0]?.modelId ??
    def.details.projectWtgModelId;

  return {
    ...parsed,
    wtgModels: existingModels,
    config: {
      ...def,
      ...parsed.config,
      details: { ...def.details, ...parsed.config.details, projectWtgModelId },
      electrical: { ...def.electrical, ...parsed.config.electrical },
      energy: { ...def.energy, ...parsed.config.energy },
      network: { ...def.network, ...parsed.config.network },
      calculation: { ...def.calculation, ...parsed.config.calculation },
    },
  };
}

function loadInitialProject(): ProjectDataSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectDataSnapshot;
      if (parsed && parsed.config && parsed.pss && Array.isArray(parsed.wtgs)) {
        return normalizeLoadedProject(parsed);
      }
    }
  } catch {
    // Fallback to sample project
  }
  return createSampleProject();
}

export default function App() {
  const [project, setProject] = useState<ProjectDataSnapshot>(() => loadInitialProject());
  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);
  const [actionHistory, setActionHistory] = useState<HistoryEntry[]>([]);

  const [activeTab, setActiveTab] = useState<AppViewTab>('workspace');
  const [reportInitialTab, setReportInitialTab] = useState<ReportSubTab>('overall');
  const [toolMode, setToolMode] = useState<MapToolMode>('select');
  const [basemapMode, setBasemapMode] = useState<MapBasemapMode>('google_hybrid');
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [focusCoord, setFocusCoord] = useState<GeoPoint | null>(null);

  const [layers, setLayers] = useState<LayerVisibility>({
    wtgs: true,
    feeders: true,
    feederZones: true,
    pss: true,
    boundaries: true,
    roads: true,
    existingWtgs: true,
    labels: true,
    sectionMetrics: true,
  });

  const [layerStyle, setLayerStyle] = useState<MapLayerStyleConfig>({
    feederZoneShape: 'polygon_hull',
    feederZoneOpacity: 0.14,
    wtgMarkerShape: 'circle',
    hiddenFeederIds: [],
  });

  // Modals
  const [showAutoDesign, setShowAutoDesign] = useState(false);
  const [autoDesignInitialScope, setAutoDesignInitialScope] =
    useState<AutoDesignOptions['targetScope']>('all_active');
  const [showKmzImport, setShowKmzImport] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [otherCondForSectionId, setOtherCondForSectionId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const openFileInputRef = useRef<HTMLInputElement>(null);

  // Persist to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore quota errors
    }
  }, [project]);

  // Live Electrical Calculation Engine
  const calc = useMemo(() => runFullCalculation(project), [project]);

  // History Helper
  const commitProjectChange = useCallback(
    (
      actionType: string,
      affectedObject: string,
      summary: string,
      updater: (prev: ProjectDataSnapshot) => ProjectDataSnapshot
    ) => {
      setProject((prev) => {
        const entry: HistoryEntry = {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          actionType,
          affectedObject,
          summary,
          snapshot: structuredClone(prev),
        };
        setUndoStack((u) => [...u.slice(-39), entry]);
        setRedoStack([]);
        setActionHistory((h) => [...h.slice(-59), entry]);
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setProject((current) => {
        setRedoStack((r) => [
          ...r,
          {
            ...last,
            id: `redo-${Date.now()}`,
            snapshot: structuredClone(current),
          },
        ]);
        return structuredClone(last.snapshot);
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setProject((current) => {
        setUndoStack((u) => [
          ...u,
          {
            ...next,
            id: `undo-${Date.now()}`,
            snapshot: structuredClone(current),
          },
        ]);
        return structuredClone(next.snapshot);
      });
      return r.slice(0, -1);
    });
  }, []);

  // Project File Operations
  const handleNewProject = () => {
    setConfirmState({
      title: 'Create New Blank Project',
      message:
        'Start a new empty 33 kV collector project? Current unsaved layout changes can still be recovered with Undo or by exporting JSON first.',
      confirmLabel: 'Create Blank Project',
      onConfirm: () => {
        commitProjectChange('New Project', 'Project', 'Created blank project', () =>
          createBlankProject()
        );
        setSelection(null);
        setConfirmState(null);
      },
    });
  };

  const handleLoadSample = () => {
    commitProjectChange('Load Sample', 'Project', 'Loaded Kutch Phase-II 75.6 MW sample project', () =>
      createSampleProject()
    );
    setSelection(null);
  };

  const handleSaveProjectJson = () => {
    const safeName = project.config.details.name.replace(/[^a-z0-9_-]/gi, '_');
    triggerDownload(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
      `${safeName}_33kV_Project.json`
    );
  };

  const handleExportKmz = async () => {
    const safeName = project.config.details.name.replace(/[^a-z0-9_-]/gi, '_');
    const blob = await exportProjectToKmzBlob(project);
    triggerDownload(blob, `${safeName}_33kV_GoogleEarth.kmz`);
  };

  const handleOpenProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProjectDataSnapshot;
      if (parsed && parsed.config && parsed.pss && Array.isArray(parsed.wtgs)) {
        const normalized = normalizeLoadedProject(parsed);
        commitProjectChange('Open Project', file.name, `Opened ${file.name}`, () => normalized);
        setSelection(null);
      }
    } finally {
      e.target.value = '';
    }
  };

  // KMZ Import Handler
  const handleApplyKmzImport = (
    result: KmzImportResult,
    mode: 'replace' | 'merge',
    selectedModelId: string
  ) => {
    commitProjectChange(
      'KMZ/KML Import',
      'Layout',
      `Imported ${result.diagnostics.wtgsImported} WTGs & ${result.diagnostics.sectionsImported} 33 kV sections (${mode})`,
      (prev) => {
        const next = structuredClone(prev);
        next.config.details.projectWtgModelId = selectedModelId;

        if (result.pssCoords) {
          next.pss.lat = result.pssCoords.lat;
          next.pss.lng = result.pssCoords.lng;
          if (result.pssCoords.name) next.pss.name = result.pssCoords.name;
        }
        if (mode === 'replace') {
          next.wtgs = result.wtgs.map((w) => ({ ...w, modelId: selectedModelId }));
          next.feeders = result.feeders;
          next.sections = result.sections;
          next.junctions = result.junctions;
          next.referenceLayers = result.referenceLayers;
        } else {
          const existingWtgIds = new Set(next.wtgs.map((w) => w.id));
          const feederIdMap = new Map<string, string>();
          const existingFeederIds = new Set(next.feeders.map((f) => f.id));

          for (const f of result.feeders) {
            let newId = f.id;
            if (existingFeederIds.has(newId)) {
              let num = next.feeders.length + 1;
              while (existingFeederIds.has(`F-${String(num).padStart(2, '0')}`)) num++;
              newId = `F-${String(num).padStart(2, '0')}`;
            }
            existingFeederIds.add(newId);
            feederIdMap.set(f.id, newId);
            next.feeders.push({ ...f, id: newId });
          }

          const existingJuncIds = new Set(next.junctions.map((j) => j.id));
          const juncIdMap = new Map<string, string>();
          for (const j of result.junctions) {
            let newJId = j.id;
            if (existingJuncIds.has(newJId)) {
              newJId = `${j.id}-imp-${next.junctions.length + 1}`;
            }
            existingJuncIds.add(newJId);
            juncIdMap.set(j.id, newJId);
            next.junctions.push({
              ...j,
              id: newJId,
              feederId: feederIdMap.get(j.feederId) ?? j.feederId,
            });
          }

          for (const w of result.wtgs) {
            if (!existingWtgIds.has(w.id)) {
              existingWtgIds.add(w.id);
              next.wtgs.push({
                ...w,
                modelId: selectedModelId,
                feederId: w.feederId ? (feederIdMap.get(w.feederId) ?? w.feederId) : null,
              });
            }
          }

          const existingSecIds = new Set(next.sections.map((s) => s.id));
          for (const s of result.sections) {
            let newSecId = s.id;
            if (existingSecIds.has(newSecId)) {
              newSecId = `${s.id}-imp-${next.sections.length + 1}`;
            }
            existingSecIds.add(newSecId);
            next.sections.push({
              ...s,
              id: newSecId,
              feederId: feederIdMap.get(s.feederId) ?? s.feederId,
              fromNodeId: juncIdMap.get(s.fromNodeId) ?? s.fromNodeId,
              toNodeId: juncIdMap.get(s.toNodeId) ?? s.toNodeId,
            });
          }

          next.referenceLayers.boundaries.push(...result.referenceLayers.boundaries);
          next.referenceLayers.roads.push(...result.referenceLayers.roads);
          next.referenceLayers.existingWtgs.push(...result.referenceLayers.existingWtgs);
        }
        return next;
      }
    );
    setShowKmzImport(false);
    setSelection(null);
  };

  // Single Project WTG Model Handler
  const handleApplyProjectWtgModel = (modelId: string, applyToAllWtgs: boolean) => {
    const modelObj = project.wtgModels.find((m) => m.id === modelId);
    const label = modelObj ? `${modelObj.manufacturer} ${modelObj.model}` : modelId;
    commitProjectChange(
      'Project WTG Model',
      label,
      applyToAllWtgs
        ? `Set project WTG model to ${label} and synced all WTGs`
        : `Set default project WTG model to ${label}`,
      (prev) => {
        const next = structuredClone(prev);
        next.config.details.projectWtgModelId = modelId;
        if (applyToAllWtgs) {
          for (const w of next.wtgs) {
            w.modelId = modelId;
          }
        }
        return next;
      }
    );
  };

  // Convert Imported Normal / Road Polyline into Configurable 33 kV Section
  const handleConvertRoadToSection = (
    roadId: string,
    targetFeederId: string | 'NEW',
    conductorId: string,
    circuitConfig: CircuitConfigCode
  ) => {
    const preview = convertRoadToSection(project, roadId, targetFeederId, conductorId, circuitConfig);
    if (!preview.newSectionId) return;

    commitProjectChange(
      'Convert Line to 33 kV Section',
      preview.newSectionId,
      `Converted imported line "${roadId}" to 33 kV section ${preview.newSectionId}`,
      (prev) =>
        convertRoadToSection(prev, roadId, targetFeederId, conductorId, circuitConfig).nextProject
    );
    setSelection({ type: 'section', id: preview.newSectionId });
  };

  const handleDeleteRoad = (roadId: string) => {
    commitProjectChange('Delete Reference Line', roadId, `Removed line ${roadId}`, (prev) => {
      const next = structuredClone(prev);
      next.referenceLayers.roads = next.referenceLayers.roads.filter((r) => r.id !== roadId);
      return next;
    });
    if (selection?.type === 'road' && selection.id === roadId) {
      setSelection(null);
    }
  };

  // Auto Tentative Design Handler
  const handleRunAutoDesign = (options: AutoDesignOptions) => {
    commitProjectChange(
      'Auto Tentative Design',
      'Network',
      `Generated tentative feeders (${options.targetScope})`,
      (prev) => generateAutomaticTentativeFeeders(prev, options)
    );
    setShowAutoDesign(false);
    setSelection(null);
  };

  // Manual Line Drawing & Editing Handlers
  const handleAddSection = (
    fromNodeId: string,
    toNodeId: string | null,
    vertices: GeoPoint[]
  ) => {
    commitProjectChange(
      'Add Line Section',
      `${fromNodeId} -> ${toNodeId ?? 'Junction'}`,
      `Added 33 kV section (${polylineLengthKm(vertices).toFixed(3)} km)`,
      (prev) => {
        const next = structuredClone(prev);
        let finalToId = toNodeId;

        // Find feeder of fromNodeId or toNodeId, or create a new Feeder
        const fromWtg = next.wtgs.find((w) => w.id === fromNodeId);
        const fromJunc = next.junctions.find((j) => j.id === fromNodeId);
        const toWtg = finalToId ? next.wtgs.find((w) => w.id === finalToId) : undefined;
        const toJunc = finalToId ? next.junctions.find((j) => j.id === finalToId) : undefined;

        let targetFeederId =
          fromWtg?.feederId ??
          fromJunc?.feederId ??
          toWtg?.feederId ??
          toJunc?.feederId ??
          null;

        if (!targetFeederId) {
          const num = next.feeders.length + 1;
          targetFeederId = `F-${String(num).padStart(2, '0')}`;
          const newFeeder: Feeder = {
            id: targetFeederId,
            name: `Feeder ${String(num).padStart(2, '0')}`,
            color: FEEDER_COLORS[(num - 1) % FEEDER_COLORS.length],
            status: 'active',
            pssId: next.pss.id,
            bufferOverridePct: null,
            routingNote: 'Manually drawn 33 kV feeder',
          };
          next.feeders.push(newFeeder);
        }

        if (!finalToId) {
          const endPt = vertices[vertices.length - 1];
          const jNum = next.junctions.length + 1;
          finalToId = `J-${jNum}`;
          next.junctions.push({
            id: finalToId,
            name: `J-${jNum}`,
            lat: endPt.lat,
            lng: endPt.lng,
            feederId: targetFeederId,
          });
        }

        if (fromWtg && !fromWtg.feederId) fromWtg.feederId = targetFeederId;
        if (toWtg && !toWtg.feederId) toWtg.feederId = targetFeederId;

        const secCount = next.sections.filter((s) => s.feederId === targetFeederId).length + 1;
        const secId = `${targetFeederId.replace('-', '')}-S${secCount}-${Date.now()
          .toString()
          .slice(-2)}`;

        const newSec: LineSection = {
          id: secId,
          feederId: targetFeederId,
          fromNodeId,
          toNodeId: finalToId,
          vertices,
          measuredLengthKm: polylineLengthKm(vertices),
          bufferOverridePct: null,
          conductorId: next.config.network.defaultConductorId,
          circuitConfig: next.config.network.defaultCircuitConfig,
          status: 'active',
        };
        next.sections.push(newSec);
        return next;
      }
    );
  };

  const handleUpdateSectionVertices = (
    sectionId: string,
    vertices: GeoPoint[],
    commitHistory: boolean
  ) => {
    const apply = (prev: ProjectDataSnapshot): ProjectDataSnapshot => {
      const next = structuredClone(prev);
      const sec = next.sections.find((s) => s.id === sectionId);
      if (sec) {
        sec.vertices = vertices;
        sec.measuredLengthKm = polylineLengthKm(vertices);
      }
      return next;
    };
    if (commitHistory) {
      commitProjectChange(
        'Edit Route Geometry',
        sectionId,
        `Updated vertices on ${sectionId}`,
        apply
      );
    } else {
      setProject(apply);
    }
  };

  const handleSplitSection = (sectionId: string, splitPoint: GeoPoint, segIndex: number) => {
    commitProjectChange(
      'Split Section',
      sectionId,
      `Split ${sectionId} into two connected segments`,
      (prev) => {
        const next = structuredClone(prev);
        const idx = next.sections.findIndex((s) => s.id === sectionId);
        if (idx < 0) return prev;
        const orig = next.sections[idx];
        const jNum = next.junctions.length + 1;
        const jId = `J-${jNum}`;
        next.junctions.push({
          id: jId,
          name: `J-${jNum}`,
          lat: splitPoint.lat,
          lng: splitPoint.lng,
          feederId: orig.feederId,
        });

        const v1 = [...orig.vertices.slice(0, segIndex), splitPoint];
        const v2 = [splitPoint, ...orig.vertices.slice(segIndex)];

        const secA: LineSection = {
          ...orig,
          id: `${orig.id}a`,
          toNodeId: jId,
          vertices: v1,
          measuredLengthKm: polylineLengthKm(v1),
        };
        const secB: LineSection = {
          ...orig,
          id: `${orig.id}b`,
          fromNodeId: jId,
          vertices: v2,
          measuredLengthKm: polylineLengthKm(v2),
        };

        next.sections.splice(idx, 1, secA, secB);
        return next;
      }
    );
  };

  const handleMergeAdjacentSection = (sectionId: string) => {
    commitProjectChange(
      'Merge Sections',
      sectionId,
      `Merged ${sectionId} with downstream segment`,
      (prev) => {
        const next = structuredClone(prev);
        const sec = next.sections.find((s) => s.id === sectionId);
        if (!sec) return prev;
        const outgoing = next.sections.filter(
          (s) => s.feederId === sec.feederId && s.fromNodeId === sec.toNodeId && s.id !== sec.id
        );
        if (outgoing.length !== 1) return prev;
        const child = outgoing[0];
        const mergedVerts = [...sec.vertices, ...child.vertices.slice(1)];
        sec.toNodeId = child.toNodeId;
        sec.vertices = mergedVerts;
        sec.measuredLengthKm = polylineLengthKm(mergedVerts);
        next.sections = next.sections.filter((s) => s.id !== child.id);
        // Remove orphaned junction if it was a junction
        next.junctions = next.junctions.filter((j) => j.id !== child.fromNodeId);
        return next;
      }
    );
  };

  const handleUpdateSection = (sectionId: string, patch: Partial<LineSection>) => {
    commitProjectChange(
      'Edit Line Section',
      sectionId,
      `Updated properties of ${sectionId}`,
      (prev) => {
        const next = structuredClone(prev);
        const sec = next.sections.find((s) => s.id === sectionId);
        if (sec) Object.assign(sec, patch);
        return next;
      }
    );
  };

  const handleDeleteSection = (sectionId: string) => {
    setConfirmState({
      title: `Delete Section ${sectionId}`,
      message: `Are you sure you want to delete line section ${sectionId}? Connectivity and active feeder losses will recalculate immediately.`,
      confirmLabel: 'Delete Section',
      onConfirm: () => {
        commitProjectChange(
          'Delete Line Section',
          sectionId,
          `Deleted section ${sectionId}`,
          (prev) => {
            const next = structuredClone(prev);
            next.sections = next.sections.filter((s) => s.id !== sectionId);
            return next;
          }
        );
        if (selection?.type === 'section' && selection.id === sectionId) {
          setSelection(null);
        }
        setConfirmState(null);
      },
    });
  };

  const handleToggleFeederNotRequired = (feederId: string) => {
    commitProjectChange(
      'Toggle Feeder Status',
      feederId,
      `Toggled Not Required status on ${feederId}`,
      (prev) => {
        const next = structuredClone(prev);
        const f = next.feeders.find((x) => x.id === feederId);
        if (f) f.status = f.status === 'active' ? 'not_required' : 'active';
        return next;
      }
    );
  };

  const handleRequestDeleteFeeder = (feederId: string) => {
    const fName = project.feeders.find((f) => f.id === feederId)?.name ?? feederId;
    setConfirmState({
      title: `Delete ${fName}`,
      message: `Deleting ${fName} will remove its line sections and retain all associated WTGs as unassigned. You can Undo or Restore from Action History.`,
      confirmLabel: 'Delete Feeder',
      onConfirm: () => {
        commitProjectChange(
          'Delete Feeder',
          feederId,
          `Deleted feeder ${fName}; WTGs retained as unassigned`,
          (prev) => {
            const next = structuredClone(prev);
            next.feeders = next.feeders.filter((f) => f.id !== feederId);
            next.sections = next.sections.filter((s) => s.feederId !== feederId);
            next.junctions = next.junctions.filter((j) => j.feederId !== feederId);
            for (const w of next.wtgs) {
              if (w.feederId === feederId) w.feederId = null;
            }
            return next;
          }
        );
        if (selection?.type === 'feeder' && selection.id === feederId) {
          setSelection(null);
        }
        setConfirmState(null);
      },
    });
  };

  const handleToggleWtgNotRequired = (wtgId: string) => {
    commitProjectChange(
      'Toggle WTG Status',
      wtgId,
      `Toggled Not Required status on ${wtgId}`,
      (prev) => {
        const next = structuredClone(prev);
        const w = next.wtgs.find((x) => x.id === wtgId);
        if (w) w.status = w.status === 'active' ? 'not_required' : 'active';
        return next;
      }
    );
  };

  const handleDisconnectWtg = (wtgId: string) => {
    commitProjectChange(
      'Disconnect WTG',
      wtgId,
      `Disconnected ${wtgId} from feeder (coordinates and model retained)`,
      (prev) => {
        const next = structuredClone(prev);
        const w = next.wtgs.find((x) => x.id === wtgId);
        if (w) w.feederId = null;
        next.sections = next.sections.filter(
          (s) => s.fromNodeId !== wtgId && s.toNodeId !== wtgId
        );
        return next;
      }
    );
  };

  const handleReassignWtg = (wtgId: string, targetFeederId: string) => {
    commitProjectChange(
      'Reassign WTG',
      wtgId,
      `Reassigned ${wtgId} to ${targetFeederId}`,
      (prev) => {
        const next = structuredClone(prev);
        const w = next.wtgs.find((x) => x.id === wtgId);
        if (!w) return prev;
        // Remove previous sections directly attached to WTG
        next.sections = next.sections.filter(
          (s) => s.fromNodeId !== wtgId && s.toNodeId !== wtgId
        );
        w.feederId = targetFeederId;

        // Connect to closest node already on targetFeederId (or PSS)
        const targetNodes: { id: string; pt: GeoPoint }[] = [
          { id: next.pss.id, pt: { lat: next.pss.lat, lng: next.pss.lng } },
          ...next.wtgs
            .filter((other) => other.id !== wtgId && other.feederId === targetFeederId)
            .map((other) => ({ id: other.id, pt: { lat: other.lat, lng: other.lng } })),
        ];
        let best = targetNodes[0];
        let bestLen = Infinity;
        for (const cand of targetNodes) {
          const d = polylineLengthKm([cand.pt, { lat: w.lat, lng: w.lng }]);
          if (d < bestLen) {
            bestLen = d;
            best = cand;
          }
        }
        const verts = [best.pt, { lat: w.lat, lng: w.lng }];
        next.sections.push({
          id: `${targetFeederId.replace('-', '')}-R${Date.now().toString().slice(-3)}`,
          feederId: targetFeederId,
          fromNodeId: best.id,
          toNodeId: w.id,
          vertices: verts,
          measuredLengthKm: polylineLengthKm(verts),
          bufferOverridePct: null,
          conductorId: next.config.network.defaultConductorId,
          circuitConfig: next.config.network.defaultCircuitConfig,
          status: 'active',
        });
        return next;
      }
    );
  };

  const handleUpdateWtg = (wtgId: string, patch: Partial<WtgNode>) => {
    commitProjectChange('Update WTG', wtgId, `Updated ${wtgId}`, (prev) => {
      const next = structuredClone(prev);
      const w = next.wtgs.find((x) => x.id === wtgId);
      if (w) Object.assign(w, patch);
      return next;
    });
  };

  const handleUpdateWtgOverride = (wtgId: string, override: WtgProjectOverride | undefined) => {
    commitProjectChange(
      'WTG Override',
      wtgId,
      override ? `Applied project override on ${wtgId}` : `Cleared override on ${wtgId}`,
      (prev) => {
        const next = structuredClone(prev);
        const w = next.wtgs.find((x) => x.id === wtgId);
        if (w) w.override = override;
        return next;
      }
    );
  };

  const handleResetWtgCoords = (wtgId: string) => {
    commitProjectChange(
      'Restore Original Coords',
      wtgId,
      `Restored original imported coordinates for ${wtgId}`,
      (prev) => {
        const next = structuredClone(prev);
        const w = next.wtgs.find((x) => x.id === wtgId);
        if (w) {
          w.lat = w.originalLat;
          w.lng = w.originalLng;
        }
        return next;
      }
    );
  };

  const handleToggleWtgSelect = (wtgId: string) => {
    setProject((prev) => {
      const next = structuredClone(prev);
      const w = next.wtgs.find((x) => x.id === wtgId);
      if (w) w.selected = !w.selected;
      return next;
    });
  };

  const handleSelectUnassignedWtgs = () => {
    setProject((prev) => {
      const next = structuredClone(prev);
      for (const w of next.wtgs) {
        w.selected = w.status === 'active' && !w.feederId;
      }
      return next;
    });
  };

  const handleClearWtgSelection = () => {
    setProject((prev) => {
      const next = structuredClone(prev);
      for (const w of next.wtgs) {
        w.selected = false;
      }
      return next;
    });
  };

  const handleManualAssignWtgs = (wtgIds: string[], targetFeederId: string | 'NEW') => {
    if (wtgIds.length === 0) return;
    commitProjectChange(
      'Manual Assign WTGs',
      targetFeederId === 'NEW' ? 'New Feeder' : targetFeederId,
      `Manually assigned ${wtgIds.length} WTG(s) to ${
        targetFeederId === 'NEW' ? 'new feeder' : targetFeederId
      }`,
      (prev) => {
        const next = structuredClone(prev);
        const wtgIdSet = new Set(wtgIds);
        const activeTargets = next.wtgs.filter(
          (w) => wtgIdSet.has(w.id) && w.status === 'active'
        );
        if (activeTargets.length === 0) return prev;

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
            name: `Feeder ${String(nextNum).padStart(2, '0')} (Manual)`,
            color: FEEDER_COLORS[(nextNum - 1) % FEEDER_COLORS.length],
            status: 'active',
            pssId: next.pss.id,
            bufferOverridePct: null,
            routingNote: 'Manually assigned feeder group',
          });
        }

        // Remove any prior sections attached to WTGs changing feeder
        const changingIds = new Set(
          activeTargets.filter((w) => w.feederId !== destFeederId).map((w) => w.id)
        );
        next.sections = next.sections.filter(
          (s) => !changingIds.has(s.fromNodeId) && !changingIds.has(s.toNodeId)
        );

        for (const w of activeTargets) {
          w.feederId = destFeederId;
          w.selected = false;
        }
        // Also clear selection checkbox on any NR WTGs in list
        for (const w of next.wtgs) {
          if (wtgIdSet.has(w.id)) w.selected = false;
        }

        const pssPt = { lat: next.pss.lat, lng: next.pss.lng };
        const existingFeedNodes = new Set<string>([
          next.pss.id,
          ...next.wtgs
            .filter((w) => w.feederId === destFeederId && !changingIds.has(w.id))
            .map((w) => w.id),
        ]);

        // Greedily attach each newly assigned WTG to closest node already on destFeederId
        const pending = [...activeTargets.filter((w) => changingIds.has(w.id))];
        const getPt = (id: string): GeoPoint => {
          if (id === next.pss.id) return pssPt;
          const wt = next.wtgs.find((x) => x.id === id);
          return wt ? { lat: wt.lat, lng: wt.lng } : pssPt;
        };

        let secIdx = next.sections.filter((s) => s.feederId === destFeederId).length + 1;
        while (pending.length > 0) {
          let bestIdx = 0;
          let bestFrom = next.pss.id;
          let bestDist = Infinity;

          for (let i = 0; i < pending.length; i++) {
            const wp = { lat: pending[i].lat, lng: pending[i].lng };
            for (const candId of existingFeedNodes) {
              const d = haversineKm(getPt(candId), wp);
              if (d < bestDist) {
                bestDist = d;
                bestFrom = candId;
                bestIdx = i;
              }
            }
          }

          const chosen = pending.splice(bestIdx, 1)[0];
          const verts = [getPt(bestFrom), { lat: chosen.lat, lng: chosen.lng }];
          next.sections.push({
            id: `${destFeederId.replace('-', '')}-M${secIdx++}`,
            feederId: destFeederId,
            fromNodeId: bestFrom,
            toNodeId: chosen.id,
            vertices: verts,
            measuredLengthKm: polylineLengthKm(verts),
            bufferOverridePct: null,
            conductorId: next.config.network.defaultConductorId,
            circuitConfig: next.config.network.defaultCircuitConfig,
            status: 'active',
          });
          existingFeedNodes.add(chosen.id);
        }

        return next;
      }
    );
  };

  const handleSaveWtgModel = (model: WtgModelRecord) => {
    commitProjectChange('WTG Database', model.model, `Saved WTG model ${model.manufacturer} ${model.model}`, (prev) => {
      const next = structuredClone(prev);
      const idx = next.wtgModels.findIndex((m) => m.id === model.id);
      if (idx >= 0) next.wtgModels[idx] = model;
      else next.wtgModels.push(model);
      return next;
    });
  };

  const handleDuplicateWtgModel = (modelId: string) => {
    commitProjectChange('Duplicate WTG Model', modelId, `Duplicated WTG model`, (prev) => {
      const next = structuredClone(prev);
      const src = next.wtgModels.find((m) => m.id === modelId);
      if (src) {
        next.wtgModels.push({
          ...structuredClone(src),
          id: `wtg-copy-${Date.now()}`,
          model: `${src.model} (Copy)`,
          isManufacturerSupplied: false,
          source: `Copy of ${src.source}`,
        });
      }
      return next;
    });
  };

  const handleToggleWtgModelActive = (modelId: string) => {
    commitProjectChange('Toggle WTG Model', modelId, `Toggled active state`, (prev) => {
      const next = structuredClone(prev);
      const m = next.wtgModels.find((x) => x.id === modelId);
      if (m) m.active = !m.active;
      return next;
    });
  };

  const handleAssignModelToSelectedWtgs = (modelId: string) => {
    commitProjectChange('Bulk Assign WTG Model', modelId, `Assigned model to selected WTGs`, (prev) => {
      const next = structuredClone(prev);
      for (const w of next.wtgs) {
        if (w.selected) w.modelId = modelId;
      }
      return next;
    });
  };

  const handleSaveConductor = (cond: ConductorRecord) => {
    commitProjectChange('Conductor Database', cond.name, `Saved conductor ${cond.name}`, (prev) => {
      const next = structuredClone(prev);
      const idx = next.conductors.findIndex((c) => c.id === cond.id);
      if (idx >= 0) next.conductors[idx] = cond;
      else next.conductors.push(cond);
      return next;
    });
  };

  const selectedWtgCount = project.wtgs.filter((w) => w.selected).length;

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        projectName={project.config.details.name}
        onExportClick={() => {
          setReportInitialTab('overall');
          setActiveTab('reports');
        }}
      />

      {/* Project & Design Action Bar (when in Workspace) */}
      {activeTab === 'workspace' && (
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-1.5 flex items-center justify-between gap-3 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleNewProject}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={() => openFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open
            </button>
            <input
              ref={openFileInputRef}
              type="file"
              accept=".json"
              onChange={handleOpenProjectJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleSaveProjectJson}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save As
            </button>
            <button
              type="button"
              onClick={() => setShowKmzImport(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import KMZ/KML
            </button>
            <button
              type="button"
              onClick={handleExportKmz}
              title="Export Google Earth KMZ with per-feeder folders, WTGs, and conductors"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export KMZ
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded cursor-pointer whitespace-nowrap"
            >
              Reset Sample
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAutoDesignInitialScope('all_active');
                setShowAutoDesign(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto Tentative Design
            </button>

            <div className="h-4 w-px bg-slate-300" />

            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo last edit"
              aria-label="Undo"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo edit"
              aria-label="Redo"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded cursor-pointer whitespace-nowrap"
            >
              <Redo2 className="w-3.5 h-3.5" />
              Redo
            </button>
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              title="View action history and restore previous state"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {activeTab === 'workspace' && (
          <>
            <LeftNavigator
              wtgs={project.wtgs}
              feeders={project.feeders}
              sections={project.sections}
              calc={calc}
              layers={layers}
              selection={selection}
              onSelect={setSelection}
              onZoomToWtg={(id) => {
                const w = project.wtgs.find((x) => x.id === id);
                if (w) setFocusCoord({ lat: w.lat, lng: w.lng });
              }}
              onToggleLayer={(key) => setLayers((l) => ({ ...l, [key]: !l[key] }))}
              onToggleFeederNotRequired={handleToggleFeederNotRequired}
              onRequestDeleteFeeder={handleRequestDeleteFeeder}
              onToggleWtgSelect={handleToggleWtgSelect}
              onSelectUnassignedWtgs={handleSelectUnassignedWtgs}
              onClearWtgSelection={handleClearWtgSelection}
              onManualAssignWtgs={handleManualAssignWtgs}
              onAutoAssignSelectedWtgs={() => {
                setAutoDesignInitialScope('selected_only');
                setShowAutoDesign(true);
              }}
              onToggleWtgNotRequired={handleToggleWtgNotRequired}
            />

            <MapWorkspace
              wtgs={project.wtgs}
              junctions={project.junctions}
              pss={project.pss}
              feeders={project.feeders}
              sections={project.sections}
              referenceLayers={project.referenceLayers}
              layers={layers}
              layerStyle={layerStyle}
              calc={calc}
              selection={selection}
              toolMode={toolMode}
              basemapMode={basemapMode}
              focusCoord={focusCoord}
              onSetToolMode={setToolMode}
              onSetBasemapMode={setBasemapMode}
              onToggleLayer={(key) => setLayers((l) => ({ ...l, [key]: !l[key] }))}
              onUpdateLayerStyle={(patch) => setLayerStyle((s) => ({ ...s, ...patch }))}
              onSelect={setSelection}
              onAddSection={handleAddSection}
              onUpdateSectionVertices={handleUpdateSectionVertices}
              onSplitSection={handleSplitSection}
              onToggleWtgNotRequired={handleToggleWtgNotRequired}
              onDisconnectWtg={handleDisconnectWtg}
              onDeleteSection={handleDeleteSection}
              onToggleSectionNotRequired={(secId) => {
                const sec = project.sections.find((s) => s.id === secId);
                if (sec) {
                  handleUpdateSection(secId, {
                    status: sec.status === 'active' ? 'not_required' : 'active',
                  });
                }
              }}
            />

            <RightInspector
              selection={selection}
              config={project.config}
              wtgs={project.wtgs}
              wtgModels={project.wtgModels}
              conductors={project.conductors}
              feeders={project.feeders}
              sections={project.sections}
              referenceLayers={project.referenceLayers}
              pss={project.pss}
              calc={calc}
              onUpdateSection={handleUpdateSection}
              onDeleteSection={handleDeleteSection}
              onMergeAdjacentSection={handleMergeAdjacentSection}
              onOpenOtherConductorModal={(secId) => setOtherCondForSectionId(secId)}
              onUpdateWtg={handleUpdateWtg}
              onUpdateWtgOverride={handleUpdateWtgOverride}
              onReassignWtg={handleReassignWtg}
              onDisconnectWtg={handleDisconnectWtg}
              onResetWtgCoords={handleResetWtgCoords}
              onUpdateFeeder={(feederId, patch) => {
                commitProjectChange('Update Feeder', feederId, `Updated ${feederId}`, (prev) => {
                  const next = structuredClone(prev);
                  const f = next.feeders.find((x) => x.id === feederId);
                  if (f) Object.assign(f, patch);
                  return next;
                });
              }}
              onRequestDeleteFeeder={handleRequestDeleteFeeder}
              onUpdatePss={(patch) => {
                commitProjectChange('Update PSS', project.pss.id, 'Updated PSS parameters', (prev) => ({
                  ...prev,
                  pss: { ...prev.pss, ...patch },
                }));
              }}
              onApplyProjectWtgModel={handleApplyProjectWtgModel}
              onConvertRoadToSection={handleConvertRoadToSection}
              onDeleteRoad={handleDeleteRoad}
              onJumpToValidation={() => {
                setReportInitialTab('validation');
                setActiveTab('reports');
              }}
            />
          </>
        )}

        {activeTab === 'setup' && (
          <ProjectSetupView
            config={project.config}
            pss={project.pss}
            ehv220={project.ehv220}
            wtgModels={project.wtgModels}
            conductors={project.conductors}
            calc={calc}
            onUpdateConfig={(patch: Partial<ProjectConfig>) => {
              commitProjectChange('Project Setup', 'Config', 'Updated project assumptions', (prev) => ({
                ...prev,
                config: { ...prev.config, ...patch },
              }));
            }}
            onApplyProjectWtgModel={handleApplyProjectWtgModel}
            onUpdatePss={(patch: Partial<PssStation>) => {
              commitProjectChange('PSS Setup', project.pss.id, 'Updated PSS settings', (prev) => ({
                ...prev,
                pss: { ...prev.pss, ...patch },
              }));
            }}
            onUpdateEhv220={(patch: Partial<Ehv220Line>) => {
              commitProjectChange('220kV EHV Setup', 'EHV-220kV', 'Updated 220 kV EHV line', (prev) => ({
                ...prev,
                ehv220: { ...prev.ehv220, ...patch },
              }));
            }}
          />
        )}

        {activeTab === 'databases' && (
          <DatabasesView
            wtgModels={project.wtgModels}
            conductors={project.conductors}
            wtgs={project.wtgs}
            onSaveWtgModel={handleSaveWtgModel}
            onDuplicateWtgModel={handleDuplicateWtgModel}
            onToggleWtgModelActive={handleToggleWtgModelActive}
            onAssignModelToSelectedWtgs={handleAssignModelToSelectedWtgs}
            onSaveConductor={handleSaveConductor}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            key={reportInitialTab}
            project={project}
            calc={calc}
            initialSubTab={reportInitialTab}
          />
        )}
      </main>

      {/* Modals */}
      {showAutoDesign && (
        <AutoDesignModal
          config={project.config}
          conductors={project.conductors}
          selectedWtgCount={selectedWtgCount}
          initialScope={autoDesignInitialScope}
          onClose={() => setShowAutoDesign(false)}
          onRun={handleRunAutoDesign}
        />
      )}

      {showKmzImport && (
        <KmzImportModal
          defaultModelId={
            project.config.details.projectWtgModelId ||
            project.wtgModels.find((m) => m.active)?.id ||
            project.wtgModels[0]?.id ||
            ''
          }
          defaultConductorId={project.config.network.defaultConductorId}
          defaultCircuitConfig={project.config.network.defaultCircuitConfig}
          fallbackPss={{ lat: project.pss.lat, lng: project.pss.lng }}
          wtgModels={project.wtgModels}
          conductors={project.conductors}
          onClose={() => setShowKmzImport(false)}
          onApplyImport={handleApplyKmzImport}
        />
      )}

      {otherCondForSectionId && (
        <OtherConductorModal
          onClose={() => setOtherCondForSectionId(null)}
          onSave={(cond) => {
            commitProjectChange(
              'Custom Conductor',
              cond.name,
              `Added custom conductor ${cond.name} and assigned to ${otherCondForSectionId}`,
              (prev) => {
                const next = structuredClone(prev);
                next.conductors.push(cond);
                const sec = next.sections.find((s) => s.id === otherCondForSectionId);
                if (sec) sec.conductorId = cond.id;
                return next;
              }
            );
            setOtherCondForSectionId(null);
          }}
        />
      )}

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          onCancel={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      {showHistoryModal && (
        <HistoryModal
          history={actionHistory}
          onClose={() => setShowHistoryModal(false)}
          onRestoreEntry={(entry) => {
            commitProjectChange(
              'Restore Snapshot',
              entry.affectedObject,
              `Restored state prior to "${entry.actionType}"`,
              () => structuredClone(entry.snapshot)
            );
            setShowHistoryModal(false);
            setSelection(null);
          }}
        />
      )}
    </div>
  );
}
