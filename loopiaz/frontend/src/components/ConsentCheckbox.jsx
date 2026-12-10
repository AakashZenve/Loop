import React from 'react';

export default function ConsentCheckbox({
  checked = false,
  onChange,
  error = '',
  onOpenPolicy,
  id = 'privacy-consent-checkbox',
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className={`flex items-start gap-3 p-3 rounded-xl border text-[11px] sm:text-xs leading-relaxed cursor-pointer transition-colors ${
          error
            ? 'border-red-300 bg-red-50/60 text-gray-800'
            : checked
            ? 'border-emerald-300 bg-emerald-50/40 text-gray-800'
            : 'border-gray-200 bg-gray-50/70 text-gray-700 hover:border-gray-300'
        }`}
      >
        <input
          id={id}
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(e) => onChange && onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[var(--primary-color)] focus:ring-[var(--primary-color)] shrink-0 cursor-pointer"
        />
        <span>
          I have read and agree to the{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenPolicy && onOpenPolicy('PRIVACY_POLICY');
            }}
            className="font-semibold text-[var(--primary-text)] underline hover:opacity-80"
          >
            Privacy Policy
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenPolicy && onOpenPolicy('TERMS_AND_CONDITIONS');
            }}
            className="font-semibold text-[var(--primary-text)] underline hover:opacity-80"
          >
            Terms &amp; Conditions
          </button>
          . I understand how my personal information is collected, processed, stored, and protected.
        </span>
      </label>
      {error && (
        <p className="text-[11px] font-medium text-red-600 px-1" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
