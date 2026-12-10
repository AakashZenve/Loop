import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export default function PricingPage({ onOpenJoin, onOpenStudio, onOpenWorkspace, currentUser, onRequireAuth }) {
  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly' | 'threeMonths'
  const [activatingPlanCode, setActivatingPlanCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Real backend plans & request history
  const [planRequests, setPlanRequests] = useState([]);
  const [activePlans, setActivePlans] = useState({ creatorPlan: null, workspacePlan: null });
  const [statusNotice, setStatusNotice] = useState('');

  const isMonthly = billingCycle === 'monthly';

  const loadPlans = useCallback(async () => {
    if (!currentUser) {
      setPlanRequests([]);
      setActivePlans({ creatorPlan: null, workspacePlan: null });
      return;
    }
    try {
      const data = await api.getPlans();
      setPlanRequests(Array.isArray(data.requests) ? data.requests : []);
      setActivePlans(data.activePlans || { creatorPlan: null, workspacePlan: null });
    } catch {
      // Ignore silent load errors when offline
    }
  }, [currentUser]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const isCreatorProActive = activePlans?.creatorPlan?.planCode === 'CREATOR_PRO';
  const isWorkspaceActive = activePlans?.workspacePlan?.planCode === 'PRODUCTION_WORKSPACE';
  const isSetupActive = activePlans?.setupPlan?.planCode === 'SETUP_SERVICE';
  const isFreeActive = Boolean(currentUser) && !isCreatorProActive && (activePlans?.creatorPlan?.planCode === 'FREE_PAGE' || currentUser?.hasFreePage);

  const plans = [
    {
      id: 'free',
      planCode: 'FREE_PAGE',
      name: 'Free Page',
      isActive: isFreeActive,
      icon: (
        <svg className="w-5 h-5 text-[var(--primary-text)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      ),
      price: '₹0',
      term: 'Forever · No card required',
      description: 'Your public portfolio, work links and brief inbox. Edit and publish from Creator Studio.',
      buttonText: isFreeActive ? 'Manage Plan' : 'Activate Plan (₹0)',
      buttonPrimary: true,
      cardBorder: 'border-[var(--primary-color)] shadow-sm',
    },
    {
      id: 'creator_pro',
      planCode: 'CREATOR_PRO',
      name: 'Creator Pro',
      isActive: isCreatorProActive,
      icon: (
        <svg className="w-5 h-5 text-[var(--primary-text)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
          <path d="M19 3v4M21 5h-4M5 19v2M6 20H4" />
        </svg>
      ),
      price: isMonthly ? '₹99' : '₹199',
      term: isMonthly ? '1 month' : '3 months',
      description: '50 gallery photos, custom profile link, analytics dashboard, priority in search.',
      buttonText: isCreatorProActive
        ? 'Manage Plan'
        : `Activate Plan (${isMonthly ? '₹99' : '₹199'})`,
      buttonPrimary: true,
      cardBorder: 'border-gray-200/90 hover:border-gray-300',
    },
    {
      id: 'setup_service',
      planCode: 'SETUP_SERVICE',
      name: 'Setup service',
      isActive: isSetupActive,
      icon: (
        <svg className="w-5 h-5 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="6" width="20" height="15" rx="2" ry="2"></rect>
          <path d="M7 6l4-4"></path>
          <path d="M13 6l4-4"></path>
          <path d="M2 10h20"></path>
        </svg>
      ),
      price: isMonthly ? '₹999' : '₹199',
      term: isMonthly ? 'One-time setup · not a monthly subscription' : '3 months · Page setup & polishing',
      description: isMonthly
        ? 'One-time professional portfolio creation, profile design, and polishing.'
        : '3-month professional page setup and polishing plan (separate from the ₹999 one-time setup).',
      buttonText: isSetupActive
        ? 'Manage Plan'
        : `Activate Plan (${isMonthly ? '₹999' : '₹199'})`,
      buttonPrimary: true,
      cardBorder: 'border-gray-200/90 hover:border-gray-300',
    },
    {
      id: 'production_workspace',
      planCode: 'PRODUCTION_WORKSPACE',
      name: 'Production workspace',
      isActive: isWorkspaceActive,
      icon: (
        <svg className="w-5 h-5 text-gray-800" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
      price: isMonthly ? '₹2,999' : '₹4,999',
      term: isMonthly ? '1 month' : '3 months',
      description: '200+ gallery photos, project shortlists, project notes, team member access, review links.',
      buttonText: isWorkspaceActive
        ? 'Manage Plan'
        : `Activate Plan (${isMonthly ? '₹2,999' : '₹4,999'})`,
      buttonPrimary: true,
      cardBorder: 'border-gray-200/90 hover:border-gray-300',
    },
  ];

  const comparisonRows = [
    { feature: 'Best for', free: 'Every creator', pro: 'Independent creators', setup: 'Creators who want help with their page', workspace: 'Production teams hiring talent' },
    { feature: 'Gallery photos', free: '5', pro: '50', setup: 'Depends on your plan', workspace: '250' },
    { feature: 'Portfolio page', free: 'included', pro: 'included', setup: 'Page creation & polish', workspace: 'Team workspace' },
    { feature: 'Brief inbox', free: 'included', pro: 'included', setup: 'included', workspace: 'included' },
    { feature: 'Custom link', free: 'none', pro: 'included', setup: 'Page setup', workspace: 'none' },
    { feature: 'Analytics', free: 'none', pro: 'included', setup: 'none', workspace: 'none' },
    { feature: 'Priority in search', free: 'none', pro: 'included', setup: 'none', workspace: 'none' },
    { feature: 'Hands-on page setup', free: 'none', pro: 'none', setup: 'included', workspace: 'none' },
    { feature: 'Shortlists & notes', free: 'none', pro: 'none', setup: 'none', workspace: 'included' },
    { feature: 'Teammates & review links', free: 'none', pro: 'none', setup: 'none', workspace: 'included' },
  ];

  const handlePlanClick = (plan) => {
    setErrorMsg('');
    if (plan.isActive) {
      if (plan.planCode === 'PRODUCTION_WORKSPACE' && onOpenWorkspace) {
        onOpenWorkspace();
      } else if (onOpenStudio) {
        onOpenStudio();
      }
      return;
    }

    const actionKey = plan.id === 'production_workspace' ? 'production_workspace' : 'pricing_plan';
    const startCheckout = async () => {
      if (activatingPlanCode) return;
      setErrorMsg('');
      setStatusNotice('');
      setActivatingPlanCode(plan.planCode);

      const requestPayload = {
        planCode: plan.planCode,
        billingCycle: plan.planCode === 'FREE_PAGE' ? 'forever' : billingCycle,
        fullName: currentUser?.name,
        email: currentUser?.email,
        phone: currentUser?.phone || '',
      };

      try {
        const res = await api.activatePlanWithCheckout({
          payload: requestPayload,
          planLabel: plan.name,
          user: currentUser,
        });
        setPlanRequests(Array.isArray(res?.requests) ? res.requests : []);
        setActivePlans(res?.activePlans || { creatorPlan: null, workspacePlan: null });
        setStatusNotice(res?.message || `${plan.name} activated successfully! Redirecting...`);
        setTimeout(() => {
          if (plan.planCode === 'PRODUCTION_WORKSPACE' && onOpenWorkspace) {
            onOpenWorkspace();
          } else if (onOpenStudio) {
            onOpenStudio();
          }
        }, 1200);
      } catch (err) {
        if (!err?.cancelled) {
          setErrorMsg(err.message || 'Unable to process Razorpay payment.');
        }
      } finally {
        setActivatingPlanCode('');
      }
    };

    if (onRequireAuth) {
      onRequireAuth(actionKey, startCheckout);
    } else {
      startCheckout();
    }
  };

  const handleCancelPlan = async (reqId) => {
    try {
      const res = await api.cancelPlanRequest(reqId);
      setPlanRequests(Array.isArray(res.requests) ? res.requests : []);
      setActivePlans(res.activePlans || { creatorPlan: null, workspacePlan: null });
      setStatusNotice(res.message || 'Plan request cancelled.');
      setTimeout(() => setStatusNotice(''), 3500);
    } catch (err) {
      setStatusNotice(err.message || 'Failed to cancel plan.');
    }
  };

  const renderCellContent = (val) => {
    if (val === 'included') {
      return (
        <span className="inline-flex items-center gap-1.5 text-gray-900 font-normal">
          <svg className="w-4 h-4 text-[var(--primary-text)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Included</span>
        </span>
      );
    }
    if (val === 'none') {
      return <span className="text-gray-400 font-normal">—</span>;
    }
    return <span className="text-gray-900 font-normal">{val}</span>;
  };

  return (
    <div className="w-full bg-white text-gray-900 selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)] min-h-[calc(100vh-80px)]">

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 pb-10 text-center">
        <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-3">
          LOOPIAZ PLANS
        </p>
        <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-tight text-gray-950 mb-1 leading-tight">
          A little more.
        </h1>
        <h2 className="text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-tight text-[var(--primary-text)] mb-4 leading-tight">
          A lot of possibility.
        </h2>
        <p className="text-gray-600 text-base sm:text-lg font-normal max-w-xl mx-auto mb-8">
          Your portfolio is free. Choose what comes next.
        </p>

        <div className="inline-flex items-center p-1 bg-gray-100/90 rounded-xl shadow-inner border border-gray-200/80">
          <button
            onClick={() => setBillingCycle('monthly')}
            className={`px-6 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${isMonthly
              ? 'bg-[var(--primary-color)] text-white shadow-sm'
              : 'text-gray-700 hover:text-black'
              }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setBillingCycle('threeMonths')}
            className={`px-6 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${!isMonthly
              ? 'bg-[var(--primary-color)] text-white shadow-sm'
              : 'text-gray-700 hover:text-black'
              }`}
          >
            3 months
          </button>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20">
        {errorMsg && (
          <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
            {errorMsg}
          </div>
        )}
        {statusNotice && (
          <div className="mb-6 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800 font-medium">
            {statusNotice}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white rounded-2xl border p-6 flex flex-col justify-between transition-all duration-200 hover:shadow-md ${plan.cardBorder}`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>{plan.icon}</div>
                  {plan.isActive && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Active
                    </span>
                  )}
                </div>
                <h3 className="text-xl sm:text-[22px] font-bold text-gray-950 mb-3">{plan.name}</h3>
                <div className="mb-1">
                  <span className="text-4xl sm:text-[42px] font-bold text-gray-950 tracking-tight">{plan.price}</span>
                </div>
                <p className="text-xs sm:text-[13px] text-gray-500 font-normal mb-5">{plan.term}</p>
                <p className="text-xs sm:text-[13px] text-gray-600 leading-relaxed mb-8">{plan.description}</p>
              </div>

              <div>
                <button
                  onClick={() => handlePlanClick(plan)}
                  disabled={activatingPlanCode === plan.planCode}
                  className={`w-full py-2.5 sm:py-3 px-4 rounded-xl text-sm font-medium transition-all inline-flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.98] disabled:opacity-60 ${plan.buttonPrimary
                    ? 'theme-btn-primary text-white'
                    : 'bg-white hover:bg-gray-50 text-gray-900 border border-gray-300'
                    }`}
                >
                  <span>{activatingPlanCode === plan.planCode ? 'Opening Payment...' : plan.buttonText}</span>
                  <span className="text-xs">↗</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Active Plan & Request History for signed-in user */}
        {currentUser && planRequests.length > 0 && (
          <div className="mt-12 p-6 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-gray-950">Your Plan Requests</h3>
              {statusNotice && <span className="text-xs font-medium text-[var(--primary-text)]">{statusNotice}</span>}
            </div>
            <div className="space-y-2.5">
              {planRequests.map((req) => (
                <div key={req.id} className="p-3.5 bg-white rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                  <div>
                    <span className="font-bold text-gray-950">{req.planName}</span>
                    <span className="text-gray-500 ml-2">
                      {req.billingCycle === 'threeMonths' ? '3 months' : req.billingCycle === 'one_time' ? 'One-time' : 'Monthly'} · {req.price}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      req.status === 'ACTIVE' || req.status === 'APPROVED'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : req.status === 'PENDING'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-gray-100 text-gray-600 border-gray-200'
                    }`}>
                      {req.status}
                    </span>
                    {(req.status === 'ACTIVE' || req.status === 'PENDING') && (
                      <button
                        type="button"
                        onClick={() => handleCancelPlan(req.id)}
                        className="text-xs text-red-600 hover:underline font-medium"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20 border-t border-gray-100 pt-16">
        <h2 className="text-3xl sm:text-4xl font-bold text-gray-950 mb-8 sm:mb-10">
          Compare the plans.
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="py-4 pr-6 text-sm font-bold text-gray-950 w-1/4">What's included</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-950 w-[18%]">Free Page</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-950 w-[19%]">Creator Pro</th>
                <th className="py-4 px-4 text-sm font-bold text-gray-950 w-[19%]">Setup service</th>
                <th className="py-4 pl-4 text-sm font-bold text-gray-950 w-[20%]">Production workspace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {comparisonRows.map((row) => (
                <tr key={row.feature} className="hover:bg-gray-50/50 transition-colors">
                  <td className="py-4 pr-6 font-medium text-gray-900">{row.feature}</td>
                  <td className="py-4 px-4">{renderCellContent(row.free)}</td>
                  <td className="py-4 px-4">{renderCellContent(row.pro)}</td>
                  <td className="py-4 px-4">{renderCellContent(row.setup)}</td>
                  <td className="py-4 pl-4">{renderCellContent(row.workspace)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-12 pt-6 border-t border-gray-100 text-xs sm:text-[13px] text-gray-500 space-y-2 leading-relaxed">
          <p>
            Setup Service: ₹999 one-time setup or ₹199 for three months. Three-month service scope will be confirmed before payment.
          </p>
          <p>
            All paid plans (Creator Pro, Setup Service, and Production Workspace) use secure Razorpay checkout and activate on your signed-in account immediately after payment verification. No automatic recurring renewal.
          </p>
        </div>
      </section>

    </div>
  );
}
