import React from 'react';
import LoopiazLogo from './LoopiazLogo';

export default function Footer({ onOpenJoin, onOpenPlans, onOpenSupport, onNavigate, onOpenPolicy }) {
  const goTab = (tab, anchorId = null) => {
    if (onNavigate) {
      onNavigate(tab, anchorId);
    }
  };
  return (
    <footer
      className="w-full border-t pt-16 pb-12"
      style={{
        background: 'var(--footer-background)',
        borderColor: 'var(--border-color)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Footer Navigation Columns */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 pb-12 border-b border-gray-100">
          
          <div className="col-span-2">
            <LoopiazLogo className="h-9 mb-4" />
            <p className="text-gray-600 text-sm max-w-sm mb-4 leading-relaxed">
              The professional ecosystem built for the people behind the frame. A home for your work, your showreel, and your next film crew.
            </p>
            <div className="flex items-center space-x-3 text-xs text-gray-500 font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>All 24 film departments supported</span>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 mb-4">
              Platform
            </h4>
            <ul className="space-y-2.5 text-sm text-gray-600">
              <li><button type="button" onClick={() => goTab('discover')} className="hover:text-black transition-colors text-left">Discover</button></li>
              <li><button type="button" onClick={() => goTab('filmiaz')} className="hover:text-black transition-colors text-left">Filmiaz Legends</button></li>
              <li><button type="button" onClick={() => goTab('find-crew')} className="hover:text-black transition-colors text-left">Find Crew</button></li>
              <li><button type="button" onClick={onOpenPlans} className="hover:text-black transition-colors text-left">Pricing</button></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 mb-4">
              Crafts
            </h4>
            <ul className="space-y-2.5 text-sm text-gray-600">
              <li><button type="button" onClick={() => goTab('home', 'departments')} className="hover:text-black transition-colors text-left">Actors &amp; Cast</button></li>
              <li><button type="button" onClick={() => goTab('home', 'departments')} className="hover:text-black transition-colors text-left">Cinematographers</button></li>
              <li><button type="button" onClick={() => goTab('home', 'departments')} className="hover:text-black transition-colors text-left">Sound Engineers</button></li>
              <li><button type="button" onClick={() => goTab('home', 'departments')} className="hover:text-black transition-colors text-left">Colorists &amp; Post</button></li>
              <li><button type="button" onClick={() => goTab('home', 'departments')} className="hover:text-black transition-colors text-left">Stunt Directors</button></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 mb-4">
              Join Free
            </h4>
            <ul className="space-y-2.5 text-sm text-gray-600">
              <li><button type="button" onClick={onOpenJoin} className="text-[var(--primary-text)] hover:underline font-medium text-left">Create your free page</button></li>
              <li><span className="text-xs text-gray-500">₹0 forever. No card required.</span></li>
              <li className="pt-2">
                <button
                  type="button"
                  onClick={() => onOpenSupport && onOpenSupport('General Enquiries')}
                  className="hover:text-[var(--primary-text)] transition-colors text-left font-medium text-gray-800"
                >
                  Help &amp; Support
                </button>
              </li>
              <li>
                <a href="mailto:supportloopiaz@zenvevet.com" className="text-xs text-[var(--primary-text)] hover:underline">
                  supportloopiaz@zenvevet.com
                </a>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar matching Screenshot 4 */}
        <div className="pt-8 flex flex-col lg:flex-row items-center justify-between text-xs sm:text-[13px] text-gray-500 gap-4 text-center lg:text-left">
          <p className="shrink-0">
            © 2026 Loopiaz
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('privacy-policy')}
              className="hover:text-gray-900 transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('data-security-policy')}
              className="hover:text-gray-900 transition-colors"
            >
              Data Security &amp; Protection Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('user-rights-policy')}
              className="hover:text-gray-900 transition-colors"
            >
              User Rights &amp; Consent Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('terms-and-conditions')}
              className="hover:text-gray-900 transition-colors"
            >
              Terms &amp; Conditions
            </button>
          </div>

          <p className="font-medium text-gray-600 shrink-0">
            Made for the people behind the frame.
          </p>
        </div>

      </div>
    </footer>
  );
}
