import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Droplets,
  Leaf,
  Package,
  Sparkles,
  Sprout,
  Trees,
  X,
} from 'lucide-react';
import type {
  ForestCareAction,
  ForestSupplyType,
  PlantedTree,
  TreeGrowthStage,
  TreeSpeciesId,
} from '../../core/types';
import { useFocusStore } from '../../core/store';
import {
  localizeStageLabel,
  localizeTreeSpecies,
  useT,
} from '../../core/i18n';
import {
  FOREST_PLOTS,
  FOREST_SUPPLIES_CATALOG,
  getForestPlotById,
  getTreeNextStageXp,
  getTreeSpeciesById,
  TREE_SPECIES,
  type TreeSpeciesDef,
} from '../../data/catalog';

// ============================================================================
// Cozy Focus — 3D Whispering Forest Garden Drawer (Bilingual EN / VI)
// Plant 6 tree species across 8 interactive 3D plots, buy supplies & nurture!
// ============================================================================

export interface ForestGardenSheetProps {
  /** Override open state; defaults to Zustand activeSheet === 'forest'. */
  isOpen?: boolean;
  /** Override close handler; defaults to setActiveSheet('none'). */
  onClose?: () => void;
  /** Currently selected plot ID synced with Forest3DCanvas. */
  selectedPlotId?: string | null;
  /** Syncs plot selection back to Forest3DCanvas. */
  onSelectPlot?: (plotId: string) => void;
  /** Fires visual 3D water/fertilizer burst particles on Forest3DCanvas. */
  onCareBurst?: (plotId: string, kind: 'water' | 'fertilize') => void;
}

const STAGE_MIN_XP: Record<TreeGrowthStage, number> = {
  0: 0,
  1: 20,
  2: 50,
  3: 100,
  4: 180,
};

const PLOT_LABELS_VI: Record<string, string> = {
  plot_0: 'Trảng Bắc',
  plot_1: 'Đồi Nắng',
  plot_2: 'Suối Đông',
  plot_3: 'Khúc Đèn Lồng',
  plot_4: 'Đồng Cỏ Nam',
  plot_5: 'Hốc Rêu Xanh',
  plot_6: 'Đá Cuội Tây',
  plot_7: 'Gò Yên Tĩnh',
};

const SPECIES_DESC_VI: Record<TreeSpeciesId, string> = {
  pine: 'Tán thông nhiều tầng xanh mướt và thơm dịu quanh năm.',
  sakura: 'Cành hoa anh đào nở rộ sắc hồng phớt với cánh hoa bay nhẹ.',
  ginkgo: 'Tán lá bạch quả vàng óng ấm áp như nắng thu trong khu rừng.',
  bamboo: 'Khóm trúc ngọc xanh cao thanh tịnh, xào xạc theo làn gió.',
  willow: 'Tán liễu rủ mềm mại đung đưa êm ả bên mặt hồ lấp lánh.',
  oak: 'Cây sồi cổ thụ vững chãi treo đèn lồng phát sáng khi trưởng thành.',
};

function computeStageProgressPct(tree: PlantedTree): number {
  const nextXp = getTreeNextStageXp(tree.stage);
  if (nextXp === null) return 100;
  const floorXp = STAGE_MIN_XP[tree.stage] ?? 0;
  const span = Math.max(1, nextXp - floorXp);
  const pct = ((tree.growthXp - floorXp) / span) * 100;
  return Math.max(4, Math.min(100, Math.round(pct)));
}

