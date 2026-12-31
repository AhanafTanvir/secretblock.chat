import { useEffect, useRef, type PointerEvent } from 'react';

const LONG_PRESS_MS = 420;
const DOUBLE_TAP_MS = 300;
const MOVE_TOLERANCE_PX = 10;

interface TouchGestures {
  onLongPress: () => void;
  onDoubleTap: () => void;
}

/** Long-press and double-tap for touch only; scrolling cancels both. */
export function useTouchGestures({ onLongPress, onDoubleTap }: TouchGestures) {
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const lastTapAt = useRef(0);

  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => cancel, []);

  return {
    onPointerDown: (event: PointerEvent) => {
      cancel();
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      const timer = window.setTimeout(() => {
        press.current = null;
        lastTapAt.current = 0;
        navigator.vibrate?.(10);
        onLongPress();
      }, LONG_PRESS_MS);
      press.current = { x: event.clientX, y: event.clientY, timer };
    },
    onPointerMove: (event: PointerEvent) => {
      if (!press.current) return;
      const distance = Math.hypot(
        event.clientX - press.current.x,
        event.clientY - press.current.y,
      );
      if (distance > MOVE_TOLERANCE_PX) cancel();
    },
    onPointerUp: () => {
      if (!press.current) return; // scrolled, or already a long press
      cancel();
      const now = Date.now();
      if (now - lastTapAt.current < DOUBLE_TAP_MS) {
        lastTapAt.current = 0;
        onDoubleTap();
      } else {
        lastTapAt.current = now;
      }
    },
    onPointerCancel: cancel,
  };
}
