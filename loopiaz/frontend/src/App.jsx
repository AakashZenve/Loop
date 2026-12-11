import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import FreePageBanner from './components/FreePageBanner';
import DepartmentFilter from './components/DepartmentFilter';
import CrewSection from './components/CrewSection';
import CraftsCarousel from './components/CraftsCarousel';
import FilmiazSection from './components/FilmiazSection';
import Footer from './components/Footer';
import SupportGenieWidget from './components/SupportGenieWidget';
import { api, resolveMediaUrl } from './services/api';
import ErrorBoundary from './components/ErrorBoundary';

const DiscoverPage = lazy(() => import('./components/DiscoverPage'));
const CastingPage = lazy(() => import('./components/CastingPage'));
const FindCrewPage = lazy(() => import('./components/FindCrewPage'));
const FilmsPage = lazy(() => import('./components/FilmsPage'));
const PricingPage = lazy(() => import('./components/PricingPage'));
const SignInPage = lazy(() => import('./components/SignInPage'));
const MyStudioPage = lazy(() => import('./components/MyStudioPage'));
const ProductionWorkspacePage = lazy(() => import('./components/ProductionWorkspacePage'));
const SupportPage = lazy(() => import('./components/SupportPage'));
const AdminDashboardPage = lazy(() => import('./components/AdminDashboardPage'));
const PublicProfilePage = lazy(() => import('./components/PublicProfilePage'));
const JoinModal = lazy(() => import('./components/JoinModal'));
const PlansModal = lazy(() => import('./components/PlansModal'));
const CrewDetailModal = lazy(() => import('./components/CrewDetailModal'));
const PolicyDocumentPage = lazy(() => import('./components/PolicyDocumentPage'));
const PolicyModal = lazy(() => import('./components/PolicyModal'));
const ConsentUpdateModal = lazy(() => import('./components/ConsentUpdateModal'));
const UserPrivacyDashboard = lazy(() => import('./components/UserPrivacyDashboard'));

// Safe allowlist of recognized protected actions to prevent open redirect vulnerabilities
const ALLOWED_ACTIONS = ['post_job', 'create_page', 'join', 'production_workspace', 'add_film', 'pricing_plan', 'send_brief'];

const TAB_PATHS = {
  home: '/',
  discover: '/discover',
  filmiaz: '/filmiaz',
  casting: '/casting',
  'find-crew': '/find-crew',
  films: '/films',
  pricing: '/pricing',
  support: '/support',
  admin: '/admin',
  studio: '/studio',
  workspace: '/workspace',
  signin: '/signin',
  'privacy-policy': '/privacy-policy',
  'data-security-policy': '/data-security-policy',
  'user-rights-policy': '/user-rights-policy',
  'terms-and-conditions': '/terms-and-conditions',
  'privacy-settings': '/privacy-settings',
};

function parseAppRoute(pathname) {
  const rawPath = pathname || '/';
  const normalized = rawPath.toLowerCase().replace(/\/+$/, '') || '/';
  for (const [tab, path] of Object.entries(TAB_PATHS)) {
    if (normalized === path) {
      return { tab, profileSlug: null };
    }
  }
  const stripped = rawPath.replace(/^\/+|\/+$/g, '');
  const slugPart = stripped.startsWith('p/') ? stripped.slice(2) : stripped;
  try {
    const decoded = decodeURIComponent(slugPart).trim();
    if (decoded) {
      return { tab: 'profile', profileSlug: decoded };
    }
  } catch {
    if (slugPart.trim()) {
      return { tab: 'profile', profileSlug: slugPart.trim() };
    }
  }
  return { tab: 'home', profileSlug: null };
}

