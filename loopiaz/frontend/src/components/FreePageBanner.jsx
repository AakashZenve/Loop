import React from 'react';

export default function FreePageBanner({ onOpenJoin, onOpenPlans }) {
  return (
    <section
      className="w-full py-14 sm:py-16 border-b"
      style={{
        background: 'var(--banner-background)',
        borderColor: 'var(--primary-border)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          
          {/* Left Text */}
          <div className="max-w-2xl">
            <span className="inline-block text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-3">
              THE FREE PAGE
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-bold text-gray-950 tracking-tight leading-tight mb-3">
              Your portfolio. Free forever.
            </h2>
            <p className="text-gray-600 text-base sm:text-lg font-normal leading-relaxed">
              A public page for your work, your showreel and your brief inbox. ₹0. No card required.
            </p>
          </div>

          {/* Right Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
            <button
              onClick={onOpenJoin}
              className="theme-btn-primary font-medium px-5 sm:px-6 py-3 rounded-lg text-sm sm:text-[15px] transition-all active:scale-[0.98]"
            >
              Create your free page
            </button>

            <button
              onClick={onOpenPlans}
              className="bg-white hover:bg-gray-50 text-gray-900 border border-gray-300 font-medium px-5 sm:px-6 py-3 rounded-lg text-sm sm:text-[15px] transition-all shadow-sm active:scale-[0.98]"
            >
              Compare plans
            </button>
          </div>

        </div>
      </div>
    </section>
  );
}
