import React, { useMemo, useState } from 'react';
import {
  CalculationSnapshot,
  Feeder,
  LayerVisibility,
  LineSection,
  WtgNode,
} from '../types/grid';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Search,
  Trash2,
  Ban,
  CheckCircle2,
  GitBranchPlus,
  Sparkles,
} from 'lucide-react';

export type SelectionTarget =
  | { type: 'wtg'; id: string }
  | { type: 'section'; id: string }
  | { type: 'feeder'; id: string }
  | { type: 'pss'; id: string }
  | { type: 'road'; id: string }
  | null;

interface LeftNavigatorProps {
  wtgs: WtgNode[];
  feeders: Feeder[];
  sections: LineSection[];
  calc: CalculationSnapshot;
  layers: LayerVisibility;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onZoomToWtg: (wtgId: string) => void;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  onToggleFeederNotRequired: (feederId: string) => void;
  onRequestDeleteFeeder: (feederId: string) => void;
  onToggleWtgSelect: (wtgId: string) => void;
  onSelectUnassignedWtgs: () => void;
  onClearWtgSelection: () => void;
  onManualAssignWtgs: (wtgIds: string[], targetFeederId: string | 'NEW') => void;
  onAutoAssignSelectedWtgs: () => void;
  onToggleWtgNotRequired: (wtgId: string) => void;
}

