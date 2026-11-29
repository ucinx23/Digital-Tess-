import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

interface FuturisticDropboxProps {
  id?: string;
  label: string;
  summary?: string;
  activeCount?: number;
  icon?: React.ReactNode;
  align?: 'left' | 'right';
  panelWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Compact futuristic glass Dropbox panel for multi-select filters,
 * range inputs, and searchable menus. Closes on outside click or Escape.
 */
export const FuturisticDropbox: React.FC<FuturisticDropboxProps> = ({
  id,
  label,
  summary,
  activeCount = 0,
  icon,
  align = 'left',
  panelWidthClass = 'w-72',
  children,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const isActive = activeCount > 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className={`rt-dropbox-trigger ${isActive ? 'rt-dropbox-trigger-active' : ''}`}
      >
        {icon && <span className="shrink-0">{icon}</span>}
        <span className="max-w-[160px] truncate">{summary || label}</span>
        {activeCount > 0 && (
          <span className="ml-0.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-md bg-sky-500 px-1 font-mono text-[10px] font-bold text-white">
            {activeCount}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`rt-dropbox-menu absolute top-[calc(100%+0.45rem)] z-[60] ${panelWidthClass} ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
};

interface SearchableDropboxOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableDropboxInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion?: (item: SearchableDropboxOption) => void;
  placeholder: string;
  suggestions: SearchableDropboxOption[];
  ariaLabel?: string;
  headerLabel?: string;
  emptyText?: string;
  inputId?: string;
}

/**
 * Manual search input combined with a live typeable Dropbox suggestion list.
 * Users can type freely OR open/pick any matching entry from the Dropbox.
 */
export const SearchableDropboxInput: React.FC<SearchableDropboxInputProps> = ({
  value,
  onChange,
  onSelectSuggestion,
  placeholder,
  suggestions,
  ariaLabel = 'Pencarian warga',
  headerLabel = 'Ketik langsung atau pilih dari Dropbox',
  emptyText = 'Tidak ada saran cocok — pencarian manual tetap aktif.',
  inputId,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const filteredSuggestions = suggestions
    .filter((item) => {
      const q = value.trim().toLowerCase();
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.value.toLowerCase().includes(q) ||
        (item.sublabel?.toLowerCase().includes(q) ?? false)
      );
    })
    .slice(0, 12);

  return (
    <div ref={rootRef} className="relative flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-sky-500/80" />
      <input
        id={inputId}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className="rt-hud-input w-full py-2.5 pr-16 pl-10 text-sm"
      />
      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5">
        {value && (
          <button
            type="button"
            aria-label="Hapus kata kunci pencarian"
            onClick={() => onChange('')}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label="Buka daftar pilihan Dropbox"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg p-1 text-slate-500 hover:bg-sky-500/15 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-300"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {open && (
        <div className="rt-dropbox-menu absolute top-[calc(100%+0.4rem)] right-0 left-0 z-[70] max-h-64 overflow-y-auto p-1.5">
          <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
            {headerLabel} ({filteredSuggestions.length})
          </p>
          {filteredSuggestions.length === 0 ? (
            <p className="px-3 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
              {emptyText}
            </p>
          ) : (
            filteredSuggestions.map((item) => {
              const selected = value.trim().toLowerCase() === item.value.toLowerCase();
              return (
                <button
                  key={`${item.value}-${item.label}`}
                  type="button"
                  onClick={() => {
                    if (onSelectSuggestion) {
                      onSelectSuggestion(item);
                    } else {
                      onChange(item.value);
                    }
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    selected
                      ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.label}</p>
                    {item.sublabel && (
                      <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.sublabel}
                      </p>
                    )}
                  </div>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-sky-500" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
