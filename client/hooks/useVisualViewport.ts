import { useEffect } from 'react';

const KEYBOARD_MIN_HEIGHT = 120;

/** Fits `.chat-viewport` to the area above the on-screen keyboard. */
export function useVisualViewport(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const { style } = document.documentElement;

    const reset = () => {
      style.removeProperty('--chat-height');
      style.removeProperty('--chat-top');
    };
    const update = () => {
      const keyboardOpen =
        viewport.scale === 1 && window.innerHeight - viewport.height > KEYBOARD_MIN_HEIGHT;
      if (!keyboardOpen) return reset();
      style.setProperty('--chat-height', `${viewport.height}px`);
      style.setProperty('--chat-top', `${viewport.offsetTop}px`);
    };

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      reset();
    };
  }, []);
}
