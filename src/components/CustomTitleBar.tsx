import React from 'react';
import { Minus, Square, X, PanelBottomClose, Sparkles } from 'lucide-react';
import { useT } from '../core/i18n';
import type { WindowControlAction } from '../core/types';
import { isElectronRuntime } from '../core/platformBridge';

interface CustomTitleBarProps {
  subtitle?: string;
}

export const CustomTitleBar: React.FC<CustomTitleBarProps> = ({ subtitle }) => {
  const { t } = useT();
  const isDesktop = isElectronRuntime();
  const handleControl = (action: WindowControlAction) => {
    window.focusApi?.windowControl(action);
  };

  return (
    <header className="app-drag pointer-events-auto absolute inset-x-0 top-0 z-30 flex h-9 items-center justify-between bg-transparent px-3 pt-1.5 text-espresso">
      <div className="flex items-center gap-1.5 rounded-full border border-oak/75 bg-cream/80 px-2.5 py-0.5 shadow-xs backdrop-blur-md">
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-terracotta/15 text-terracotta">
          <Sparkles className="h-2.5 w-2.5" />
        </span>
        <span className="font-display text-xs font-bold tracking-wide text-espresso">
          Cozy Focus
        </span>
        {subtitle && (
          <span className="text-[10px] font-semibold text-mocha">
            • {subtitle}
          </span>
        )}
      </div>

      {isDesktop && (
        <div className="app-no-drag flex items-center gap-0.5 rounded-full border border-oak/75 bg-cream/80 px-1 py-0.5 shadow-xs backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleControl('hideToTray')}
            title={t.hideToTray}
            aria-label={t.hideToTray}
            className="flex h-6 w-6 items-center justify-center rounded-full text-mocha transition-colors hover:bg-oak/60 hover:text-espresso"
          >
            <PanelBottomClose className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => handleControl('minimize')}
            title={t.minimize}
            aria-label={t.minimize}
            className="flex h-6 w-6 items-center justify-center rounded-full text-mocha transition-colors hover:bg-oak/60 hover:text-espresso"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => handleControl('maximize')}
            title={t.maximize}
            aria-label={t.maximize}
            className="flex h-6 w-6 items-center justify-center rounded-full text-mocha transition-colors hover:bg-oak/60 hover:text-espresso"
          >
            <Square className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={() => handleControl('close')}
            title={t.close}
            aria-label={t.close}
            className="flex h-6 w-6 items-center justify-center rounded-full text-mocha transition-colors hover:bg-terracotta hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </header>
  );
};
