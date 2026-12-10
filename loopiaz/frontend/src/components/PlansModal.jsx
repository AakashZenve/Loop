import React, { useState } from 'react';

export default function PlansModal({ isOpen, onClose, onSelectPlan }) {
  if (!isOpen) return null;

  const plans = [
    {
      planCode: "FREE_PAGE",
      name: "The Free Page",
      badge: "₹0 Forever",
      price: "₹0",
      period: "No card required",
      highlight: false,
      description: "A public page for your work, your showreel and your brief inbox.",
      features: [
        "Personalized public Loopiaz portfolio URL",
        "HD showreel & video embed support",
        "Direct brief inbox from directors & producers",
        "Listed across the 24 filmmaking craft directories",
        "Multi-language & location tagging",
        "100% Free forever with no hidden fees"
      ],
      buttonText: "Create your free page",
      buttonClass: "theme-btn-primary text-white"
    },
    {
      planCode: "CREATOR_PRO",
      name: "Creator Pro",
      badge: "Most Popular",
      price: "₹99",
      period: "per month (Razorpay)",
      highlight: true,
      description: "For working film professionals looking to maximize crew inquiries.",
      features: [
        "Everything in Free Page, plus:",
        "50 gallery photos on your public portfolio",
        "Priority placement in 'Find crew' search results",
        "Instant notifications for briefs",
        "Detailed profile views & discovery analytics",
        "Custom portfolio link"
      ],
      buttonText: "Activate Plan (₹99)",
      buttonClass: "theme-btn-secondary font-semibold"
    },
    {
      planCode: "PRODUCTION_WORKSPACE",
      name: "Production Workspace",
      badge: "For Studios",
      price: "₹2,999",
      period: "per month (Razorpay)",
      highlight: false,
      description: "For production companies, line producers & casting directors.",
      features: [
        "Post unlimited Casting Calls & Crew Briefs",
        "250 gallery photos & team workspace",
        "Shortlists, notes & review links",
        "Advanced crew filtering across 24 departments",
        "Multi-seat team collaboration",
        "Instant activation via Razorpay checkout"
      ],
      buttonText: "Activate Plan (₹2,999)",
      buttonClass: "bg-gray-900 hover:bg-black text-white"
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl relative my-8 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg hover:bg-gray-100"
        >
          ✕
        </button>

        {/* Title Header */}
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-10">
          <span className="text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider">
            TRANSPARENT PRICING
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-950 mt-1 mb-3">
            Compare plans.
          </h2>
          <p className="text-gray-600 text-sm sm:text-base">
            Start with your free portfolio forever. Upgrade whenever you need advanced production tools.
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-6 flex flex-col justify-between border transition-all ${
                plan.highlight
                  ? 'border-[var(--primary-color)] shadow-lg ring-2 ring-[var(--primary-soft-hover)] bg-blue-50/20'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-bold text-lg text-gray-950">{plan.name}</h3>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    plan.highlight ? 'bg-[var(--secondary-color)] text-[var(--on-secondary)]' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {plan.badge}
                  </span>
                </div>

                <div className="mb-4">
                  <span className="text-3xl font-extrabold text-gray-950">{plan.price}</span>
                  <span className="text-xs text-gray-500 block mt-0.5">{plan.period}</span>
                </div>

                <p className="text-xs text-gray-600 mb-5 leading-relaxed">
                  {plan.description}
                </p>

                <div className="space-y-2.5 pt-4 border-t border-gray-100">
                  {plan.features.map((f, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-gray-700">
                      <span className="text-[var(--primary-text)] font-bold mt-0.5">✓</span>
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => { onClose(); onSelectPlan && onSelectPlan(plan.planCode); }}
                className={`mt-6 w-full py-2.5 rounded-lg text-sm font-medium transition-all shadow-sm ${plan.buttonClass}`}
              >
                {plan.buttonText}
              </button>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
