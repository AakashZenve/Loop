import React, { useState, useEffect } from 'react';

const craftImageModules = import.meta.glob('../assets/24 craft images/*.{png,jpg,jpeg,webp}', {
  eager: true,
  import: 'default',
});

export const CRAFTS_24_BACKGROUNDS = Object.entries(craftImageModules)
  .filter(([path]) => !path.includes('WhatsApp Image'))
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, image], idx) => ({
    id: idx + 1,
    craft: path.split('/').pop(),
    image,
  }));

export default function HeroSection({ onOpenJoin, onFindCrewClick }) {
  const [bgIndex, setBgIndex] = useState(0);

  // Preload first hero image immediately; defer remaining 23 to idle time
  useEffect(() => {
    if (CRAFTS_24_BACKGROUNDS.length === 0) return;
    const first = new Image();
    first.src = CRAFTS_24_BACKGROUNDS[0].image;

    const preloadRest = () => {
      CRAFTS_24_BACKGROUNDS.slice(1).forEach((craft) => {
        const img = new Image();
        img.src = craft.image;
      });
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preloadRest, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(preloadRest, 300);
    return () => clearTimeout(timer);
  }, []);

  // Automatic 1-second interval looping through all 24 crafts
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const interval = setInterval(() => {
      setBgIndex((prev) => (prev + 1) % CRAFTS_24_BACKGROUNDS.length);
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <section className="relative w-full min-h-[520px] sm:min-h-[580px] lg:min-h-[620px] bg-[#000000] text-white overflow-hidden flex flex-col justify-start select-none">
      {/* 24 Full-Screen Cinematic Background Images with smooth 1-second crossfade */}
      <div className="absolute inset-0 w-full h-full pointer-events-none overflow-hidden">
        {CRAFTS_24_BACKGROUNDS.map((item, idx) => {
          const isActive = idx === bgIndex;
          return (
            <div
              key={item.id}
              className={`absolute inset-0 bg-cover bg-center transition-opacity duration-700 ease-in-out ${isActive ? 'opacity-100' : 'opacity-0'
                }`}
              style={{
                backgroundImage: `url('${item.image}')`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
              aria-hidden="true"
            />
          );
        })}
      </div>

      {/* Clear View Cinematic Scrim: Crystal-clear imagery on right & center, smooth soft gradient on left for text readability */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 via-45% to-transparent pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />

      {/* Existing Hero Content - Positioned with crystal clear view */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-16 lg:pt-20 pb-16 sm:pb-20 lg:pb-24 w-full drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
        <div className="max-w-3xl">
          {/* Eyebrow: INDEPENDENT TALENT. ENDLESS POSSIBILITIES. */}
          <p className="text-[var(--secondary-color)] text-xs sm:text-[13px] font-bold tracking-widest uppercase mb-3 sm:mb-4">
            INDEPENDENT TALENT. ENDLESS POSSIBILITIES.
          </p>

          {/* Main Heading: Loopiaz. in white, Every role matters. in theme secondary accent */}
          <h1 className="text-4xl sm:text-6xl lg:text-[68px] font-bold tracking-tight leading-[1.05] mb-4">
            <span className="text-white block">Loopiaz.</span>
            <span className="text-[var(--secondary-color)] block">Every role matters.</span>
          </h1>

          {/* Description */}
          <p className="text-gray-200 text-base sm:text-lg lg:text-xl font-normal max-w-xl mb-8 sm:mb-9 leading-relaxed">
            A home for your work. A connection to your next crew.
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3.5 mb-5">
            <button
              onClick={onOpenJoin}
              className="theme-btn-secondary font-semibold px-6 sm:px-7 py-3 sm:py-3.5 rounded-xl text-sm sm:text-[15px] transition-all shadow-lg active:scale-[0.98]"
            >
              Create your free page
            </button>

            <button
              onClick={onFindCrewClick}
              className="bg-white hover:bg-gray-100 text-black font-medium px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl text-sm sm:text-[15px] transition-all flex items-center gap-2 shadow-sm active:scale-[0.98]"
            >
              <span className="text-[var(--primary-color)]">✨</span>
              <span>Find your crew</span>
            </button>
          </div>

          {/* Footer Subtext */}
          <p className="text-xs sm:text-sm text-gray-400 font-normal">
            ₹0 forever. No card required.
          </p>
        </div>
      </div>
    </section>
  );
}
