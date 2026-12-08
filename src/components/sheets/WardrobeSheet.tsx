import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Palette,
  Shirt,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  AccessoryDef,
  AccessorySlot,
  BeanState,
  BeanStylePatch,
  SkinDef,
} from '../../core/types';
import { useFocusStore } from '../../core/store';
import { useT } from '../../core/i18n';
import {
  ACCESSORIES,
  getAccessoryById,
  getSkinById,
  SKINS,
} from '../../data/catalog';
import { BeanActor } from '../diorama/BeanActor';

export interface WardrobeSheetProps {
  /** Override open state; defaults to Zustand activeSheet === 'wardrobe'. */
  isOpen?: boolean;
  /** Override close callback; defaults to setActiveSheet('none'). */
  onClose?: () => void;
}

type WardrobeTab = 'skins' | 'accessories';
type SkinFilter = 'all' | 'base' | 'special' | 'owned';
type AccessoryFilter = 'all' | AccessorySlot;

function isSpecialEditionSkin(skin: SkinDef): boolean {
  return /^Skin\s+\d+/i.test(skin.name) || /^skin_\d+/i.test(skin.id);
}

const PREVIEW_STATES: { state: BeanState; en: string; vi: string }[] = [
  { state: 'IDLE', en: 'Idle', vi: 'Thư giãn' },
  { state: 'KNITTING', en: 'Knitting', vi: 'Đan len' },
  { state: 'HAPPY', en: 'Happy', vi: 'Vui vẻ' },
  { state: 'SLEEP', en: 'Sleep', vi: 'Ngủ ngon' },
];

const SLOT_LABELS: Record<AccessorySlot, { en: string; vi: string }> = {
  head: { en: 'Head', vi: 'Đầu' },
  face: { en: 'Face', vi: 'Mặt' },
  body: { en: 'Body', vi: 'Thân' },
};

