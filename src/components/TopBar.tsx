import React from 'react';
import { AppViewTab } from '../types/grid';
import { Download } from 'lucide-react';

interface TopBarProps {
  activeTab: AppViewTab;
  onSelectTab: (tab: AppViewTab) => void;
  projectName: string;
  onExportClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  projectName,
  onExportClick,
}) => {
  const navItems: { id: AppViewTab; label: string }[] = [
    { id: 'workspace', label: 'Design Workspace' },
    { id: 'setup', label: 'Project Setup' },
    { id: 'databases', label: 'Databases' },
    { id: 'reports', label: 'Reports & Validation' },
  ];

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single-element Brand Wordmark */}
      <div className="flex items-center min-w-0">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          GridLine 33kV
        </span>
      </div>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav aria-label="Primary sections" className="flex items-center gap-6">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'border-sky-700 text-sky-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 Primary Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onExportClick}
          title={`Export deliverables for ${projectName}`}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Export Report
        </button>
      </div>
    </header>
  );
};
