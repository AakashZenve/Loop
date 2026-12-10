import React from 'react';

export default function LoopiazLogo({ className = "h-8 sm:h-9" }) {
  return (
    <div className={`flex items-center select-none cursor-pointer ${className}`}>
      <img
        src="/assets/logo.webp"
        onError={(e) => {
          if (!e.currentTarget.dataset.tried1) {
            e.currentTarget.dataset.tried1 = "true";
            e.currentTarget.src = "./assets/logo.webp";
          } else if (!e.currentTarget.dataset.tried2) {
            e.currentTarget.dataset.tried2 = "true";
            e.currentTarget.src = "./public/assets/logo.webp";
          }
        }}
        alt="Loopiaz"
        className="h-full w-auto object-contain transition-transform duration-200 hover:scale-[1.02]"
      />
    </div>
  );
}
