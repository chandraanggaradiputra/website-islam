'use client';

import React, { useState } from 'react';
import { Info, Video } from 'lucide-react';

interface KajianDetailTabsProps {
  tab1Content: React.ReactNode;
  tab2Content: React.ReactNode;
}

export function KajianDetailTabs({ tab1Content, tab2Content }: KajianDetailTabsProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'materi'>('info');

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Detail informasi kajian"
        className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
      >
        <button
          type="button"
          role="tab"
          id="tab-info-kajian"
          aria-selected={activeTab === 'info'}
          aria-controls="panel-info-kajian"
          onClick={() => setActiveTab('info')}
          className={`flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#093c96] ${
            activeTab === 'info'
              ? 'bg-white dark:bg-slate-900 text-[#093c96] dark:text-blue-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Informasi Kajian</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-materi-siaran"
          aria-selected={activeTab === 'materi'}
          aria-controls="panel-materi-siaran"
          onClick={() => setActiveTab('materi')}
          className={`flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#093c96] ${
            activeTab === 'materi'
              ? 'bg-white dark:bg-slate-900 text-[#093c96] dark:text-blue-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Materi &amp; Siaran</span>
        </button>
      </div>

      <div
        role="tabpanel"
        id="panel-info-kajian"
        aria-labelledby="tab-info-kajian"
        hidden={activeTab !== 'info'}
      >
        {activeTab === 'info' && tab1Content}
      </div>

      <div
        role="tabpanel"
        id="panel-materi-siaran"
        aria-labelledby="tab-materi-siaran"
        hidden={activeTab !== 'materi'}
      >
        {activeTab === 'materi' && tab2Content}
      </div>
    </div>
  );
}
