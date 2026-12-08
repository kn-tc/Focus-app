import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Check,
  Home,
  Lock,
  ShoppingBag,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type { FurnitureDef, RoomDef } from '../../core/types';
import { useFocusStore } from '../../core/store';
import {
  getFurnitureForRoom,
  getRoomById,
  getRoomStandardSetProgress,
  ROOMS,
} from '../../data/catalog';

export interface ShopDecorateSheetProps {
  /** Override open state; defaults to Zustand activeSheet === 'shop'. */
  isOpen?: boolean;
  /** Override close callback; defaults to setActiveSheet('none'). */
  onClose?: () => void;
  /** Currently selected furniture slot from RoomCanvas decorate mode. */
  selectedSlotId?: string | null;
  /** Syncs selected slot back to RoomCanvas. */
  onSelectSlot?: (slotId: string | null) => void;
}

export const ShopDecorateSheet: React.FC<ShopDecorateSheetProps> = ({
  isOpen,
  onClose,
  selectedSlotId = null,
  onSelectSlot,
}) => {
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const profile = useFocusStore((s) => s.profile);
  const unlockedRooms = useFocusStore((s) => s.unlockedRooms);
  const inventory = useFocusStore((s) => s.inventory);
  const placements = useFocusStore((s) => s.placements);

  const unlockRoom = useFocusStore((s) => s.unlockRoom);
  const switchRoom = useFocusStore((s) => s.switchRoom);
  const buyItem = useFocusStore((s) => s.buyItem);
  const equipFurniture = useFocusStore((s) => s.equipFurniture);

  const visible = isOpen ?? activeSheet === 'shop';
  const handleClose = onClose ?? (() => setActiveSheet('none'));

  // Viewed room tab (can preview locked rooms before unlocking)
  const [viewedRoomId, setViewedRoomId] = useState<string>(
    profile?.currentRoomId ?? 'office'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Sync viewed room with active room whenever sheet opens or profile room changes
  useEffect(() => {
    if (visible && profile?.currentRoomId) {
      setViewedRoomId(profile.currentRoomId);
    }
  }, [visible, profile?.currentRoomId]);

  // Smooth-scroll to slot card when user clicks a slot directly on RoomCanvas
  useEffect(() => {
    if (!visible || !selectedSlotId) return;
    const node = slotRefs.current[selectedSlotId];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [visible, selectedSlotId]);

  // Escape to close
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, handleClose]);

  // Auto-clear transient notice
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(id);
  }, [notice]);

  const unlockedRoomMap = useMemo(
    () => new Map(unlockedRooms.map((r) => [r.roomId, r])),
    [unlockedRooms]
  );

  const ownedItemIds = useMemo(
    () => new Set(inventory.map((i) => i.itemId)),
    [inventory]
  );

  const activeRoom: RoomDef = useMemo(
    () => getRoomById(viewedRoomId) ?? ROOMS[0],
    [viewedRoomId]
  );

  const unlockedRecord = unlockedRoomMap.get(activeRoom.id);
  const isRoomUnlocked = Boolean(unlockedRecord);
  const isCurrentRoom = profile?.currentRoomId === activeRoom.id;

  const roomFurniture = useMemo(
    () => getFurnitureForRoom(activeRoom.id),
    [activeRoom.id]
  );

  const placedBySlot = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of placements) {
      if (p.roomId === activeRoom.id) {
        map.set(p.slotId, p.itemId);
      }
    }
    return map;
  }, [placements, activeRoom.id]);

  const setProgress = useMemo(
    () => getRoomStandardSetProgress(activeRoom.id, placements),
    [activeRoom.id, placements]
  );

  const socksBalance = profile?.socksBalance ?? 0;
  const scarvesBalance = profile?.scarvesBalance ?? 0;

  const handleSelectRoomTab = async (room: RoomDef) => {
    setViewedRoomId(room.id);
    onSelectSlot?.(null);
    if (unlockedRoomMap.has(room.id) && profile?.currentRoomId !== room.id) {
      setBusyId(`switch:${room.id}`);
      try {
        await switchRoom(room.id);
      } finally {
        setBusyId(null);
      }
    }
  };

  const handleUnlockRoom = async (room: RoomDef) => {
    if (busyId) return;
    if (socksBalance < room.unlockCostSocks) {
      setNotice({
        kind: 'error',
        text: `Need ${room.unlockCostSocks - socksBalance} more Socks to unlock ${room.name}.`,
      });
      return;
    }

    setBusyId(`unlock:${room.id}`);
    try {
      const ok = await unlockRoom(room.id, room.unlockCostSocks);
      if (ok) {
        await switchRoom(room.id);
        setNotice({
          kind: 'success',
          text: `Unlocked ${room.name}! Welcome to your new cozy space.`,
        });
      } else {
        setNotice({ kind: 'error', text: 'Could not unlock room.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyFurniture = async (item: FurnitureDef) => {
    if (busyId) return;
    const balance = item.currency === 'socks' ? socksBalance : scarvesBalance;
    if (balance < item.cost) {
      const label = item.currency === 'socks' ? 'Socks' : 'Scarves';
      setNotice({
        kind: 'error',
        text: `Not enough ${label} for ${item.name}.`,
      });
      return;
    }

    setBusyId(`buy:${item.id}`);
    try {
      const bought = await buyItem(
        item.id,
        'furniture',
        item.cost,
        item.currency
      );
      if (!bought) {
        setNotice({ kind: 'error', text: `Purchase failed for ${item.name}.` });
        return;
      }

      // Immediately place newly purchased furniture if the room is unlocked
      if (isRoomUnlocked) {
        await equipFurniture(activeRoom.id, item.slotId, item.id);
        onSelectSlot?.(item.slotId);
      }
      setNotice({
        kind: 'success',
        text: isRoomUnlocked
          ? `Purchased & placed ${item.name}!`
          : `Purchased ${item.name}!`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEquip = async (item: FurnitureDef, isEquipped: boolean) => {
    if (busyId || !isRoomUnlocked) return;
    setBusyId(`equip:${item.id}`);
    try {
      const ok = await equipFurniture(
        activeRoom.id,
        item.slotId,
        isEquipped ? null : item.id
      );
      if (ok) {
        onSelectSlot?.(isEquipped ? null : item.slotId);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          role="dialog"
          aria-label="Shop and Decorate Room"
          initial={{ opacity: 0, x: 36 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 36 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed top-12 right-4 bottom-4 z-40 flex w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-oak bg-cream/98 shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-oak/70 bg-cream-soft/90 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-espresso">
                  Shop &amp; Decorate
                </h2>
                <p className="text-[11px] text-mocha">
                  Click any slot in the room or below to style
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
              aria-label="Close shop and decorate"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Currency Balances Bar */}
          <div className="flex items-center justify-between gap-2 border-b border-oak/60 bg-cream px-5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-oak bg-cream-soft px-3 py-1 text-xs font-bold text-espresso">
                <span className="text-mocha">Socks:</span>
                <span className="font-display tabular-nums">
                  {socksBalance.toLocaleString()}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-oak bg-cream-soft px-3 py-1 text-xs font-bold text-terracotta-dark">
                <span className="text-mocha">Scarves:</span>
                <span className="font-display tabular-nums">
                  {scarvesBalance.toLocaleString()}
                </span>
              </span>
            </div>
            {isCurrentRoom && (
              <span className="rounded-full bg-sage/20 px-2.5 py-0.5 text-[10px] font-bold text-sage-dark">
                Active Room
              </span>
            )}
          </div>

          {/* Room Switcher Tabs */}
          <div className="border-b border-oak/60 bg-cream-soft/60 px-4 py-3">
            <div className="grid grid-cols-2 gap-1.5">
              {ROOMS.map((room) => {
                const unlocked = unlockedRoomMap.has(room.id);
                const selected = viewedRoomId === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => void handleSelectRoomTab(room)}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                      selected
                        ? 'border-terracotta bg-cream text-espresso shadow-xs'
                        : 'border-oak/70 bg-cream/60 text-mocha hover:bg-cream hover:text-espresso'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {unlocked ? (
                        <Home className="h-3.5 w-3.5 shrink-0 text-sage-dark" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-mocha/70" />
                      )}
                      <span className="truncate">
                        {room.name.replace('Cozy Study ', '').replace('Hearthside ', '').replace('Sunlit Conservatory ', '')}
                      </span>
                    </span>
                    {!unlocked && (
                      <span className="shrink-0 rounded-md bg-honey/45 px-1.5 py-0.5 text-[10px] font-bold text-espresso">
                        {room.unlockCostSocks}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Scrollable Content */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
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

            {/* Room Overview & Standard Set Progress / Unlock Banner */}
            <div className="rounded-2xl border border-oak/80 bg-cream-soft p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-espresso">
                    {activeRoom.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-mocha">
                    {activeRoom.description}
                  </p>
                </div>
                <span
                  className="mt-0.5 h-6 w-6 shrink-0 rounded-full border border-oak shadow-xs"
                  style={{ backgroundColor: activeRoom.themeColors.accent }}
                  title="Room palette accent"
                />
              </div>

              {!isRoomUnlocked ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-honey bg-honey/25 p-3">
                  <div className="text-xs">
                    <p className="font-bold text-espresso">Room Locked</p>
                    <p className="text-[11px] text-mocha">
                      Unlock to switch &amp; place items here
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={
                      busyId !== null ||
                      socksBalance < activeRoom.unlockCostSocks
                    }
                    onClick={() => void handleUnlockRoom(activeRoom)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-terracotta px-3.5 py-2 text-xs font-bold text-cream shadow-xs transition-colors hover:bg-terracotta-dark disabled:opacity-45"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    {activeRoom.unlockCostSocks.toLocaleString()} Socks
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1 text-mocha">
                      <Award className="h-3.5 w-3.5 text-terracotta" />
                      Standard Set ({setProgress.completed}/{setProgress.total}{' '}
                      placed)
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        unlockedRecord?.completionRewardClaimed ||
                        setProgress.isComplete
                          ? 'bg-sage/25 text-sage-dark'
                          : 'bg-honey/45 text-espresso'
                      }`}
                    >
                      {unlockedRecord?.completionRewardClaimed
                        ? '+5 Scarves Claimed'
                        : `+${activeRoom.completionBonusScarves} Scarves Bonus`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-oak/60">
                    <div
                      className="h-full rounded-full bg-sage transition-all duration-300"
                      style={{
                        width: `${Math.round((setProgress.completed / Math.max(1, setProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 8 Room Slots & Furniture Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                  Room Furniture ({roomFurniture.length} Slots)
                </span>
                {selectedSlotId && (
                  <button
                    type="button"
                    onClick={() => onSelectSlot?.(null)}
                    className="text-[11px] font-bold text-terracotta hover:underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              {activeRoom.slots.map((slot) => {
                const item = roomFurniture.find(
                  (f) => f.slotId === slot.slotId
                );
                if (!item) return null;

                const isOwned = ownedItemIds.has(item.id);
                const isEquipped = placedBySlot.get(slot.slotId) === item.id;
                const isSelected = selectedSlotId === slot.slotId;
                const canAfford =
                  item.currency === 'socks'
                    ? socksBalance >= item.cost
                    : scarvesBalance >= item.cost;

                return (
                  <div
                    key={slot.slotId}
                    ref={(el) => {
                      slotRefs.current[slot.slotId] = el;
                    }}
                    onClick={() => {
                      if (isRoomUnlocked) {
                        onSelectSlot?.(isSelected ? null : slot.slotId);
                      }
                    }}
                    className={`rounded-2xl border p-3.5 transition-all ${
                      isSelected
                        ? 'border-terracotta bg-terracotta/8 ring-1 ring-terracotta/40'
                        : isEquipped
                          ? 'border-sage/60 bg-cream-soft/90'
                          : 'border-oak/80 bg-cream-soft/55 hover:border-oak-dark'
                    } ${isRoomUnlocked ? 'cursor-pointer' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span
                          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-oak/80 shadow-2xs"
                          style={{ backgroundColor: item.accentColor }}
                        >
                          {isEquipped ? (
                            <Check className="h-4 w-4 text-cream drop-shadow-xs" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-cream/90" />
                          )}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-espresso">
                              {item.name}
                            </span>
                            <span className="rounded-md bg-oak/45 px-1.5 py-0.5 text-[10px] font-bold text-mocha">
                              {slot.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-mocha">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div
                      className="mt-3 flex items-center justify-between gap-2 border-t border-oak/50 pt-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span
                        className={`text-[11px] font-bold ${
                          item.currency === 'scarves'
                            ? 'text-terracotta-dark'
                            : 'text-mocha'
                        }`}
                      >
                        {isOwned
                          ? isEquipped
                            ? 'Placed in room'
                            : 'Owned (in storage)'
                          : `${item.cost} ${item.currency === 'socks' ? 'Socks' : item.cost === 1 ? 'Scarf' : 'Scarves'}`}
                      </span>

                      {!isOwned ? (
                        <button
                          type="button"
                          disabled={busyId !== null || !canAfford}
                          onClick={() => void handleBuyFurniture(item)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-45 ${
                            item.currency === 'scarves'
                              ? 'bg-terracotta text-cream hover:bg-terracotta-dark'
                              : 'bg-espresso text-cream hover:bg-mocha'
                          }`}
                        >
                          {busyId === `buy:${item.id}`
                            ? 'Buying...'
                            : canAfford
                              ? 'Buy'
                              : 'Need more'}
                        </button>
                      ) : !isRoomUnlocked ? (
                        <span className="text-[11px] font-semibold text-mocha">
                          Unlock room to place
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleToggleEquip(item, isEquipped)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                            isEquipped
                              ? 'border border-oak bg-cream text-mocha hover:bg-oak/40 hover:text-espresso'
                              : 'bg-sage text-cream hover:bg-sage-dark'
                          }`}
                        >
                          {busyId === `equip:${item.id}`
                            ? 'Updating...'
                            : isEquipped
                              ? 'Remove'
                              : 'Place'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