export const ForestGardenSheet: React.FC<ForestGardenSheetProps> = ({
  isOpen,
  onClose,
  selectedPlotId: selectedPlotIdProp,
  onSelectPlot,
  onCareBurst,
}) => {
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const profile = useFocusStore((s) => s.profile);
  const forestTrees = useFocusStore((s) => s.forestTrees);
  const forestSupplies = useFocusStore((s) => s.forestSupplies);

  const plantForestTree = useFocusStore((s) => s.plantForestTree);
  const buyForestSupply = useFocusStore((s) => s.buyForestSupply);
  const careForForestTree = useFocusStore((s) => s.careForForestTree);

  const { lang, t } = useT();
  const isVi = lang === 'vi';

  const visible = isOpen ?? activeSheet === 'forest';
  const handleClose = onClose ?? (() => setActiveSheet('none'));

  const [internalPlotId, setInternalPlotId] = useState<string>('plot_0');
  const activePlotId = selectedPlotIdProp || internalPlotId || 'plot_0';

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (selectedPlotIdProp) {
      setInternalPlotId(selectedPlotIdProp);
    }
  }, [selectedPlotIdProp]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, handleClose]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(id);
  }, [notice]);

  const treeByPlot = useMemo(() => {
    const map = new Map<string, PlantedTree>();
    for (const tree of forestTrees) {
      map.set(tree.plotId, tree);
    }
    return map;
  }, [forestTrees]);

  const activePlotDef = useMemo(
    () => getForestPlotById(activePlotId) ?? FOREST_PLOTS[0],
    [activePlotId]
  );

  const activePlotLabel = isVi
    ? (PLOT_LABELS_VI[activePlotDef.plotId] ?? activePlotDef.label)
    : activePlotDef.label;

  const activeTree = treeByPlot.get(activePlotDef.plotId) ?? null;
  const activeSpecies = activeTree
    ? getTreeSpeciesById(activeTree.speciesId)
    : null;

  const socksBalance = profile?.socksBalance ?? 0;
  const waterDrops = forestSupplies?.waterDrops ?? 0;
  const fertilizerBags = forestSupplies?.fertilizerBags ?? 0;

  const handleSelectPlot = (plotId: string) => {
    setInternalPlotId(plotId);
    onSelectPlot?.(plotId);
  };

  const handleBuySupply = async (supplyType: ForestSupplyType) => {
    if (busyKey) return;
    const supplyDef = FOREST_SUPPLIES_CATALOG[supplyType];
    if (socksBalance < supplyDef.costSocks) {
      setNotice({
        kind: 'error',
        text: isVi
          ? `Cần ${supplyDef.costSocks.toLocaleString()} ${t.socks} để mua vật phẩm này.`
          : `Need ${supplyDef.costSocks.toLocaleString()} ${t.socks} for ${supplyDef.name}.`,
      });
      return;
    }

    setBusyKey(`supply:${supplyType}`);
    try {
      const res = await buyForestSupply(
        supplyType,
        supplyDef.quantity,
        supplyDef.costSocks
      );
      if (!res.ok) {
        setNotice({
          kind: 'error',
          text:
            res.error ??
            (isVi ? 'Không thể mua vật phẩm.' : `Could not purchase ${supplyDef.name}.`),
        });
        return;
      }
      setNotice({
        kind: 'success',
        text: isVi
          ? `Đã mua +${supplyDef.quantity} ${supplyType === 'water' ? t.waterDrops : t.fertilizerBags}!`
          : `Bought +${supplyDef.quantity} ${supplyType === 'water' ? t.waterDrops : t.fertilizerBags}!`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePlantTree = async (species: TreeSpeciesDef) => {
    if (busyKey) return;
    const localizedName = localizeTreeSpecies(species.id, species.name, lang);
    if (socksBalance < species.costSocks) {
      setNotice({
        kind: 'error',
        text: isVi
          ? `Cần ${species.costSocks.toLocaleString()} ${t.socks} để trồng ${localizedName}.`
          : `Need ${species.costSocks.toLocaleString()} ${t.socks} to plant ${localizedName}.`,
      });
      return;
    }

    setBusyKey(`plant:${species.id}`);
    try {
      const res = await plantForestTree(
        activePlotDef.plotId,
        species.id,
        species.costSocks
      );
      if (!res.ok) {
        setNotice({
          kind: 'error',
          text:
            res.error ??
            (isVi
              ? `Không thể trồng ${localizedName}.`
              : `Could not plant ${localizedName}.`),
        });
        return;
      }
      setNotice({
        kind: 'success',
        text: isVi
          ? `Đã trồng ${localizedName} tại ${activePlotLabel}!`
          : `Planted ${localizedName} at ${activePlotLabel}!`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCareTree = async (action: ForestCareAction) => {
    if (busyKey || !activeTree) return;
    const speciesName = activeSpecies
      ? localizeTreeSpecies(activeSpecies.id, activeSpecies.name, lang)
      : isVi
        ? 'cây'
        : 'tree';

    if (action === 'water' && waterDrops <= 0) {
      setNotice({
        kind: 'error',
        text: isVi
          ? 'Hết Giọt nước — hãy mua thêm +3 Nước ở Cửa hàng phía trên!'
          : 'No Water Drops left — buy +3 Drops in the Supply Shop above!',
      });
      return;
    }
    if (action === 'fertilize' && fertilizerBags <= 0) {
      setNotice({
        kind: 'error',
        text: isVi
          ? 'Hết Bao phân bón — hãy mua thêm +1 Phân bón ở Cửa hàng phía trên!'
          : 'No Fertilizer Bags left — buy +1 Bag in the Supply Shop above!',
      });
      return;
    }

    setBusyKey(`care:${action}`);
    try {
      const res = await careForForestTree(activeTree.plotId, action);
      if (!res.ok) {
        setNotice({
          kind: 'error',
          text:
            res.error ??
            (isVi ? 'Không thể chăm sóc cây này.' : 'Could not care for this tree.'),
        });
        return;
      }
      onCareBurst?.(activeTree.plotId, action);
      setNotice({
        kind: 'success',
        text:
          action === 'water'
            ? isVi
              ? `Đã tưới ${speciesName} (+25% ${t.hydration}, +20 XP)!`
              : `Watered ${speciesName} (+25% Hydration, +20 XP)!`
            : isVi
              ? `Đã bón phân cho ${speciesName} (+45 XP)!`
              : `Fertilized ${speciesName} (+45 XP boost)!`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const waterSupply = FOREST_SUPPLIES_CATALOG.water;
  const fertSupply = FOREST_SUPPLIES_CATALOG.fertilizer;

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          role="dialog"
          aria-label={t.forestTitle}
          initial={{ opacity: 0, x: 36 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 36 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed top-12 right-4 bottom-4 z-40 flex w-[412px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-oak bg-cream/96 shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-oak/75 bg-cream-soft/90 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sage/25 text-sage-dark">
                <Trees className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-espresso">
                  {t.forestTitle}
                </h2>
                <p className="text-[11px] text-mocha">
                  {isVi
                    ? 'Nhấn ô đất trong rừng 3D hoặc bên dưới để trồng & chăm cây'
                    : 'Click any plot in 3D or below to plant & nurture trees'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label={t.close}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {/* Resource & Supplies Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-oak/60 bg-cream px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-oak bg-cream-soft px-2.5 py-1 text-xs font-bold text-espresso">
                <span className="text-mocha">{t.socks}:</span>
                <span className="font-display tabular-nums">
                  {socksBalance.toLocaleString()}
                </span>
              </span>
              <span
                title={t.waterDrops}
                className="inline-flex items-center gap-1 rounded-full border border-sky-300/70 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900"
              >
                <Droplets className="h-3.5 w-3.5 text-sky-600" />
                <span className="font-display tabular-nums">{waterDrops}</span>
              </span>
              <span
                title={t.fertilizerBags}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900"
              >
                <Package className="h-3.5 w-3.5 text-amber-600" />
                <span className="font-display tabular-nums">
                  {fertilizerBags}
                </span>
              </span>
            </div>
            <span className="rounded-full bg-sage/20 px-2 py-0.5 text-[10px] font-bold text-sage-dark">
              {forestTrees.length}/{FOREST_PLOTS.length}{' '}
              {isVi ? 'đã trồng' : 'planted'}
            </span>
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Transient Feedback Banner */}
            <AnimatePresence>
              {notice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className={`rounded-2xl border px-3.5 py-2 text-xs font-semibold ${
                    notice.kind === 'success'
                      ? 'border-sage/50 bg-sage/15 text-sage-dark'
                      : 'border-terracotta/40 bg-terracotta/10 text-terracotta-dark'
                  }`}
                >
                  {notice.text}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Garden Supply Shop */}
            <section className="space-y-2 rounded-2xl border border-oak/80 bg-cream-soft p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-mocha">
                  {isVi ? 'Cửa hàng Chăm cây' : 'Garden Supply Shop'}
                </h3>
                <span className="text-[10px] font-semibold text-sage-dark">
                  {isVi
                    ? '+10 XP toàn khu rừng mỗi phiên ≥10p'
                    : '+10 XP to all trees per 10m+ focus'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyKey !== null || socksBalance < waterSupply.costSocks}
                  onClick={() => void handleBuySupply('water')}
                  className="flex flex-col items-start rounded-xl border border-oak bg-cream p-2.5 text-left transition-all hover:border-sky-400 hover:bg-sky-50/40 disabled:opacity-45"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-espresso">
                      <Droplets className="h-3.5 w-3.5 text-sky-600" />
                      {t.buyWater}
                    </span>
                    <span className="rounded-md bg-honey/45 px-1.5 py-0.5 text-[10px] font-bold text-espresso">
                      {waterSupply.costSocks}
                    </span>
                  </div>
                  <span className="mt-1 text-[10px] leading-snug text-mocha">
                    {isVi
                      ? '+25% Độ ẩm & +20 XP mỗi lần'
                      : '+25% Hydration & +20 XP'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busyKey !== null || socksBalance < fertSupply.costSocks}
                  onClick={() => void handleBuySupply('fertilizer')}
                  className="flex flex-col items-start rounded-xl border border-oak bg-cream p-2.5 text-left transition-all hover:border-amber-400 hover:bg-amber-50/40 disabled:opacity-45"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-espresso">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      {t.buyFertilizer}
                    </span>
                    <span className="rounded-md bg-honey/45 px-1.5 py-0.5 text-[10px] font-bold text-espresso">
                      {fertSupply.costSocks}
                    </span>
                  </div>
                  <span className="mt-1 text-[10px] leading-snug text-mocha">
                    {isVi ? 'Tăng mạnh +45 XP lớn nhanh' : '+45 Growth XP rich boost'}
                  </span>
                </button>
              </div>
            </section>

            {/* 8 Interactive Plots Selector */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                  {isVi ? '8 Ô đất Khu rừng' : 'Forest Plots (8 Clearing Spots)'}
                </span>
                <span className="text-[11px] font-semibold text-espresso">
                  {activePlotLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {FOREST_PLOTS.map((plot, idx) => {
                  const tree = treeByPlot.get(plot.plotId);
                  const species = tree
                    ? getTreeSpeciesById(tree.speciesId)
                    : null;
                  const selected = plot.plotId === activePlotDef.plotId;
                  const isThirsty = Boolean(tree && tree.hydration < 35);
                  const plotLabel = isVi
                    ? (PLOT_LABELS_VI[plot.plotId] ?? plot.label)
                    : plot.label;

                  return (
                    <button
                      key={plot.plotId}
                      type="button"
                      onClick={() => handleSelectPlot(plot.plotId)}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-all ${
                        selected
                          ? 'border-terracotta bg-terracotta/10 text-espresso ring-1 ring-terracotta/35'
                          : 'border-oak/75 bg-cream-soft/75 text-mocha hover:bg-cream hover:text-espresso'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {species ? (
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-espresso/40"
                            style={{ backgroundColor: species.previewSwatch }}
                          />
                        ) : (
                          <span className="h-3 w-3 shrink-0 rounded-full border border-dashed border-oak-dark bg-cream" />
                        )}
                        <span className="truncate text-[11px] font-bold text-espresso">
                          {idx + 1}. {plotLabel}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                          isThirsty
                            ? 'bg-terracotta/20 text-terracotta-dark'
                            : tree
                              ? 'bg-sage/25 text-sage-dark'
                              : 'bg-oak/45 text-mocha'
                        }`}
                      >
                        {tree ? `Lv.${tree.stage}` : isVi ? 'Trống' : 'Empty'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Plot Inspector: Planted Tree Care OR Empty Plot Species Picker */}
            {activeTree && activeSpecies ? (
              <section className="space-y-3.5 rounded-2xl border border-sage/60 bg-cream-soft p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-espresso/30 shadow-2xs"
                      style={{ backgroundColor: activeSpecies.previewSwatch }}
                    >
                      <Leaf className="h-5 w-5 text-cream drop-shadow-xs" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {localizeTreeSpecies(
                            activeSpecies.id,
                            activeSpecies.name,
                            lang
                          )}
                        </h3>
                        <span className="rounded-full bg-sage/25 px-2 py-0.5 text-[10px] font-bold text-sage-dark">
                          {isVi ? 'Cấp' : 'Stage'} {activeTree.stage}/4 •{' '}
                          {localizeStageLabel(activeTree.stage, lang)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-mocha">
                        {isVi
                          ? SPECIES_DESC_VI[activeSpecies.id]
                          : activeSpecies.description}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Growth XP Progress Bar */}
                <div className="space-y-1 rounded-xl border border-oak/75 bg-cream p-3">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1 text-espresso">
                      <Sprout className="h-3.5 w-3.5 text-sage-dark" />
                      {t.growthXp}
                    </span>
                    <span className="tabular-nums text-sage-dark">
                      {getTreeNextStageXp(activeTree.stage) !== null
                        ? `${activeTree.growthXp} / ${getTreeNextStageXp(activeTree.stage)} XP`
                        : `${activeTree.growthXp} XP (${isVi ? 'Tối đa!' : 'Max Stage!'})`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-oak/50">
                    <div
                      className="h-full rounded-full bg-sage-dark transition-all duration-300"
                      style={{ width: `${computeStageProgressPct(activeTree)}%` }}
                    />
                  </div>
                </div>

                {/* Hydration Bar */}
                <div className="space-y-1 rounded-xl border border-oak/75 bg-cream p-3">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1 text-espresso">
                      <Droplets className="h-3.5 w-3.5 text-sky-600" />
                      {t.hydration}
                    </span>
                    <span
                      className={`tabular-nums ${
                        activeTree.hydration < 35
                          ? 'text-terracotta-dark'
                          : 'text-sky-700'
                      }`}
                    >
                      {Math.round(activeTree.hydration)}%
                      {activeTree.hydration < 35 ? ` • ${t.thirsty}` : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-oak/50">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        activeTree.hydration < 35
                          ? 'bg-terracotta'
                          : 'bg-sky-500'
                      }`}
                      style={{
                        width: `${Math.max(4, Math.min(100, Math.round(activeTree.hydration)))}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Water & Fertilize Care Buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyKey !== null || waterDrops <= 0}
                    onClick={() => void handleCareTree('water')}
                    className="flex flex-col items-center justify-center rounded-xl bg-sky-600 px-3 py-2.5 text-white shadow-xs transition-colors hover:bg-sky-700 disabled:opacity-45"
                  >
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold">
                      <Droplets className="h-3.5 w-3.5" />
                      {busyKey === 'care:water'
                        ? isVi
                          ? 'Đang tưới…'
                          : 'Watering…'
                        : `${t.waterTree} (-1)`}
                    </span>
                    <span className="mt-0.5 text-[10px] text-sky-100">
                      +25% {t.hydration} • +20 XP
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyKey !== null || fertilizerBags <= 0}
                    onClick={() => void handleCareTree('fertilize')}
                    className="flex flex-col items-center justify-center rounded-xl bg-terracotta px-3 py-2.5 text-white shadow-xs transition-colors hover:bg-terracotta-dark disabled:opacity-45"
                  >
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold">
                      <Sparkles className="h-3.5 w-3.5" />
                      {busyKey === 'care:fertilize'
                        ? isVi
                          ? 'Đang bón…'
                          : 'Boosting…'
                        : `${t.fertilizeTree} (-1)`}
                    </span>
                    <span className="mt-0.5 text-[10px] text-cream/90">
                      +45 {t.growthXp}
                    </span>
                  </button>
                </div>
              </section>
            ) : (
              <section className="space-y-2.5">
                <div className="rounded-2xl border border-dashed border-oak-dark bg-cream-soft/75 px-3.5 py-2.5">
                  <p className="font-display text-xs font-bold text-espresso">
                    {t.emptyPlot} — {activePlotLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-mocha">
                    {isVi
                      ? 'Chọn 1 trong 6 loài cây bên dưới — cây sẽ lớn qua 5 giai đoạn 3D khi bạn tưới nước, bón phân và hoàn thành phiên tập trung.'
                      : 'Pick any of the 6 species below — every tree grows through 5 cozy 3D stages as you water, fertilize, and complete focus sessions.'}
                  </p>
                </div>

                <div className="space-y-2">
                  {TREE_SPECIES.map((species) => {
                    const canAfford = socksBalance >= species.costSocks;
                    const speciesTitle = localizeTreeSpecies(
                      species.id,
                      species.name,
                      lang
                    );
                    return (
                      <div
                        key={species.id}
                        className="rounded-2xl border border-oak/80 bg-cream-soft/75 p-3 transition-colors hover:border-oak-dark"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5">
                            <span
                              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-espresso/30 shadow-2xs"
                              style={{ backgroundColor: species.previewSwatch }}
                            >
                              <Sprout className="h-4 w-4 text-cream drop-shadow-xs" />
                            </span>
                            <div>
                              <h4 className="font-display text-xs font-bold text-espresso">
                                {speciesTitle}
                              </h4>
                              <p className="mt-0.5 text-[11px] leading-snug text-mocha">
                                {isVi
                                  ? SPECIES_DESC_VI[species.id]
                                  : species.description}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between border-t border-oak/50 pt-2">
                          <span className="text-[11px] font-bold text-mocha">
                            {species.costSocks.toLocaleString()} {t.socks}
                          </span>
                          <button
                            type="button"
                            disabled={busyKey !== null || !canAfford}
                            onClick={() => void handlePlantTree(species)}
                            className="rounded-xl bg-sage-dark px-3 py-1.5 text-xs font-bold text-cream transition-colors hover:bg-sage disabled:opacity-45"
                          >
                            {busyKey === `plant:${species.id}`
                              ? isVi
                                ? 'Đang trồng…'
                                : 'Planting…'
                              : canAfford
                                ? t.plantTree
                                : isVi
                                  ? `Thiếu ${t.socks}`
                                  : `Need ${t.socks}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
