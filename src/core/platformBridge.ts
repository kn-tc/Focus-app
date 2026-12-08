import { createMobileFocusApi } from './mobilePlatformApi';

/**
 * Ensures `window.focusApi` exists on every platform:
 * - On Electron (Windows / macOS), preload.ts already injects `window.focusApi`.
 * - On Capacitor (Android / iOS) or web preview, initializes the offline
 *   sql.js + IndexedDB mobile FocusApi adapter transparently.
 */
export async function ensurePlatformApi(): Promise<void> {
  if (typeof window !== 'undefined' && !window.focusApi) {
    window.focusApi = await createMobileFocusApi();
  }
}

export function isElectronRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    navigator.userAgent.toLowerCase().includes('electron')
  );
}
