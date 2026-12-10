import React from 'react';
import { POLICY_DOCUMENTS } from '../data/policyContent';

export default function PolicyDocumentPage({
  docKey = 'PRIVACY_POLICY',
  activePolicies = {},
  onNavigateTab,
  onBack,
}) {
  const doc = POLICY_DOCUMENTS[docKey] || POLICY_DOCUMENTS.PRIVACY_POLICY;
  const liveMeta = activePolicies?.[doc.key];
  const version = liveMeta?.version || doc.defaultVersion;
  const lastUpdated = liveMeta?.effectiveAt
    ? new Date(liveMeta.effectiveAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : doc.defaultUpdated;

  const dedicatedPolicyNav = [
    POLICY_DOCUMENTS.PRIVACY_POLICY,
    POLICY_DOCUMENTS.DATA_SECURITY_POLICY,
    POLICY_DOCUMENTS.USER_RIGHTS_POLICY,
  ];

  return (
    <div className="w-full bg-white text-gray-900 min-h-[calc(100vh-80px)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-20">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-950 transition-colors"
        >
          <span>←</span>
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {dedicatedPolicyNav.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigateTab && onNavigateTab(item.tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                item.key === doc.key
                  ? 'bg-gray-950 text-white border-gray-950'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-clip">
        <div className="px-6 sm:px-10 py-8 border-b border-gray-100 bg-gray-50/60">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Version {version}
            </span>
            <span className="text-xs text-gray-500">
              Last updated: <strong className="text-gray-700">{lastUpdated}</strong>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight">
            {doc.title}
          </h1>
          <p className="text-sm sm:text-base text-gray-600 mt-2 max-w-3xl">
            {doc.subtitle}
          </p>
          {liveMeta?.summaryOfChanges && (
            <div className="mt-4 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs sm:text-sm text-blue-900">
              <span className="font-semibold">Latest Version Summary: </span>
              {liveMeta.summaryOfChanges}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 px-6 sm:px-10 py-8">
          {/* Table of Contents */}
          <aside className="lg:col-span-1">
            <div className="lg:sticky lg:top-24 p-4 rounded-xl bg-gray-50 border border-gray-200/80">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
                Table of Contents
              </h2>
              <nav className="space-y-2">
                {doc.sections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="block text-xs sm:text-sm text-gray-700 hover:text-[var(--primary-text)] font-medium transition-colors"
                  >
                    {section.heading}
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          {/* Policy Content */}
          <div className="lg:col-span-3 space-y-8">
            {doc.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <h2 className="text-lg sm:text-xl font-bold text-gray-950 mb-3">
                  {section.heading}
                </h2>
                {section.paragraphs?.map((p, idx) => (
                  <p key={idx} className="text-sm sm:text-[15px] text-gray-700 leading-relaxed mb-3">
                    {p}
                  </p>
                ))}
                {section.bullets && (
                  <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-gray-700 leading-relaxed">
                    {section.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
