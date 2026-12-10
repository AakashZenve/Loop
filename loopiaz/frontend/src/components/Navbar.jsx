import React, { useState, useEffect } from 'react';
import LoopiazLogo from './LoopiazLogo';
import { resolveMediaUrl } from '../services/api';

export default function Navbar({
  activeTab,
  setActiveTab,
  onOpenJoin,
  onOpenPlans,
  backendConnected,
  currentUser,
  onSignOut,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
    { id: 'discover', label: 'Discover' },
    { id: 'filmiaz', label: 'Filmiaz' },
    { id: 'casting', label: 'Casting' },
    { id: 'find-crew', label: 'Find crew' },
    { id: 'films', label: 'Films' },
    { id: 'pricing', label: 'Pricing' },
    { id: 'support', label: 'Support' },
  ];

  const handleNavClick = (id) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMobileMenuOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-shadow duration-200 border-b ${scrolled ? 'shadow-sm' : ''}`}
      style={{
        backgroundColor: 'var(--nav-background)',
        borderColor: scrolled ? 'var(--border-color)' : 'transparent',
        backdropFilter: 'var(--glass-blur)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">

          {/* Logo */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => { setActiveTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <LoopiazLogo className="h-10 sm:h-11" />

            {/* Backend connection indicator pill */}
            <div
              title={backendConnected ? "Spring Boot Backend (port 8080) is connected" : "Spring Boot Backend offline - live data unavailable"}
              className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${backendConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'}`}
            >
              <span className={`w-2 h-2 rounded-full ${backendConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`}></span>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-7 lg:space-x-8 text-[15px] font-normal text-[var(--text-color)]">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`transition-colors py-1 text-[15px] ${activeTab === item.id ? 'text-[var(--primary-text)] font-medium' : 'text-[var(--text-muted)] hover:text-[var(--heading-color)]'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* User Auth or Primary CTA */}
          <div className="hidden sm:flex items-center space-x-4">
            {currentUser ? (
              <div className="flex items-center gap-3">
                {currentUser.admin && (
                  <button
                    onClick={() => {
                      setActiveTab('admin');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`theme-btn-accent font-semibold px-3.5 py-2 rounded-lg text-[13px] transition-all ${
                      activeTab === 'admin' ? 'ring-2 ring-[var(--secondary-color)] ring-offset-2' : ''
                    }`}
                  >
                    Admin
                  </button>
                )}
                <button
                  onClick={() => {
                    setActiveTab('studio');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`theme-btn-primary font-medium px-5 py-2 rounded-lg text-[14px] transition-all active:scale-[0.98] ${
                    activeTab === 'studio' ? 'ring-2 ring-[var(--primary-color)] ring-offset-2' : ''
                  }`}
                >
                  My studio
                </button>
                <button
                  onClick={onSignOut}
                  className="text-[var(--heading-color)] hover:opacity-80 font-medium text-[14px] transition-colors"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenJoin}
                className="theme-btn-primary font-medium px-5 py-2.5 rounded-lg text-[14.5px] transition-all active:scale-[0.98]"
              >
                Join Loopiaz
              </button>
            )}
          </div>

          {/* Mobile hamburger */}
          <div className="flex sm:hidden items-center gap-2">
            {currentUser ? (
              <button
                onClick={onSignOut}
                className="bg-[var(--surface-muted)] text-[var(--text-color)] text-xs font-medium px-2.5 py-1.5 rounded-md"
              >
                Sign Out
              </button>
            ) : (
              <button
                onClick={onOpenJoin}
                className="theme-btn-primary text-xs font-medium px-3 py-1.5 rounded-md"
              >
                Join
              </button>
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-gray-600 hover:text-black focus:outline-none"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="sm:hidden border-b px-4 pt-2 pb-6 space-y-3"
          style={{
            background: 'var(--card-background)',
            borderColor: 'var(--border-color)',
            backdropFilter: 'var(--glass-blur)',
          }}
        >
          {currentUser && (
            <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
              {(currentUser.avatarUrl || currentUser.avatar) ? (
                <img
                  src={resolveMediaUrl(currentUser.avatarUrl || currentUser.avatar)}
                  alt={currentUser.name}
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
                  {(currentUser.name || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-gray-900">{currentUser.name}</p>
                <p className="text-xs text-gray-500">{currentUser.role || 'Member'}</p>
              </div>
            </div>
          )}
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className="block w-full text-left py-2 text-base font-medium text-gray-700 hover:text-black border-b border-gray-50"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2">
            {currentUser ? (
              <div className="space-y-2">
                {currentUser.admin && (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setActiveTab('admin');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full theme-btn-accent font-semibold py-2.5 rounded-lg text-center text-sm"
                  >
                    Admin Console
                  </button>
                )}
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActiveTab('studio');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full theme-btn-primary font-medium py-2.5 rounded-lg text-center text-sm"
                >
                  My studio
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full bg-[var(--surface-muted)] text-[var(--heading-color)] font-medium py-2.5 rounded-lg text-center text-sm"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenJoin();
                }}
                className="w-full theme-btn-primary font-medium py-3 rounded-lg text-center"
              >
                Join Loopiaz
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
