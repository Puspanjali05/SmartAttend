import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  options: SelectOption[];
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
  emptyMessage?: string;
  error?: string;
  helperText?: string;
  onChange: (value: string) => void;
}

export const SelectField: React.FC<SelectFieldProps> = ({
  id,
  label,
  value,
  options,
  placeholder,
  disabled = false,
  required = false,
  emptyMessage = 'No options available for the current selection.',
  error,
  helperText,
  onChange,
}) => {
  const showEmptyNotice = !disabled && options.length === 0;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700"
      >
        {label}
        {required && <span className="text-rose-600 ml-0.5">*</span>}
      </label>

      <div className="relative">
        <select
          id={id}
          name={id}
          required={required}
          disabled={disabled || showEmptyNotice}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : showEmptyNotice ? `${id}-empty` : undefined
          }
          className={`w-full appearance-none pl-3.5 pr-10 py-2.5 text-sm rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
            disabled || showEmptyNotice
              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
              : error
              ? 'bg-white border-rose-400 text-slate-900'
              : 'bg-white border-slate-300 text-slate-900 hover:border-slate-400'
          }`}
        >
          <option value="">{placeholder}</option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 ${
            disabled || showEmptyNotice ? 'text-slate-300' : 'text-slate-500'
          }`}
        />
      </div>

      {showEmptyNotice && (
        <p id={`${id}-empty`} className="text-xs text-amber-700">
          {emptyMessage}
        </p>
      )}
      {!showEmptyNotice && helperText && !error && (
        <p className="text-[11px] text-slate-500">{helperText}</p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-rose-700 font-medium">
          {error}
        </p>
      )}
    </div>
  );
};
