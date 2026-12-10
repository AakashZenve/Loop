import React from 'react';

const PLAN_FEATURES = [
  { key: 'freePortfolio', label: 'Public creator portfolio, work links & brief inbox', required: 'FREE_PAGE' },
  { key: 'gallery50', label: 'Up to 50 gallery photos', required: 'CREATOR_PRO' },
  { key: 'customProfileLink', label: 'Custom profile link', required: 'CREATOR_PRO' },
  { key: 'analyticsDashboard', label: 'Analytics dashboard (views & brief insights)', required: 'CREATOR_PRO' },
  { key: 'priorityInSearch', label: 'Priority in search', required: 'CREATOR_PRO' },
  { key: 'gallery250', label: '200+ gallery photos (up to 250)', required: 'PRODUCTION_WORKSPACE' },
  { key: 'projectShortlists', label: 'Project shortlists', required: 'PRODUCTION_WORKSPACE' },
  { key: 'projectNotes', label: 'Project notes', required: 'PRODUCTION_WORKSPACE' },
  { key: 'teamMemberAccess', label: 'Team member invitations & access', required: 'PRODUCTION_WORKSPACE' },
  { key: 'reviewLinks', label: 'Shareable review links', required: 'PRODUCTION_WORKSPACE' },
];

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDuration(cycle) {
  if (cycle === 'threeMonths') return '3 Months';
  if (cycle === 'one_time') return 'One-time';
  if (cycle === 'forever') return 'Forever';
  return '1 Month';
}

