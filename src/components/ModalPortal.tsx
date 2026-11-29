import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  open: boolean;
  onClose?: () => void;
  ariaLabel?: string;
  backdropClassName?: string;
  children: React.ReactNode;
}

/**
 * Renders modals directly into document.body at z-[9999] so they are never
 * trapped behind sticky headers, sidebars, running tickers, or backdrop-blur
 * stacking contexts, and centers short modals while letting tall modals scroll
 * cleanly without clipping the top edge.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({
  open,
  onClose,
  ariaLabel,
  backdropClassName = 'bg-slate-950/75',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className={`fixed inset-0 z-[9999] overflow-y-auto p-4 backdrop-blur-sm ${backdropClassName}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div
        className="flex min-h-full items-center justify-center py-6"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && onClose) {
            onClose();
          }
        }}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};
