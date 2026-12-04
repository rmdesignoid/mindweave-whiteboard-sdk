import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export function reorderArray<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

interface UsePointerReorderOptions {
  count: number;
  enabled: boolean;
  onReorder: (fromIndex: number, toIndex: number) => void;
  thresholdPx?: number;
}

export function usePointerReorder({
  count,
  enabled,
  onReorder,
  thresholdPx = 4,
}: UsePointerReorderOptions) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dropSlot, setDropSlot] = useState<number | null>(null);

  const rowRefs = useRef<Map<number, HTMLElement>>(new Map());
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const countRef = useRef(count);
  countRef.current = count;
  const lastDragEndedAtRef = useRef<number>(0);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const registerRowRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      if (el) {
        rowRefs.current.set(index, el);
      } else {
        rowRefs.current.delete(index);
      }
    },
    []
  );

  const computeDropSlot = useCallback((clientY: number): number => {
    const total = countRef.current;
    let slot = total;
    for (let i = 0; i < total; i += 1) {
      const el = rowRefs.current.get(i);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (clientY < midY) {
        slot = i;
        break;
      }
    }
    return slot;
  }, []);

  const startDrag = useCallback(
    (
      e: ReactPointerEvent<HTMLElement>,
      fromIndex: number,
      options?: { preventDefaultOnDown?: boolean }
    ) => {
      if (!enabled || e.button !== 0 || countRef.current <= 1) return;
      e.stopPropagation();
      if (options?.preventDefaultOnDown !== false) {
        e.preventDefault();
      }

      cleanupRef.current?.();

      const startX = e.clientX;
      const startY = e.clientY;
      const pointerId = e.pointerId;
      let started = false;
      let currentSlot: number | null = null;


      // Find nearest scrollable ancestor for edge auto-scroll
      let scrollContainer: HTMLElement | null = e.currentTarget.parentElement;
      while (scrollContainer) {
        const style = window.getComputedStyle(scrollContainer);
        if (
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          scrollContainer.scrollHeight > scrollContainer.clientHeight + 2
        ) {
          break;
        }
        scrollContainer = scrollContainer.parentElement;
      }

      const finish = (commit: boolean) => {
        window.removeEventListener('pointermove', handlePointerMove, true);
        window.removeEventListener('pointerup', handlePointerUp, true);
        window.removeEventListener('pointercancel', handlePointerCancel, true);
        window.removeEventListener('keydown', handleKeyDown, true);
        cleanupRef.current = null;

        if (started) {
          lastDragEndedAtRef.current = Date.now();
        }

        const slotToCommit = currentSlot;
        setDraggingIndex(null);
        setDropSlot(null);

        if (commit && started && slotToCommit !== null) {
          const targetIndex = slotToCommit > fromIndex ? slotToCommit - 1 : slotToCommit;
          if (
            targetIndex !== fromIndex &&
            targetIndex >= 0 &&
            targetIndex < countRef.current
          ) {
            onReorderRef.current(fromIndex, targetIndex);
          }
        }
      };

      const handlePointerMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (!started) {
          if (Math.hypot(dx, dy) < thresholdPx) return;
          started = true;
          setDraggingIndex(fromIndex);
        }

        ev.preventDefault();

        if (scrollContainer) {
          const rect = scrollContainer.getBoundingClientRect();
          if (ev.clientY < rect.top + 24) {
            scrollContainer.scrollTop -= 8;
          } else if (ev.clientY > rect.bottom - 24) {
            scrollContainer.scrollTop += 8;
          }
        }

        const nextSlot = computeDropSlot(ev.clientY);
        if (nextSlot !== currentSlot) {
          currentSlot = nextSlot;
          setDropSlot(nextSlot);
        }
      };

      const handlePointerUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        finish(true);
      };

      const handlePointerCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        finish(false);
      };

      const handleKeyDown = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          finish(false);
        }
      };

      cleanupRef.current = () => finish(false);
      window.addEventListener('pointermove', handlePointerMove, true);
      window.addEventListener('pointerup', handlePointerUp, true);
      window.addEventListener('pointercancel', handlePointerCancel, true);
      window.addEventListener('keydown', handleKeyDown, true);
    },
    [computeDropSlot, enabled, thresholdPx]
  );

  const isEffectiveDropBefore = (index: number) =>
    draggingIndex !== null &&
    dropSlot === index &&
    dropSlot !== draggingIndex &&
    dropSlot !== draggingIndex + 1;

  const isEffectiveDropAfterLast = (total: number) =>
    draggingIndex !== null &&
    dropSlot === total &&
    dropSlot !== draggingIndex &&
    dropSlot !== draggingIndex + 1;

  const wasJustDragging = useCallback(
    () => Date.now() - lastDragEndedAtRef.current < 120,
    []
  );

  return {
    draggingIndex,
    dropSlot,
    registerRowRef,
    startDrag,
    isEffectiveDropBefore,
    isEffectiveDropAfterLast,
    wasJustDragging,
  };
}
