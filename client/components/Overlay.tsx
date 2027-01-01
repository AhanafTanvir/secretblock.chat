import { useEffect, useRef, type ReactNode } from 'react';

interface OverlayProps {
  label: string;
  /** center: a dialog. side: a panel that slides in from the right. */
  placement: 'center' | 'side';
  onClose: () => void;
  children: ReactNode;
}

/**
 * Backdrop, Escape and focus handling for a modal. The page behind is made
 * `inert` by the caller. A native <dialog> is not used because it would cover
 * the reCAPTCHA challenge that phone sign-in may show.
 */
export function Overlay({ label, placement, onClose, children }: OverlayProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      // Wait for the page to stop being inert before giving focus back.
      requestAnimationFrame(() => {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      });
    };
  }, []);

  useEffect(() => {
    // Captured first, so Escape closes this and never skips the chat behind it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose]);

  const side = placement === 'side';
  return (
    <div className={`fixed inset-0 z-40 flex ${side ? 'justify-end' : 'overflow-y-auto p-5'}`}>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 animate-fade bg-black/35 backdrop-blur-sm dark:bg-black/60"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`glass-sheet relative outline-none ${
          side
            ? 'flex h-full w-full max-w-sm animate-slide flex-col rounded-l-card border-y-0 border-r-0 max-[420px]:max-w-[92vw]'
            : 'm-auto w-full max-w-sm animate-pop rounded-card p-6'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