export const WardrobeSheet: React.FC<WardrobeSheetProps> = ({
  isOpen,
  onClose,
}) => {
  const { lang, t } = useT();
  const isVi = lang === 'vi';
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const profile = useFocusStore((s) => s.profile);
  const inventory = useFocusStore((s) => s.inventory);

  const buyItem = useFocusStore((s) => s.buyItem);
  const equipBeanStyle = useFocusStore((s) => s.equipBeanStyle);

  const visible = isOpen ?? activeSheet === 'wardrobe';
  const handleClose = onClose ?? (() => setActiveSheet('none'));

  const [tab, setTab] = useState<WardrobeTab>('skins');
  const [skinFilter, setSkinFilter] = useState<SkinFilter>('all');
  const [slotFilter, setSlotFilter] = useState<AccessoryFilter>('all');
  const [previewState, setPreviewState] = useState<BeanState>('IDLE');

  // Hover-to-try-on preview overrides
  const [hoverSkinId, setHoverSkinId] = useState<string | null>(null);
  const [hoverAcc, setHoverAcc] = useState<AccessoryDef | null>(null);

  // Bean name edit
  const [beanNameInput, setBeanNameInput] = useState(
    profile?.beanName ?? 'Bean'
  );
  const [savingName, setSavingName] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (visible && profile?.beanName) {
      setBeanNameInput(profile.beanName);
    }
  }, [visible, profile?.beanName]);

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
    const id = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const ownedIds = useMemo(() => {
    const set = new Set(inventory.map((i) => i.itemId));
    set.add('skin_pinto'); // Default skin is always owned
    return set;
  }, [inventory]);

  const socksBalance = profile?.socksBalance ?? 0;
  const scarvesBalance = profile?.scarvesBalance ?? 0;

  const equippedSkinId = profile?.equippedSkinId ?? 'skin_pinto';
  const equippedHeadId = profile?.equippedHeadId ?? null;
  const equippedFaceId = profile?.equippedFaceId ?? null;
  const equippedBodyId = profile?.equippedBodyId ?? null;

  // Live BeanActor style (with try-on hover override)
  const previewSkinId = hoverSkinId ?? equippedSkinId;
  const previewHeadId =
    hoverAcc?.slot === 'head' ? hoverAcc.id : equippedHeadId;
  const previewFaceId =
    hoverAcc?.slot === 'face' ? hoverAcc.id : equippedFaceId;
  const previewBodyId =
    hoverAcc?.slot === 'body' ? hoverAcc.id : equippedBodyId;

  const filteredSkins = useMemo(() => {
    if (skinFilter === 'base') {
      return SKINS.filter((s) => !isSpecialEditionSkin(s));
    }
    if (skinFilter === 'special') {
      return SKINS.filter((s) => isSpecialEditionSkin(s));
    }
    if (skinFilter === 'owned') {
      return SKINS.filter((s) => ownedIds.has(s.id));
    }
    return SKINS;
  }, [skinFilter, ownedIds]);

  const filteredAccessories = useMemo(() => {
    if (slotFilter === 'all') return ACCESSORIES;
    return ACCESSORIES.filter((a) => a.slot === slotFilter);
  }, [slotFilter]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = beanNameInput.trim();
    if (!trimmed || trimmed === profile?.beanName || savingName) return;
    setSavingName(true);
    try {
      const ok = await equipBeanStyle({ beanName: trimmed });
      if (ok) {
        setNotice({
          kind: 'success',
          text: isVi
            ? `Đã đổi tên bạn đồng hành thành ${trimmed}!`
            : `Renamed companion to ${trimmed}!`,
        });
      }
    } finally {
      setSavingName(false);
    }
  };

  const handleBuyAndEquipSkin = async (skin: SkinDef) => {
    if (busyId) return;
    const balance = skin.currency === 'socks' ? socksBalance : scarvesBalance;
    if (balance < skin.cost) {
      setNotice({
        kind: 'error',
        text: isVi
          ? `Chưa đủ ${skin.currency === 'socks' ? t.socks : t.scarves} cho ${skin.name}.`
          : `Not enough ${skin.currency === 'socks' ? t.socks : t.scarves} for ${skin.name}.`,
      });
      return;
    }

    setBusyId(`skin:${skin.id}`);
    try {
      const bought = await buyItem(skin.id, 'skin', skin.cost, skin.currency);
      if (!bought) {
        setNotice({
          kind: 'error',
          text: isVi
            ? `Không thể mở khóa ${skin.name}.`
            : `Could not unlock ${skin.name}.`,
        });
        return;
      }
      await equipBeanStyle({ equippedSkinId: skin.id });
      setNotice({
        kind: 'success',
        text: isVi
          ? `Đã mở khóa và mặc ${skin.name}!`
          : `Unlocked & wearing ${skin.name}!`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipSkin = async (skinId: string) => {
    if (busyId || equippedSkinId === skinId) return;
    setBusyId(`equip:${skinId}`);
    try {
      await equipBeanStyle({ equippedSkinId: skinId });
    } finally {
      setBusyId(null);
    }
  };

  const buildAccessoryPatch = (
    slot: AccessorySlot,
    accessoryId: string | null
  ): BeanStylePatch => {
    if (slot === 'head') return { equippedHeadId: accessoryId };
    if (slot === 'face') return { equippedFaceId: accessoryId };
    return { equippedBodyId: accessoryId };
  };

  const getEquippedForSlot = (slot: AccessorySlot): string | null => {
    if (slot === 'head') return equippedHeadId;
    if (slot === 'face') return equippedFaceId;
    return equippedBodyId;
  };

  const handleBuyAndEquipAccessory = async (acc: AccessoryDef) => {
    if (busyId) return;
    const balance = acc.currency === 'socks' ? socksBalance : scarvesBalance;
    if (balance < acc.cost) {
      setNotice({
        kind: 'error',
        text: isVi
          ? `Chưa đủ ${acc.currency === 'socks' ? t.socks : t.scarves} cho ${acc.name}.`
          : `Not enough ${acc.currency === 'socks' ? t.socks : t.scarves} for ${acc.name}.`,
      });
      return;
    }

    setBusyId(`acc:${acc.id}`);
    try {
      const bought = await buyItem(
        acc.id,
        'accessory',
        acc.cost,
        acc.currency
      );
      if (!bought) {
        setNotice({
          kind: 'error',
          text: isVi
            ? `Không thể mở khóa ${acc.name}.`
            : `Could not unlock ${acc.name}.`,
        });
        return;
      }
      await equipBeanStyle(buildAccessoryPatch(acc.slot, acc.id));
      setNotice({
        kind: 'success',
        text: isVi
          ? `Đã mở khóa và đeo ${acc.name}!`
          : `Unlocked & put on ${acc.name}!`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAccessory = async (acc: AccessoryDef) => {
    if (busyId) return;
    const currentlyEquipped = getEquippedForSlot(acc.slot) === acc.id;
    setBusyId(`equip:${acc.id}`);
    try {
      await equipBeanStyle(
        buildAccessoryPatch(acc.slot, currentlyEquipped ? null : acc.id)
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUnequipSlot = async (slot: AccessorySlot) => {
    if (busyId || !getEquippedForSlot(slot)) return;
    setBusyId(`unequip:${slot}`);
    try {
      await equipBeanStyle(buildAccessoryPatch(slot, null));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-40 flex items-center justify-center bg-espresso/25 p-4 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t.wardrobe}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-oak bg-cream shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-oak/70 bg-cream-soft/90 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sage/20 text-sage-dark">
                  <Shirt className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-espresso">
                    {isVi ? 'Tủ đồ của Bean' : 'Bean Wardrobe'}
                  </h2>
                  <p className="text-xs text-mocha">
                    {isVi
                      ? 'Di chuột vào trang phục hoặc phụ kiện để mặc thử trước khi mở khóa.'
                      : 'Hover any skin or accessory to try it on before unlocking.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-oak bg-cream px-3 py-1 text-xs font-bold text-espresso">
                  <span className="text-mocha">{t.socks}:</span>
                  <span className="font-display tabular-nums">
                    {socksBalance.toLocaleString()}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-oak bg-cream px-3 py-1 text-xs font-bold text-terracotta-dark">
                  <span className="text-mocha">{t.scarves}:</span>
                  <span className="font-display tabular-nums">
                    {scarvesBalance.toLocaleString()}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
                  aria-label={t.close}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Two-Column Body */}
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[310px_1fr]">
              {/* Left Column: Live Bean Studio */}
              <div className="flex flex-col items-center justify-between border-b border-oak/70 bg-gradient-to-b from-cream-soft to-oak/25 p-5 md:border-r md:border-b-0">
                <div className="w-full space-y-3">
                  {/* Mood Preview Toggle */}
                  <div className="flex justify-center gap-1 rounded-xl border border-oak/70 bg-cream/80 p-1">
                    {PREVIEW_STATES.map((item) => (
                      <button
                        key={item.state}
                        type="button"
                        onClick={() => setPreviewState(item.state)}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                          previewState === item.state
                            ? 'bg-espresso text-cream'
                            : 'text-mocha hover:text-espresso'
                        }`}
                      >
                        {isVi ? item.vi : item.en}
                      </button>
                    ))}
                  </div>

                  {/* Live Preview Stage */}
                  <div className="relative flex flex-col items-center justify-center rounded-3xl border border-oak/70 bg-cream/85 py-4 shadow-inner">
                    {(hoverSkinId || hoverAcc) && (
                      <span className="absolute top-2.5 right-3 rounded-full bg-honey/55 px-2 py-0.5 text-[10px] font-bold text-espresso">
                        {isVi ? 'Đang thử' : 'Previewing'}
                      </span>
                    )}
                    <BeanActor
                      state={previewState}
                      progress={previewState === 'KNITTING' ? 0.62 : 0}
                      equippedSkinId={previewSkinId}
                      equippedHeadId={previewHeadId}
                      equippedFaceId={previewFaceId}
                      equippedBodyId={previewBodyId}
                      size="lg"
                    />
                  </div>
                </div>

                {/* Companion Name & Current Outfit Summary */}
                <div className="mt-4 w-full space-y-3">
                  <form
                    onSubmit={(e) => void handleSaveName(e)}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      maxLength={20}
                      value={beanNameInput}
                      onChange={(e) => setBeanNameInput(e.target.value)}
                      placeholder={isVi ? 'Tên bé Bean...' : 'Bean name...'}
                      className="flex-1 rounded-xl border border-oak bg-cream px-3 py-1.5 text-xs font-bold text-espresso focus:border-terracotta focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={
                        savingName ||
                        !beanNameInput.trim() ||
                        beanNameInput.trim() === profile?.beanName
                      }
                      className="rounded-xl bg-sage px-3 py-1.5 text-xs font-bold text-cream transition-colors hover:bg-sage-dark disabled:opacity-45"
                    >
                      {t.save}
                    </button>
                  </form>

                  {/* Equipped Slots Strip */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="rounded-xl border border-oak/70 bg-cream/80 px-2.5 py-1.5">
                      <span className="block text-[10px] font-bold uppercase text-mocha/75">
                        {t.skinsTab}
                      </span>
                      <span className="truncate font-bold text-espresso">
                        {getSkinById(equippedSkinId)?.name ?? 'Pinto Bean'}
                      </span>
                    </div>

                    {(['head', 'face', 'body'] as AccessorySlot[]).map(
                      (slot) => {
                        const eqId = getEquippedForSlot(slot);
                        const acc = eqId ? getAccessoryById(eqId) : null;
                        return (
                          <div
                            key={slot}
                            className="flex items-center justify-between gap-1 rounded-xl border border-oak/70 bg-cream/80 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <span className="block text-[10px] font-bold uppercase text-mocha/75">
                                {isVi ? SLOT_LABELS[slot].vi : SLOT_LABELS[slot].en}
                              </span>
                              <span className="block truncate font-bold text-espresso">
                                {acc ? acc.name : isVi ? 'Chưa đeo' : 'None'}
                              </span>
                            </div>
                            {acc && (
                              <button
                                type="button"
                                onClick={() => void handleUnequipSlot(slot)}
                                className="rounded-md p-0.5 text-mocha/70 hover:bg-oak/50 hover:text-espresso"
                                title={`${t.unequip} ${acc.name}`}
                                aria-label={`${t.unequip} ${acc.name}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Skins & Accessories Catalog */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                {/* Tab Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-oak/70 bg-cream px-5 py-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('skins')}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                        tab === 'skins'
                          ? 'bg-espresso text-cream shadow-xs'
                          : 'border border-oak bg-cream-soft text-mocha hover:text-espresso'
                      }`}
                    >
                      <Palette className="h-3.5 w-3.5" />
                      {t.skinsTab} ({SKINS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('accessories')}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                        tab === 'accessories'
                          ? 'bg-espresso text-cream shadow-xs'
                          : 'border border-oak bg-cream-soft text-mocha hover:text-espresso'
                      }`}
                    >
                      <Tag className="h-3.5 w-3.5" />
                      {t.accessoriesTab} ({ACCESSORIES.length})
                    </button>
                  </div>

                  {tab === 'skins' && (
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'all', en: 'All', vi: 'Tất cả' },
                          { id: 'special', en: 'Zodiac+', vi: 'Con giáp+' },
                          { id: 'base', en: 'Base', vi: 'Cơ bản' },
                          { id: 'owned', en: 'Owned', vi: 'Đã có' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSkinFilter(f.id)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                            skinFilter === f.id
                              ? 'bg-terracotta text-cream'
                              : 'bg-cream-soft text-mocha hover:bg-oak/50'
                          }`}
                        >
                          {isVi ? f.vi : f.en}
                        </button>
                      ))}
                    </div>
                  )}

                  {tab === 'accessories' && (
                    <div className="flex items-center gap-1">
                      {(['all', 'head', 'face', 'body'] as AccessoryFilter[]).map(
                        (f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setSlotFilter(f)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              slotFilter === f
                                ? 'bg-terracotta text-cream'
                                : 'bg-cream-soft text-mocha hover:bg-oak/50'
                            }`}
                          >
                            {f === 'all'
                              ? isVi
                                ? 'Tất cả'
                                : 'All'
                              : isVi
                                ? SLOT_LABELS[f].vi
                                : SLOT_LABELS[f].en}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Scrollable Catalog Grid */}
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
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

                  {tab === 'skins' ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredSkins.map((skin) => {
                        const isOwned = ownedIds.has(skin.id);
                        const isEquipped = equippedSkinId === skin.id;
                        const canAfford =
                          skin.currency === 'socks'
                            ? socksBalance >= skin.cost
                            : scarvesBalance >= skin.cost;

                        return (
                          <div
                            key={skin.id}
                            onMouseEnter={() => setHoverSkinId(skin.id)}
                            onMouseLeave={() => setHoverSkinId(null)}
                            className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-all ${
                              isEquipped
                                ? 'border-sage bg-sage/10 ring-1 ring-sage/40'
                                : 'border-oak/80 bg-cream-soft/65 hover:border-oak-dark'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              {/* Dual-tone Skin Swatch */}
                              <div
                                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-espresso/75 shadow-2xs"
                                style={{ backgroundColor: skin.primaryColor }}
                              >
                                <span
                                  className="h-4 w-4 rounded-full opacity-75"
                                  style={{
                                    backgroundColor: skin.secondaryColor,
                                  }}
                                />
                                {isEquipped && (
                                  <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-sage text-cream shadow-xs">
                                    <Check className="h-3 w-3" />
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <h3 className="truncate text-xs font-bold text-espresso">
                                    {skin.name}
                                  </h3>
                                  <span className="rounded-md bg-oak/50 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-mocha">
                                    {skin.pattern}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] leading-snug text-mocha">
                                  {skin.description}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-oak/50 pt-2.5">
                              <span
                                className={`text-[11px] font-bold ${
                                  skin.currency === 'scarves'
                                    ? 'text-terracotta-dark'
                                    : 'text-mocha'
                                }`}
                              >
                                {isOwned
                                  ? isEquipped
                                    ? t.equipped
                                    : isVi
                                      ? 'Đã sở hữu'
                                      : 'Owned'
                                  : `${skin.cost.toLocaleString()} ${
                                      skin.currency === 'socks'
                                        ? t.socks
                                        : isVi
                                          ? t.scarves
                                          : skin.cost === 1
                                            ? 'Scarf'
                                            : t.scarves
                                    }`}
                              </span>

                              {!isOwned ? (
                                <button
                                  type="button"
                                  disabled={busyId !== null || !canAfford}
                                  onClick={() => void handleBuyAndEquipSkin(skin)}
                                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-45 ${
                                    skin.currency === 'scarves'
                                      ? 'bg-terracotta text-cream hover:bg-terracotta-dark'
                                      : 'bg-espresso text-cream hover:bg-mocha'
                                  }`}
                                >
                                  {busyId === `skin:${skin.id}`
                                    ? isVi
                                      ? 'Đang mua...'
                                      : 'Buying...'
                                    : canAfford
                                      ? t.unlock
                                      : isVi
                                        ? 'Chưa đủ'
                                        : 'Need more'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId !== null || isEquipped}
                                  onClick={() => void handleEquipSkin(skin.id)}
                                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                                    isEquipped
                                      ? 'bg-sage/25 text-sage-dark'
                                      : 'bg-sage text-cream hover:bg-sage-dark'
                                  }`}
                                >
                                  {isEquipped ? t.equipped : t.equip}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredAccessories.map((acc) => {
                        const isOwned = ownedIds.has(acc.id);
                        const isEquipped =
                          getEquippedForSlot(acc.slot) === acc.id;
                        const canAfford =
                          acc.currency === 'socks'
                            ? socksBalance >= acc.cost
                            : scarvesBalance >= acc.cost;

                        return (
                          <div
                            key={acc.id}
                            onMouseEnter={() => setHoverAcc(acc)}
                            onMouseLeave={() => setHoverAcc(null)}
                            className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-all ${
                              isEquipped
                                ? 'border-sage bg-sage/10 ring-1 ring-sage/40'
                                : 'border-oak/80 bg-cream-soft/65 hover:border-oak-dark'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-oak shadow-2xs"
                                style={{ backgroundColor: acc.primaryColor }}
                              >
                                <Sparkles
                                  className="h-4 w-4"
                                  style={{
                                    color: acc.accentColor ?? '#FAF6F0',
                                  }}
                                />
                                {isEquipped && (
                                  <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-sage text-cream shadow-xs">
                                    <Check className="h-3 w-3" />
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <h3 className="truncate text-xs font-bold text-espresso">
                                    {acc.name}
                                  </h3>
                                  <span className="rounded-md bg-oak/50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-mocha">
                                    {isVi
                                      ? SLOT_LABELS[acc.slot].vi
                                      : SLOT_LABELS[acc.slot].en}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] leading-snug text-mocha">
                                  {acc.description}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-oak/50 pt-2.5">
                              <span
                                className={`text-[11px] font-bold ${
                                  acc.currency === 'scarves'
                                    ? 'text-terracotta-dark'
                                    : 'text-mocha'
                                }`}
                              >
                                {isOwned
                                  ? isEquipped
                                    ? t.equipped
                                    : isVi
                                      ? 'Đã sở hữu'
                                      : 'Owned'
                                  : `${acc.cost.toLocaleString()} ${
                                      acc.currency === 'socks'
                                        ? t.socks
                                        : isVi
                                          ? t.scarves
                                          : acc.cost === 1
                                            ? 'Scarf'
                                            : t.scarves
                                    }`}
                              </span>

                              {!isOwned ? (
                                <button
                                  type="button"
                                  disabled={busyId !== null || !canAfford}
                                  onClick={() =>
                                    void handleBuyAndEquipAccessory(acc)
                                  }
                                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-45 ${
                                    acc.currency === 'scarves'
                                      ? 'bg-terracotta text-cream hover:bg-terracotta-dark'
                                      : 'bg-espresso text-cream hover:bg-mocha'
                                  }`}
                                >
                                  {busyId === `acc:${acc.id}`
                                    ? isVi
                                      ? 'Đang mua...'
                                      : 'Buying...'
                                    : canAfford
                                      ? t.unlock
                                      : isVi
                                        ? 'Chưa đủ'
                                        : 'Need more'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId !== null}
                                  onClick={() => void handleToggleAccessory(acc)}
                                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                                    isEquipped
                                      ? 'border border-oak bg-cream text-mocha hover:bg-oak/40 hover:text-espresso'
                                      : 'bg-sage text-cream hover:bg-sage-dark'
                                  }`}
                                >
                                  {isEquipped ? t.unequip : t.equip}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