function normalizeCrewList(list) {
  const seenKeys = new Set();
  const out = [];
  for (const item of list || []) {
    if (!item) continue;
    const key = item.userId ? `u:${item.userId}` : `id:${item.id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    out.push({
      ...item,
      avatar: resolveMediaUrl(item.avatar || item.avatarUrl),
      avatarUrl: resolveMediaUrl(item.avatarUrl || item.avatar),
    });
  }
  return out;
}

export default function App() {
  const [activeTab, setActiveTabState] = useState(() => parseAppRoute(window.location.pathname).tab);
  const [profileSlug, setProfileSlug] = useState(() => parseAppRoute(window.location.pathname).profileSlug);
  const [profileMemberPreview, setProfileMemberPreview] = useState(null);
  const [previousTab, setPreviousTab] = useState('home');
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [crew, setCrew] = useState([]);
  const [selectedMember, setSelectedMember] = useState(null);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [plansModalOpen, setPlansModalOpen] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);

  const setActiveTab = useCallback((nextOrUpdater) => {
    setActiveTabState((prev) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
      if (next !== 'profile') {
        setProfileSlug(null);
        setProfileMemberPreview(null);
        if (typeof window !== 'undefined') {
          const targetPath = TAB_PATHS[next] || '/';
          if (window.location.pathname !== targetPath) {
            window.history.pushState({ tab: next }, '', targetPath);
          }
        }
      }
      return next;
    });
  }, []);

  const openProfilePage = useCallback((memberOrSlug) => {
    const isObj = memberOrSlug && typeof memberOrSlug === 'object';
    const slug = isObj
      ? (memberOrSlug.name || memberOrSlug.pageLink || String(memberOrSlug.id || '')).trim()
      : String(memberOrSlug || '').trim();
    if (!slug) return;

    setSelectedMember(null);
    setActiveTabState((prev) => {
      if (prev !== 'profile') {
        setPreviousTab(prev);
      }
      return 'profile';
    });
    setProfileMemberPreview(isObj ? memberOrSlug : null);
    setProfileSlug(slug);
    if (typeof window !== 'undefined') {
      const encodedPath = `/${encodeURIComponent(slug)}`;
      if (window.location.pathname !== encodedPath) {
        window.history.pushState({ tab: 'profile', profileSlug: slug }, '', encodedPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const route = parseAppRoute(window.location.pathname);
      setActiveTabState(route.tab);
      setProfileSlug(route.profileSlug);
      setProfileMemberPreview(null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Authentication state (hydrated exclusively from HttpOnly session cookie via /api/auth/me)
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [authRedirectAction, setAuthRedirectAction] = useState(null);
  const [returnProfileSlug, setReturnProfileSlug] = useState(null);
  const [openPostJobAfterAuth, setOpenPostJobAfterAuth] = useState(false);
  const [openAddFilmAfterAuth, setOpenAddFilmAfterAuth] = useState(false);
  const [supportCategory, setSupportCategory] = useState('Account Issues');
  const [accountDeletedNotice, setAccountDeletedNotice] = useState('');
  const [activePolicies, setActivePolicies] = useState({});
  const [policyModalKey, setPolicyModalKey] = useState('');
  const [consentPromptDismissed, setConsentPromptDismissed] = useState(false);

  // Load initial data and verify backend health and auth
  useEffect(() => {
    async function loadData() {
      const [isHealthy, policiesRes] = await Promise.all([
        api.checkHealth(),
        api.getCurrentPolicies(),
      ]);
      setBackendConnected(isHealthy);
      if (policiesRes?.policies) {
        setActivePolicies(policiesRes.policies);
      }

      const validatedUser = await api.getCurrentUser();
      setCurrentUser(validatedUser);
      setAuthChecked(true);

      const crewList = await api.getCrew({ page: 0, size: 100 });
      setCrew(normalizeCrewList(crewList));
    }
    loadData();

    const handleAuthExpired = () => {
      setCurrentUser(null);
      setActiveTab((prev) => {
        if (prev === 'studio' || prev === 'workspace') {
          setAuthRedirectAction(prev === 'workspace' ? 'production_workspace' : 'join');
          setPreviousTab('discover');
          return 'signin';
        }
        return prev;
      });
    };
    window.addEventListener('loopiaz:auth-expired', handleAuthExpired);

    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const isHealthy = await api.checkHealth();
      setBackendConnected(isHealthy);
    }, 60000);

    return () => {
      window.removeEventListener('loopiaz:auth-expired', handleAuthExpired);
      clearInterval(interval);
    };
  }, []);

  /**
   * REUSABLE AUTHENTICATION GUARD
   */
  const authGuard = useCallback((actionKey, callback) => {
    const safeAction = ALLOWED_ACTIONS.includes(actionKey) ? actionKey : 'join';

    if (currentUser) {
      if (currentUser.consentRequired) {
        setConsentPromptDismissed(false);
        return;
      }
      if (callback) callback();
    } else {
      setAuthRedirectAction(safeAction);
      setPreviousTab(activeTab);
      setActiveTab('signin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentUser, activeTab]);

  /**
   * Handles "Create your free page" clicks across the site without creating duplicate accounts/pages.
   */
  const handleCreateFreePageAction = useCallback(() => {
    authGuard('create_page', () => {
      if (currentUser?.hasFreePage) {
        setActiveTab('studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setJoinModalOpen(true);
      }
    });
  }, [authGuard, currentUser]);

  /**
   * Post-Login Redirect Handler
   */
  const handleLoginSuccess = (user, completedAction) => {
    setCurrentUser(user);
    const target = completedAction || authRedirectAction;

    setOpenPostJobAfterAuth(false);
    setOpenAddFilmAfterAuth(false);

    if (target === 'post_job') {
      setActiveTab('casting');
      setOpenPostJobAfterAuth(true);
    } else if (target === 'production_workspace') {
      setActiveTab('workspace');
    } else if (target === 'add_film') {
      setActiveTab('films');
      setOpenAddFilmAfterAuth(true);
    } else if (target === 'pricing_plan') {
      setActiveTab('pricing');
    } else if (target === 'send_brief' && returnProfileSlug) {
      const slugToOpen = returnProfileSlug;
      setReturnProfileSlug(null);
      openProfilePage(slugToOpen);
      setAuthRedirectAction(null);
      return;
    } else if (target === 'create_page') {
      if (user?.hasFreePage) {
        setActiveTab('studio');
      } else {
        setActiveTab('studio');
        setJoinModalOpen(true);
      }
    } else {
      setActiveTab('studio');
    }

    setAuthRedirectAction(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = async () => {
    await api.logout();
    setCurrentUser(null);
    setJoinModalOpen(false);
    if (activeTab === 'signin' || activeTab === 'studio' || activeTab === 'workspace' || activeTab === 'admin') {
      setActiveTab('discover');
    }
  };

  const handleAccountDeleted = (deletedUserId) => {
    setCurrentUser(null);
    setJoinModalOpen(false);
    if (deletedUserId) {
      setCrew((prev) => prev.filter((item) => item.userId !== deletedUserId));
    }
    setAccountDeletedNotice('Your account and all associated profile data have been permanently deleted.');
    setActiveTab('discover');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSupport = (category = 'Account Issues') => {
    setSupportCategory(category || 'Account Issues');
    setActiveTab('support');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle department filter change
  const handleSelectDepartment = async (deptName) => {
    setSelectedDepartment(deptName);
    const filteredCrew = await api.getCrew({ department: deptName || undefined });
    setCrew(normalizeCrewList(filteredCrew));
  };

  // Handle creation of new free page (linked to existing authenticated user)
  const handleCreateProfile = async (newProfileData) => {
    const res = await api.createCrewMember(newProfileData);
    const createdMember = res?.crewMember || res;
    if (res?.user) {
      setCurrentUser(res.user);
    }
    if (createdMember) {
      setCrew((prev) => normalizeCrewList([createdMember, ...prev]));
    }
    return res;
  };

  const handleFooterNavigate = useCallback((tab, anchorId = null) => {
    setActiveTab(tab);
    if (anchorId) {
      setTimeout(() => {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [setActiveTab]);

  // Redirect unauthenticated users away from protected studio/workspace routes
  useEffect(() => {
    if (!authChecked || currentUser) return;
    if (activeTab === 'studio' || activeTab === 'workspace') {
      setAuthRedirectAction(activeTab === 'workspace' ? 'production_workspace' : 'join');
      setPreviousTab('discover');
      setActiveTab('signin');
    }
  }, [authChecked, currentUser, activeTab, setActiveTab]);

  const handleOpenPlans = () => {
    setActiveTab('pricing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="loopiaz-themed-app min-h-screen flex flex-col font-sans text-[var(--text-color)] selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)] antialiased">

      {/* 1. Header Navigation Bar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenJoin={() => {
          if (currentUser) {
            setActiveTab('studio');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            authGuard('join', () => setActiveTab('studio'));
          }
        }}
        onOpenPlans={handleOpenPlans}
        backendConnected={backendConnected}
        currentUser={currentUser}
        onSignOut={handleSignOut}
      />

      {/* Main Content */}
      <main id="main-content" className="flex-1 w-full">
        {accountDeletedNotice && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium flex items-center justify-between gap-3">
              <span>{accountDeletedNotice}</span>
              <button type="button" onClick={() => setAccountDeletedNotice('')} className="text-emerald-700 hover:text-emerald-900 font-bold text-xs">✕</button>
            </div>
          </div>
        )}
        <ErrorBoundary>
        <Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-white/60 text-sm">Loading...</div>}>
        {activeTab === 'signin' ? (
          <SignInPage
            targetAction={authRedirectAction || 'join'}
            activePolicies={activePolicies}
            onCancel={() => {
              if (previousTab === 'profile' && returnProfileSlug) {
                const slugToOpen = returnProfileSlug;
                setReturnProfileSlug(null);
                openProfilePage(slugToOpen);
              } else {
                setActiveTab(previousTab !== 'signin' && previousTab !== 'profile' ? previousTab : 'discover');
              }
              setAuthRedirectAction(null);
            }}
            onLoginSuccess={handleLoginSuccess}
            onOpenSupport={handleOpenSupport}
          />
        ) : activeTab === 'studio' ? (
          <MyStudioPage
            currentUser={currentUser}
            onAuthExpired={async () => {
              await api.logout();
              setCurrentUser(null);
              setAuthRedirectAction('join');
              setPreviousTab('discover');
              setActiveTab('signin');
            }}
            onAccountDeleted={handleAccountDeleted}
            onUserUpdated={(updatedUser) => {
              if (updatedUser) {
                setCurrentUser(updatedUser);
              }
            }}
            onSaveProfile={({ profile, user, crewMember }) => {
              if (user) {
                setCurrentUser(user);
              }
              setCrew((prev) => {
                if (!profile?.publishInDiscover) {
                  return prev.filter((item) => item.userId !== user?.id);
                }
                if (!crewMember) return prev;
                return normalizeCrewList([crewMember, ...prev]);
              });
            }}
            onOpenProductionWorkspace={() => {
              setActiveTab('workspace');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenSupport={handleOpenSupport}
            onOpenPolicy={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onAccountClosed={() => {
              setCurrentUser(null);
              setActiveTab('home');
            }}
          />
        ) : activeTab === 'privacy-policy' ? (
          <PolicyDocumentPage
            docKey="PRIVACY_POLICY"
            activePolicies={activePolicies}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => setActiveTab('home')}
          />
        ) : activeTab === 'data-security-policy' ? (
          <PolicyDocumentPage
            docKey="DATA_SECURITY_POLICY"
            activePolicies={activePolicies}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => setActiveTab('home')}
          />
        ) : activeTab === 'user-rights-policy' ? (
          <PolicyDocumentPage
            docKey="USER_RIGHTS_POLICY"
            activePolicies={activePolicies}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => setActiveTab('home')}
          />
        ) : activeTab === 'terms-and-conditions' ? (
          <PolicyDocumentPage
            docKey="TERMS_AND_CONDITIONS"
            activePolicies={activePolicies}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => setActiveTab('home')}
          />
        ) : activeTab === 'privacy-settings' ? (
          <div className="w-full bg-white text-gray-900 min-h-[calc(100vh-80px)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-20">
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight mb-8">
                Privacy &amp; Consent Settings
              </h1>
              <UserPrivacyDashboard
                currentUser={currentUser}
                onOpenPolicy={(tab) => {
                  setActiveTab(tab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenSupport={handleOpenSupport}
                onUserUpdated={(updatedUser) => {
                  if (updatedUser) setCurrentUser(updatedUser);
                }}
                onAccountClosed={() => {
                  setCurrentUser(null);
                  setActiveTab('home');
                }}
              />
            </div>
          </div>
        ) : activeTab === 'workspace' ? (
          <ProductionWorkspacePage
            currentUser={currentUser}
            crew={crew}
            onUserUpdated={(updatedUser) => {
              if (updatedUser) setCurrentUser(updatedUser);
            }}
            onSaveProfile={({ profile, user, crewMember }) => {
              if (user) setCurrentUser(user);
              setCrew((prev) => {
                if (!profile?.publishInDiscover) {
                  return prev.filter((item) => item.userId !== user?.id);
                }
                if (!crewMember) return prev;
                return normalizeCrewList([crewMember, ...prev]);
              });
            }}
            onOpenCreatorStudio={() => {
              setActiveTab('studio');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenSupport={handleOpenSupport}
            onOpenPlans={handleOpenPlans}
            onOpenFilms={() => {
              setActiveTab('films');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeTab === 'support' ? (
          <SupportPage
            currentUser={currentUser}
            initialCategory={supportCategory}
            onRequireSignIn={() => authGuard('join', () => setActiveTab('support'))}
            onOpenAdminDashboard={() => {
              setActiveTab('admin');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeTab === 'admin' ? (
          <AdminDashboardPage currentUser={currentUser} />
        ) : activeTab === 'profile' ? (
          <PublicProfilePage
            profileSlug={profileSlug}
            initialMember={profileMemberPreview}
            currentUser={currentUser}
            onBack={() => setActiveTab(previousTab && previousTab !== 'profile' && previousTab !== 'signin' ? previousTab : 'discover')}
            onOpenDiscover={() => setActiveTab('discover')}
            onRequireAuth={() => {
              setReturnProfileSlug(profileSlug);
              authGuard('send_brief', () => openProfilePage(profileSlug));
            }}
          />
        ) : activeTab === 'discover' ? (
          <DiscoverPage
            crew={crew}
            onSelectMember={(member) => openProfilePage(member)}
            onMeetFilmiaz={() => setActiveTab('filmiaz')}
          />
        ) : activeTab === 'filmiaz' ? (
          <FilmiazSection
            onSelectLegend={(legend) => openProfilePage(legend)}
            onNavigateDiscover={() => setActiveTab('discover')}
            registeredMembers={crew}
            isHome={false}
          />
        ) : activeTab === 'casting' ? (
          <CastingPage
            currentUser={currentUser}
            onRequireAuth={authGuard}
            initialOpenPostJob={openPostJobAfterAuth}
            onOpenJoin={() => authGuard('post_job', () => setOpenPostJobAfterAuth(true))}
            onOpenPlans={() => setPlansModalOpen(true)}
            onOpenProductionWorkspace={() => {
              authGuard('production_workspace', () => {
                setActiveTab('workspace');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              });
            }}
          />
        ) : activeTab === 'find-crew' ? (
          <FindCrewPage
            crew={crew}
            currentUser={currentUser}
            onSelectMember={(member) => openProfilePage(member)}
            onOpenJoin={handleCreateFreePageAction}
          />
        ) : activeTab === 'films' ? (
          <FilmsPage
            currentUser={currentUser}
            onRequireAuth={authGuard}
            initialOpenAddFilm={openAddFilmAfterAuth}
            onOpenJoin={() => authGuard('add_film', () => setOpenAddFilmAfterAuth(true))}
          />
        ) : activeTab === 'pricing' ? (
          <PricingPage
            currentUser={currentUser}
            onRequireAuth={authGuard}
            onOpenJoin={handleCreateFreePageAction}
            onOpenStudio={() => {
              setActiveTab('studio');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenWorkspace={() => {
              setActiveTab('workspace');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
          <>
            <HeroSection
              onOpenJoin={handleCreateFreePageAction}
              onFindCrewClick={() => {
                const el = document.getElementById('departments');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            <CraftsCarousel
              onSelectCraft={(craft) => {
                handleSelectDepartment(craft.title);
                const el = document.getElementById('departments');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            <FreePageBanner
              onOpenJoin={handleCreateFreePageAction}
              onOpenPlans={handleOpenPlans}
            />

            <DepartmentFilter
              selectedDepartment={selectedDepartment}
              onSelectDepartment={handleSelectDepartment}
            />

            <CrewSection
              crew={crew}
              selectedDepartment={selectedDepartment}
              onSelectMember={(member) => openProfilePage(member)}
              onBrowseAll={() => setActiveTab('discover')}
            />

            <FilmiazSection
              onSelectLegend={(legend) => openProfilePage(legend)}
              onNavigateDiscover={() => setActiveTab('discover')}
              onNavigateFilmiaz={() => {
                setActiveTab('filmiaz');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              registeredMembers={crew}
              isHome={true}
            />
          </>
        )}
        </Suspense>
        </ErrorBoundary>
      </main>

      {/* Footer */}
      {activeTab !== 'signin' && (
        <Footer
          onOpenJoin={handleCreateFreePageAction}
          onOpenPlans={handleOpenPlans}
          onOpenSupport={handleOpenSupport}
          onNavigate={handleFooterNavigate}
          onOpenPolicy={(tab) => {
            setActiveTab(tab);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* Modals */}
      <Suspense fallback={null}>
        <JoinModal
        isOpen={joinModalOpen}
        currentUser={currentUser}
        onClose={() => setJoinModalOpen(false)}
        onOpenStudio={() => {
          setJoinModalOpen(false);
          setActiveTab('studio');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onCreated={handleCreateProfile}
      />

      <PlansModal
        isOpen={plansModalOpen}
        onClose={() => setPlansModalOpen(false)}
        onSelectPlan={(planCode) => {
          if (planCode && planCode !== 'FREE_PAGE') {
            setActiveTab('pricing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            handleCreateFreePageAction();
          }
        }}
      />

      <CrewDetailModal
        member={selectedMember}
        currentUser={currentUser}
        onRequireAuth={authGuard}
        onClose={() => setSelectedMember(null)}
      />

      <ConsentUpdateModal
        isOpen={Boolean(currentUser?.consentRequired) && !consentPromptDismissed}
        currentUser={currentUser}
        activePolicies={activePolicies}
        onOpenPolicy={(key) => setPolicyModalKey(key)}
        onConsentAccepted={(updatedUser) => {
          setCurrentUser(updatedUser);
          if (!updatedUser?.consentRequired) {
            setConsentPromptDismissed(false);
          }
        }}
        onAccountClosed={() => {
          setCurrentUser(null);
          setConsentPromptDismissed(false);
          setActiveTab('home');
        }}
        onOpenPrivacyDashboard={() => {
          setConsentPromptDismissed(true);
          setActiveTab('privacy-settings');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onDismissRestricted={() => setConsentPromptDismissed(true)}
      />

      <PolicyModal
        isOpen={Boolean(policyModalKey)}
        docKey={policyModalKey || 'PRIVACY_POLICY'}
        activePolicies={activePolicies}
        onClose={() => setPolicyModalKey('')}
      />
      </Suspense>

      <SupportGenieWidget
        currentUser={currentUser}
        activeTab={activeTab}
        onOpenSupport={handleOpenSupport}
        onNavigate={handleFooterNavigate}
        onOpenJoin={handleCreateFreePageAction}
      />

    </div>
  );
}
