import React from 'react';
import { CalendarRange, FileDown, FileSpreadsheet } from 'lucide-react';
import type { ReportPeriodFilter, ReportPeriodType } from '../utils/rtLogic';
import { formatPeriodLabel } from '../utils/rtLogic';

interface ReportPeriodBarProps {
  value: ReportPeriodFilter;
  onChange: (next: ReportPeriodFilter) => void;
  onExportPDF?: () => void;
  onExportSheet?: () => void;
  pdfLabel?: string;
  sheetLabel?: string;
  compact?: boolean;
}

const YEAR_OPTIONS = ['2024', '2025', '2026', '2027', '2028'];

export const ReportPeriodBar: React.FC<ReportPeriodBarProps> = ({
  value,
  onChange,
  onExportPDF,
  onExportSheet,
  pdfLabel = 'Laporan PDF',
  sheetLabel = 'Sheet',
  compact = false,
}) => {
  const setType = (type: ReportPeriodType) => {
    onChange({ ...value, type });
  };

  return (
    <div
      className={`flex flex-wrap items-center gap-2.5 ${
        compact
          ? ''
          : 'rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur-md dark:border-sky-500/20 dark:bg-slate-900/75'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-sky-300">
        <CalendarRange className="h-4 w-4 text-sky-500" />
        <span className="hidden sm:inline">Periode:</span>
      </div>

      {/* 3D Period Type Switcher */}
      <div className="flex items-center gap-1.5" role="group" aria-label="Pilih tipe periode laporan">
        {(
          [
            { id: 'monthly', label: 'Bulanan' },
            { id: 'yearly', label: 'Tahunan' },
            { id: 'custom', label: 'Periode' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setType(item.id)}
            className={`btn-3d-tab ${value.type === item.id ? 'btn-3d-tab-active' : ''}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Dynamic Period Input */}
      {value.type === 'monthly' && (
        <input
          type="month"
          aria-label="Pilih bulan laporan"
          value={value.month}
          onChange={(e) => onChange({ ...value, month: e.target.value })}
          className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
        />
      )}

      {value.type === 'yearly' && (
        <select
          aria-label="Pilih tahun laporan"
          value={value.year}
          onChange={(e) => onChange({ ...value, year: e.target.value })}
          className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
        >
          {YEAR_OPTIONS.map((yr) => (
            <option key={yr} value={yr}>
              Tahun {yr}
            </option>
          ))}
        </select>
      )}

      {value.type === 'custom' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="date"
            aria-label="Tanggal mulai periode"
            value={value.startDate}
            onChange={(e) => onChange({ ...value, startDate: e.target.value })}
            className="rt-hud-input px-2.5 py-1.5 font-mono text-xs"
          />
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">s.d.</span>
          <input
            type="date"
            aria-label="Tanggal akhir periode"
            value={value.endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            className="rt-hud-input px-2.5 py-1.5 font-mono text-xs"
          />
        </div>
      )}

      {!compact && (
        <span className="hidden text-[11px] font-medium text-slate-500 dark:text-slate-400 xl:inline">
          ({formatPeriodLabel(value)})
        </span>
      )}

      {(onExportPDF || onExportSheet) && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {onExportPDF && (
            <button
              type="button"
              onClick={onExportPDF}
              className="btn-3d btn-3d-primary px-3.5 py-2 text-xs"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>{pdfLabel}</span>
            </button>
          )}
          {onExportSheet && (
            <button
              type="button"
              onClick={onExportSheet}
              className="btn-3d btn-3d-emerald px-3.5 py-2 text-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{sheetLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
