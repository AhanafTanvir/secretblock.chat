import { useEffect } from 'react';

const VISIBLE_MS = 4000;
const CELEBRATION_MS = 5500;

export interface ToastMessage {
  text: string;
  /** Pink glow, for good news. */
  celebrate?: boolean;
}

interface ToastProps {
  toast: (ToastMessage & { id: number }) | null;
  /** Moves out of the way of something more important at the top. */
  atBottom: boolean;
  onDismiss: () => void;
}

export function Toast({ toast, atBottom, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, toast.celebrate ? CELEBRATION_MS : VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      role="status"
      className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-5 ${
        atBottom
          ? 'bottom-[calc(6.5rem+env(safe-area-inset-bottom))]'
          : 'top-[calc(5.5rem+env(safe-area-inset-top))]'
      }`}
    >
      {toast && (
        <p
          key={toast.id}
          className={`animate-pop rounded-full text-center text-body text-balance ${
            toast.celebrate
              ? 'celebrate px-6 py-3.5 font-semibold'
              : 'glass-bar px-5 py-2.5 font-medium'
          }`}
        >
          {toast.text}
        </p>
      )}
    </div>
  );
}
