import React from 'react';
import { POLICY_DOCUMENTS } from '../data/policyContent';

export default function PolicyModal({ isOpen, docKey = 'PRIVACY_POLICY', activePolicies = {}, onClose }) {
  if (!isOpen) return null;

  const doc = POLICY_DOCUMENTS[docKey] || POLICY_DOCUMENTS.PRIVACY_POLICY;
  const liveMeta = activePolicies?.[doc.key];
  const version = liveMeta?.version || doc.defaultVersion;
  const lastUpdated = liveMeta?.effectiveAt
    ? new Date(liveMeta.effectiveAt).toLocaleDateString()
    : doc.defaultUpdated;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
    >
      <div className="relative w-full max-w-2xl max-h-[85vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4 bg-gray-50">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                v{version}
              </span>
              <span className="text-[11px] text-gray-500">Updated {lastUpdated}</span>
            </div>
            <h2 className="text-lg font-bold text-gray-950">{doc.title}</h2>
            <p className="text-xs text-gray-600 mt-0.5">{doc.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-200/70 hover:bg-gray-300 text-gray-600 hover:text-gray-950 flex items-center justify-center text-sm shrink-0"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {doc.sections.map((section) => (
            <div key={section.id}>
              <h3 className="text-sm font-bold text-gray-950 mb-2">{section.heading}</h3>
              {section.paragraphs?.map((p, idx) => (
                <p key={idx} className="text-xs sm:text-sm text-gray-700 leading-relaxed mb-2">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-gray-700 leading-relaxed">
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div className="px-6 py-3.5 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gray-950 text-white text-xs font-semibold hover:bg-gray-800 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