export default function MySubscriptionPanel({
  activePlans,
  planRequests = [],
  entitlements = {},
  galleryLimit = 5,
  activatingPlanCode = '',
  onActivatePlan,
  onCancelPlan,
  isWorkspaceView = false,
}) {
  const currentPlan = isWorkspaceView
    ? (activePlans?.workspacePlan || activePlans?.creatorPlan)
    : (activePlans?.creatorPlan || activePlans?.workspacePlan);

  const planName = currentPlan?.planName || 'Free Page';
  const planCode = currentPlan?.planCode || 'FREE_PAGE';
  const amountPaid = currentPlan?.price || '₹0';
  const duration = formatDuration(currentPlan?.billingCycle || 'forever');
  const activatedAt = formatDate(currentPlan?.activatedAt || currentPlan?.createdAt);
  const expiresAt = currentPlan?.expiresAt ? formatDate(currentPlan.expiresAt) : (planCode === 'FREE_PAGE' || currentPlan?.billingCycle === 'one_time' ? 'No expiry' : '—');
  const paymentStatus = currentPlan?.paymentStatus || (planCode === 'FREE_PAGE' ? 'FREE' : 'ACTIVE');
  const isPaidPlan = planCode !== 'FREE_PAGE';

  const isFeatureUnlocked = (key) => {
    if (key === 'freePortfolio') return true;
    if (key === 'gallery50') return galleryLimit >= 50;
    if (key === 'gallery250') return galleryLimit >= 200;
    return Boolean(entitlements?.[key]);
  };

  return (
    <div className="space-y-6">
      {/* Current Subscription Summary */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-lg sm:text-xl font-bold text-gray-950">My Subscription</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Active
              </span>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              Current plan: <strong className="text-gray-950">{planName}</strong> · Gallery limit: {galleryLimit} photos
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isPaidPlan && (
              <button
                type="button"
                disabled={Boolean(activatingPlanCode)}
                onClick={() => onActivatePlan(planCode, { renew: true, billingCycle: currentPlan?.billingCycle || 'monthly' })}
                className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-gray-300 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-900 shadow-xs transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-400 disabled:opacity-50"
              >
                {activatingPlanCode === planCode ? 'Processing...' : 'Renew Plan'}
              </button>
            )}
            {planCode !== 'PRODUCTION_WORKSPACE' && (
              <button
                type="button"
                disabled={Boolean(activatingPlanCode)}
                onClick={() => onActivatePlan(planCode === 'FREE_PAGE' ? 'CREATOR_PRO' : 'PRODUCTION_WORKSPACE')}
                className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-blue-600 theme-btn-primary text-white shadow-xs active:scale-[0.98] transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--primary-color)] disabled:opacity-50"
              >
                {planCode === 'FREE_PAGE' ? 'Upgrade to Creator Pro' : 'Upgrade to Production Workspace'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-5 text-xs sm:text-sm">
          <div>
            <p className="text-gray-500">Current Plan</p>
            <p className="font-semibold text-gray-950 mt-0.5">{planName}</p>
          </div>
          <div>
            <p className="text-gray-500">Amount Paid</p>
            <p className="font-semibold text-gray-950 mt-0.5">{amountPaid}</p>
          </div>
          <div>
            <p className="text-gray-500">Duration</p>
            <p className="font-semibold text-gray-950 mt-0.5">{duration}</p>
          </div>
          <div>
            <p className="text-gray-500">Activation Date</p>
            <p className="font-semibold text-gray-950 mt-0.5">{activatedAt}</p>
          </div>
          <div>
            <p className="text-gray-500">Expiry Date</p>
            <p className="font-semibold text-gray-950 mt-0.5">{expiresAt}</p>
          </div>
          <div>
            <p className="text-gray-500">Payment Status</p>
            <p className="font-semibold text-emerald-700 mt-0.5">{paymentStatus}</p>
          </div>
        </div>
      </div>

      {/* Available & Locked Features */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs">
        <h4 className="text-base font-bold text-gray-950 mb-4">Plan Features & Access</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {PLAN_FEATURES.map((feat) => {
            const unlocked = isFeatureUnlocked(feat.key);
            return (
              <div
                key={feat.key}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm ${
                  unlocked ? 'bg-emerald-50/40 border-emerald-200' : 'bg-gray-50/70 border-gray-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`font-bold ${unlocked ? 'text-emerald-600' : 'text-gray-400'}`}>
                    {unlocked ? '✓' : '🔒'}
                  </span>
                  <span className={unlocked ? 'text-gray-900 font-medium' : 'text-gray-600'}>
                    {feat.label}
                  </span>
                </div>
                {!unlocked && (
                  <button
                    type="button"
                    disabled={Boolean(activatingPlanCode)}
                    onClick={() => onActivatePlan(feat.required)}
                    className="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-gray-300 hover:bg-gray-100 text-gray-900"
                  >
                    Upgrade
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subscription History */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs">
        <h4 className="text-base font-bold text-gray-950 mb-4">Subscription History</h4>
        {planRequests.length === 0 ? (
          <p className="text-xs sm:text-sm text-gray-500">No subscription transactions yet.</p>
        ) : (
          <div className="space-y-2.5">
            {planRequests.map((req) => (
              <div key={req.id} className="p-3.5 rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                <div>
                  <span className="font-bold text-gray-950">{req.planName}</span>
                  <span className="text-gray-500 ml-2">
                    {formatDuration(req.billingCycle)} · {req.price}
                  </span>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    Activated: {formatDate(req.activatedAt || req.createdAt)}
                    {req.expiresAt ? ` · Expires: ${formatDate(req.expiresAt)}` : ''}
                    {req.paymentStatus ? ` · Payment: ${req.paymentStatus}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    req.status === 'ACTIVE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : req.status === 'EXPIRED'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-gray-100 text-gray-600 border-gray-200'
                  }`}>
                    {req.status}
                  </span>
                  {req.status === 'EXPIRED' && req.planCode !== 'FREE_PAGE' && (
                    <button
                      type="button"
                      disabled={Boolean(activatingPlanCode)}
                      onClick={() => onActivatePlan(req.planCode, { renew: true, billingCycle: req.billingCycle || 'monthly' })}
                      className="text-xs font-semibold text-[var(--primary-text)] hover:underline"
                    >
                      Renew
                    </button>
                  )}
                  {(req.status === 'ACTIVE' || req.status === 'PENDING') && onCancelPlan && (
                    <button
                      type="button"
                      onClick={() => onCancelPlan(req.id)}
                      className="text-xs text-red-600 hover:underline font-medium"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