export const LeftNavigator: React.FC<LeftNavigatorProps> = ({
  wtgs,
  feeders,
  sections,
  calc,
  layers,
  selection,
  onSelect,
  onZoomToWtg,
  onToggleLayer,
  onToggleFeederNotRequired,
  onRequestDeleteFeeder,
  onToggleWtgSelect,
  onSelectUnassignedWtgs,
  onClearWtgSelection,
  onManualAssignWtgs,
  onAutoAssignSelectedWtgs,
  onToggleWtgNotRequired,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFeeders, setExpandedFeeders] = useState<Record<string, boolean>>({});
  const [layersOpen, setLayersOpen] = useState(true);
  const [activeListTab, setActiveListTab] = useState<'feeders' | 'wtgs'>('feeders');
  const [batchTargetFeeder, setBatchTargetFeeder] = useState<string>('NEW');

  const feederCalcMap = useMemo(
    () => new Map(calc.feederResults.map((f) => [f.feederId, f])),
    [calc.feederResults]
  );
  const sectionCalcMap = useMemo(
    () => new Map(calc.sectionResults.map((s) => [s.sectionId, s])),
    [calc.sectionResults]
  );
  const wtgCalcMap = useMemo(
    () => new Map(calc.wtgResults.map((w) => [w.wtgId, w])),
    [calc.wtgResults]
  );

  const q = searchQuery.trim().toLowerCase();

  const filteredFeeders = useMemo(() => {
    if (!q) return feeders;
    return feeders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        sections.some(
          (s) =>
            s.feederId === f.id &&
            (s.id.toLowerCase().includes(q) ||
              s.fromNodeId.toLowerCase().includes(q) ||
              s.toNodeId.toLowerCase().includes(q))
        )
    );
  }, [feeders, sections, q]);

  const filteredWtgs = useMemo(() => {
    if (!q) return wtgs;
    return wtgs.filter((w) => {
      const coordStr = `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`;
      return (
        w.name.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q) ||
        (w.feederId ?? 'unassigned').toLowerCase().includes(q) ||
        coordStr.includes(q)
      );
    });
  }, [wtgs, q]);

  const checkedWtgIds = useMemo(
    () => wtgs.filter((w) => w.selected).map((w) => w.id),
    [wtgs]
  );

  const unassignedActiveCount = useMemo(
    () => wtgs.filter((w) => w.status === 'active' && !w.feederId).length,
    [wtgs]
  );

  const toggleFeederExpand = (id: string) => {
    setExpandedFeeders((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const layerItems: { key: keyof LayerVisibility; label: string }[] = [
    { key: 'wtgs', label: 'WTG Locations' },
    { key: 'feeders', label: '33 kV Overhead Feeders' },
    { key: 'feederZones', label: 'Feeder Zone Polygons' },
    { key: 'pss', label: 'PSS Substation' },
    { key: 'roads', label: 'Access Roads / Normal Lines' },
    { key: 'boundaries', label: 'Project Boundary' },
    { key: 'existingWtgs', label: 'Existing WTGs' },
    { key: 'labels', label: 'WTG & Section Labels' },
    { key: 'sectionMetrics', label: 'Length & Conductor Callouts' },
  ];

  const effectiveTargetFeeder =
    batchTargetFeeder === 'NEW' || feeders.some((f) => f.id === batchTargetFeeder)
      ? batchTargetFeeder
      : 'NEW';

  return (
    <aside
      aria-label="Network and layer navigator"
      className="w-68 bg-white border-r border-slate-200 flex flex-col shrink-0 h-full overflow-hidden"
    >
      {/* Search Bar */}
      <div className="p-3 border-b border-slate-200">
        <label htmlFor="nav-search-input" className="sr-only">
          Search WTG ID, feeder ID, or coordinates
        </label>
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="nav-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search WTG, feeder, or lat,lng..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
          />
        </div>
      </div>

      {/* Map Layers Accordion */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setLayersOpen((o) => !o)}
          aria-expanded={layersOpen}
          className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <span>Map Layers</span>
          {layersOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
          )}
        </button>
        {layersOpen && (
          <div className="px-3 pb-2.5 grid grid-cols-1 gap-1">
            {layerItems.map((layer) => (
              <button
                key={layer.key}
                type="button"
                onClick={() => onToggleLayer(layer.key)}
                className="flex items-center justify-between px-2 py-1 text-xs rounded hover:bg-slate-50 text-left cursor-pointer"
              >
                <span className={layers[layer.key] ? 'text-slate-800' : 'text-slate-400'}>
                  {layer.label}
                </span>
                {layers[layer.key] ? (
                  <Eye className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Segmented Switcher: Feeders vs WTGs */}
      <div className="p-2 border-b border-slate-200 bg-slate-50/70">
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 rounded-md">
          <button
            type="button"
            onClick={() => setActiveListTab('feeders')}
            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              activeListTab === 'feeders'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Feeders ({feeders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveListTab('wtgs')}
            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              activeListTab === 'wtgs'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            WTGs ({wtgs.length})
          </button>
        </div>
      </div>

      {/* Manual & Auto Feeder Assignment Controls when WTGs tab is active */}
      {activeListTab === 'wtgs' && (
        <div className="px-2.5 py-2 border-b border-slate-200 bg-slate-50 space-y-2 shrink-0">
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span className="font-medium tabular-nums">
              {checkedWtgIds.length} checked
              {unassignedActiveCount > 0 ? ` · ${unassignedActiveCount} unassigned` : ''}
            </span>
            <div className="flex items-center gap-2">
              {unassignedActiveCount > 0 && (
                <button
                  type="button"
                  onClick={onSelectUnassignedWtgs}
                  className="text-sky-700 hover:underline font-medium cursor-pointer"
                >
                  Check Unassigned
                </button>
              )}
              {checkedWtgIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearWtgSelection}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {checkedWtgIds.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-slate-200">
              <label htmlFor="wtg-batch-feeder" className="block text-[11px] font-semibold text-slate-700">
                Assign Checked WTGs to Feeder
              </label>
              <select
                id="wtg-batch-feeder"
                value={effectiveTargetFeeder}
                onChange={(e) => setBatchTargetFeeder(e.target.value)}
                className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-sky-600"
              >
                <option value="NEW">+ Create New Feeder</option>
                {feeders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.id})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onManualAssignWtgs(checkedWtgIds, effectiveTargetFeeder)}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded cursor-pointer"
                >
                  <GitBranchPlus className="w-3 h-3" aria-hidden="true" />
                  Manual Assign
                </button>
                <button
                  type="button"
                  onClick={onAutoAssignSelectedWtgs}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-300 hover:bg-sky-100 rounded cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Auto Assign
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tree / List Content */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {activeListTab === 'feeders' ? (
          filteredFeeders.length === 0 ? (
            <div className="p-4 text-xs text-slate-500 text-center">
              No feeders defined. Use Draw or Auto Tentative Design to route feeders from PSS.
            </div>
          ) : (
            filteredFeeders.map((feeder) => {
              const fCalc = feederCalcMap.get(feeder.id);
              const fSections = sections.filter((s) => s.feederId === feeder.id);
              const isExpanded = expandedFeeders[feeder.id] ?? true;
              const isSelected = selection?.type === 'feeder' && selection.id === feeder.id;
              const isNR = feeder.status === 'not_required';

              return (
                <div key={feeder.id} className="py-1.5">
                  <div
                    className={`px-2.5 py-1.5 flex items-center justify-between gap-1.5 ${
                      isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleFeederExpand(feeder.id)}
                      aria-label={`Toggle ${feeder.name} sections`}
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelect({ type: 'feeder', id: feeder.id })}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: isNR ? '#94a3b8' : feeder.color }}
                        />
                        <span
                          className={`text-xs font-semibold truncate ${
                            isNR ? 'text-slate-400 line-through' : 'text-slate-900'
                          }`}
                        >
                          {feeder.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                        {isNR
                          ? 'Not Required (Excluded)'
                          : `${fCalc?.activeWtgCount ?? 0} WTGs · ${(
                              fCalc?.totalCapacityMw ?? 0
                            ).toFixed(1)} MW · ${(fCalc?.totalPowerLossKw ?? 0).toFixed(1)} kW`}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFeederNotRequired(feeder.id)}
                        title={isNR ? `Activate ${feeder.name}` : `Mark ${feeder.name} Not Required`}
                        aria-label={
                          isNR ? `Activate ${feeder.name}` : `Mark ${feeder.name} Not Required`
                        }
                        className={`p-1 rounded hover:bg-slate-200/70 cursor-pointer ${
                          isNR ? 'text-amber-600' : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        {isNR ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteFeeder(feeder.id)}
                        title={`Delete ${feeder.name}`}
                        aria-label={`Delete ${feeder.name}`}
                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && fSections.length > 0 && (
                    <div className="pl-7 pr-2 space-y-0.5 mt-0.5">
                      {fSections.map((sec) => {
                        const sCalc = sectionCalcMap.get(sec.id);
                        const secSelected =
                          selection?.type === 'section' && selection.id === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => onSelect({ type: 'section', id: sec.id })}
                            className={`w-full px-2 py-1 rounded text-left flex items-center justify-between text-[11px] cursor-pointer ${
                              secSelected
                                ? 'bg-sky-100/80 text-sky-900 font-medium'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">
                              {sec.id} ({sec.circuitConfig})
                            </span>
                            <span
                              className={`tabular-nums shrink-0 ml-2 ${
                                sCalc?.overloaded ? 'text-red-600 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              {sCalc ? `${sCalc.powerLossKw.toFixed(1)} kW` : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : filteredWtgs.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 text-center">
            No WTGs match the current search filter.
          </div>
        ) : (
          filteredWtgs.map((wtg) => {
            const wCalc = wtgCalcMap.get(wtg.id);
            const isSelected = selection?.type === 'wtg' && selection.id === wtg.id;
            const isNR = wtg.status === 'not_required';

            return (
              <div
                key={wtg.id}
                className={`px-3 py-2 flex items-center gap-2 ${
                  isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={wtg.selected}
                  onChange={() => onToggleWtgSelect(wtg.id)}
                  aria-label={`Select ${wtg.name} for batch actions`}
                  className="rounded border-slate-300 text-sky-700 focus:ring-sky-600 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSelect({ type: 'wtg', id: wtg.id });
                    onZoomToWtg(wtg.id);
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold truncate ${
                        isNR ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {wtg.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {(wCalc?.ratedMw ?? 0).toFixed(2)} MW
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {isNR
                      ? 'Not Required'
                      : wtg.feederId
                      ? `${wtg.feederId} · ${(wCalc?.totalPowerLossKw ?? 0).toFixed(1)} kW tx`
                      : 'Unassigned'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWtgNotRequired(wtg.id)}
                  title={isNR ? `Mark ${wtg.name} Active` : `Mark ${wtg.name} Not Required`}
                  aria-label={isNR ? `Mark ${wtg.name} Active` : `Mark ${wtg.name} Not Required`}
                  className={`p-1 rounded hover:bg-slate-200/70 cursor-pointer ${
                    isNR ? 'text-amber-600' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  {isNR ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Ban className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};

