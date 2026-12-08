import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, FolderCheck, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { useT } from '../core/i18n';

const MIT_LICENSE_TEXT = `MIT License

Copyright (c) 2026 kn-tc

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const OPEN_SOURCE_LIBS = [
  'Electron (MIT)',
  'React & React DOM (MIT)',
  'Three.js (MIT)',
  'sql.js (MIT)',
  'Framer Motion (MIT)',
  'Zustand (MIT)',
  'Tailwind CSS (MIT)',
  'Lucide Icons (ISC)',
  'Capacitor (MIT)',
  'Fontsource Nunito & Quicksand (OFL-1.1 / MIT)',
];

export interface LicenseComplianceNoticeProps {
  isReady: boolean;
  blockedByOtherModal?: boolean;
}

export function triggerOpenLicenseModal(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cozy-open-license'));
  }
}

export const LicenseComplianceNotice: React.FC<LicenseComplianceNoticeProps> = ({
  isReady,
  blockedByOtherModal = false,
}) => {
  const { t } = useT();
  const [toastVisible, setToastVisible] = useState(false);
  const [hasShownToast, setHasShownToast] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [hovered, setHovered] = useState(false);

  // Show reassuring license compliance banner once upon startup once app is ready
  useEffect(() => {
    if (!isReady || blockedByOtherModal || hasShownToast) return;
    const showTimer = window.setTimeout(() => {
      setToastVisible(true);
      setHasShownToast(true);
    }, 600);
    return () => window.clearTimeout(showTimer);
  }, [isReady, blockedByOtherModal, hasShownToast]);

  // Gently auto-dismiss after 12s unless hovered or user opened full modal
  useEffect(() => {
    if (!toastVisible || hovered || modalOpen) return;
    const hideTimer = window.setTimeout(() => {
      setToastVisible(false);
    }, 12_000);
    return () => window.clearTimeout(hideTimer);
  }, [toastVisible, hovered, modalOpen]);

  // Allow Settings modal to re-open the license compliance dialog anytime
  useEffect(() => {
    const onOpen = () => {
      setToastVisible(false);
      setModalOpen(true);
    };
    window.addEventListener('cozy-open-license', onOpen);
    return () => window.removeEventListener('cozy-open-license', onOpen);
  }, []);

  return (
    <>
      {/* Startup Reassuring Compliance Toast (bottom-right, never overlaps left hint or center dock) */}
      <AnimatePresence>
        {toastVisible && !modalOpen && (
          <motion.aside
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            aria-label={t.licenseToastTitle}
            className="fixed right-4 bottom-4 z-40 w-[min(360px,calc(100vw-2rem))] rounded-3xl border border-oak bg-cream/95 p-3.5 shadow-xl backdrop-blur-md"
          >
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-sage/25 text-sage-dark">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-xs font-bold text-espresso">
                    {t.licenseToastTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setToastVisible(false)}
                    aria-label={t.close}
                    className="-mt-0.5 rounded-full p-1 text-mocha transition-colors hover:bg-oak/40 hover:text-espresso"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-mocha">
                  {t.licenseToastBody}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setToastVisible(false);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-oak bg-cream-soft px-2.5 py-1 text-[11px] font-bold text-espresso transition-colors hover:bg-oak/45"
                  >
                    <FileText className="h-3 w-3 text-sage-dark" />
                    {t.viewLicense}
                  </button>
                  <button
                    type="button"
                    onClick={() => setToastVisible(false)}
                    className="rounded-xl bg-sage-dark px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-sage"
                  >
                    {t.understood}
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Full License & Compliance Inspection Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/45 p-4 backdrop-blur-xs">
            <motion.section
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16 }}
              className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-oak bg-cream shadow-2xl"
            >
              <header className="flex items-start justify-between gap-3 border-b border-oak/75 bg-cream-soft px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sage/25 text-sage-dark">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-bold text-espresso">
                      {t.licenseModalTitle}
                    </h2>
                    <p className="text-[11px] font-semibold text-mocha">
                      {t.licenseModalSubtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label={t.close}
                  className="rounded-full p-1.5 text-mocha transition-colors hover:bg-oak/45 hover:text-espresso"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>

              <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
                <div className="flex items-start gap-2.5 rounded-2xl border border-sage/45 bg-sage/12 p-3 text-xs text-espresso">
                  <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-sage-dark" />
                  <p className="leading-relaxed">{t.licensePrivacyPoint}</p>
                </div>

                <div className="flex items-start gap-2.5 rounded-2xl border border-oak/75 bg-cream-soft p-3 text-xs text-espresso">
                  <FolderCheck className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                  <p className="leading-relaxed">{t.licenseFolderPoint}</p>
                </div>

                <div>
                  <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-mocha">
                    MIT License (LICENSE.txt)
                  </h3>
                  <pre className="max-h-44 overflow-y-auto rounded-2xl border border-oak/80 bg-cream-soft p-3 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-espresso">
                    {MIT_LICENSE_TEXT}
                  </pre>
                </div>

                <div>
                  <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-mocha">
                    {t.openSourceStack}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {OPEN_SOURCE_LIBS.map((lib) => (
                      <span
                        key={lib}
                        className="rounded-lg border border-oak/75 bg-cream-soft px-2 py-0.5 text-[10.5px] font-semibold text-mocha"
                      >
                        {lib}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <footer className="flex justify-end border-t border-oak/75 bg-cream-soft px-5 py-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl bg-espresso px-4 py-2 font-display text-xs font-bold text-cream shadow-xs transition-colors hover:bg-espresso/90"
                >
                  {t.understood}
                </button>
              </footer>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
