import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api, resolveMediaUrl } from '../services/api';
import { toSafeHttpUrl } from '../utils/urlSecurity';
import BriefConversationSection from './BriefConversationSection';
import MySubscriptionPanel from './MySubscriptionPanel';
import MyStudioPage from './MyStudioPage';

const SECONDARY_ROLE_CATEGORIES = [
  {
    category: 'Production and producing',
    roles: [
      'Producer',
      'Executive producer',
      'Co-producer',
      'Associate producer',
      'Line producer',
      'Post production supervisor',
      'Production coordinator',
      'Production manager',
    ],
  },
  {
    category: 'Direction and writing',
    roles: [
      'Director',
      'Associate director',
      'Assistant director (1st AD)',
      'Second AD',
      'Screenwriter',
      'Script supervisor / continuity',
    ],
  },
  {
    category: 'Camera and lighting',
    roles: [
      'Cinematographer / DP',
      'Camera operator',
      'First AC',
      'Second AC',
      'Gaffer',
      'Key grip',
      'Drone operator',
      'Colorist',
    ],
  },
  {
    category: 'Sound and music',
    roles: [
      'Sound designer',
      'Sound recordist / mixer',
      'Boom operator',
      'Composer',
      'Foley artist',
    ],
  },
  {
    category: 'Art and visual effects',
    roles: [
      'Art director',
      'Production designer',
      'Costume designer',
      'Makeup & hair artist',
      'VFX supervisor',
      'VFX artist',
      'Editor',
    ],
  },
];

const EMPTY_PROJECT = {
  title: '',
  format: 'Feature film',
  status: 'Draft',
  logline: '',
  location: '',
  targetStartDate: '',
};

const EMPTY_CREDIT = {
  title: '',
  year: '2026',
  format: 'Feature film',
  role: 'Director',
  watchLink: '',
};

export default function ProductionWorkspacePage({
  currentUser,
  crew = [],
  onUserUpdated,
  onSaveProfile,
  onOpenCreatorStudio,
  onOpenSupport,
  initialSubTab = 'portfolio',
}) {
  const [activeSubTab, setActiveSubTab] = useState(initialSubTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [newProjectModal, setNewProjectModal] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [newProj, setNewProj] = useState(EMPTY_PROJECT);
  const [projectSaving, setProjectSaving] = useState(false);
  const [projectNotice, setProjectNotice] = useState('');
  const [projectError, setProjectError] = useState('');
  const [deleteProjectConfirmId, setDeleteProjectConfirmId] = useState(null);

  const [projects, setProjects] = useState([]);
  const [workspaceFilms, setWorkspaceFilms] = useState([]);
  const [newFilmModal, setNewFilmModal] = useState(false);
  const [editingCreditId, setEditingCreditId] = useState(null);
  const [newFilmData, setNewFilmData] = useState(EMPTY_CREDIT);
  const [creditSaving, setCreditSaving] = useState(false);

  const [collaborators, setCollaborators] = useState([]);
  const [collabName, setCollabName] = useState('');
  const [collabBio, setCollabBio] = useState('');

  // Crew Briefs state
  const [briefCreatorId, setBriefCreatorId] = useState('');
  const [briefCreatorName, setBriefCreatorName] = useState('');
  const [briefProject, setBriefProject] = useState('');
  const [briefProduction, setBriefProduction] = useState('');
  const [briefShootDates, setBriefShootDates] = useState('');
  const [briefLocation, setBriefLocation] = useState('');
  const [briefCompensation, setBriefCompensation] = useState('');
  const [briefDepartment, setBriefDepartment] = useState('Actor');
  const [briefDetails, setBriefDetails] = useState('');
  const [sentBriefs, setSentBriefs] = useState([]);
  const [receivedBriefs, setReceivedBriefs] = useState([]);
  const [briefNotification, setBriefNotification] = useState('');
  const [briefError, setBriefError] = useState('');
  const [briefSubmitting, setBriefSubmitting] = useState(false);
  const [editingBriefId, setEditingBriefId] = useState(null);
  const [editingBriefData, setEditingBriefData] = useState({ projectTitle: '', shootDates: '', location: '', compensation: '', details: '' });
  const [aiMatches, setAiMatches] = useState([]);
  const [updatingBriefStatusId, setUpdatingBriefStatusId] = useState(null);
  const briefPollInFlightRef = useRef(false);

  // Plans state
  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly' | 'threeMonths'
  const [planRequests, setPlanRequests] = useState([]);
  const [activePlans, setActivePlans] = useState({ creatorPlan: null, workspacePlan: null, setupPlan: null });
  const [entitlements, setEntitlements] = useState({});
  const [activatingPlanCode, setActivatingPlanCode] = useState('');
  const [paymentConfig, setPaymentConfig] = useState({ razorpayEnabled: false, freeBetaAllowed: false });
  const [planNotification, setPlanNotification] = useState('');
  const [planError, setPlanError] = useState('');

  // Portfolio Sub-Tab State (synced with backend StudioProfile, Gallery, and PortfolioItems)
  const [portfolioFullName, setPortfolioFullName] = useState(currentUser?.name || '');
  const [portfolioEmail, setPortfolioEmail] = useState(currentUser?.email || '');
  const [portfolioPhone, setPortfolioPhone] = useState(currentUser?.phone || '');
  const [portfolioPageLink, setPortfolioPageLink] = useState('');
  const [portfolioLocation, setPortfolioLocation] = useState('');
  const [portfolioLanguages, setPortfolioLanguages] = useState('');
  const [portfolioPhotoUrl, setPortfolioPhotoUrl] = useState(currentUser?.avatarUrl || '');
  const [portfolioShowreelUrl, setPortfolioShowreelUrl] = useState('');
  const [portfolioPrimaryRole, setPortfolioPrimaryRole] = useState('Actor');
  const [portfolioSecondaryRoles, setPortfolioSecondaryRoles] = useState([]);
  const [portfolioAboutYou, setPortfolioAboutYou] = useState('');
  const [portfolioCredits, setPortfolioCredits] = useState('');
  const [portfolioExperiences, setPortfolioExperiences] = useState([
    { id: 1, title: '', format: 'Feature film', role: '', year: '2026', watchLink: '' }
  ]);
  const [portfolioYoutubeInput, setPortfolioYoutubeInput] = useState('');
  const [portfolioYoutubeVideos, setPortfolioYoutubeVideos] = useState([]);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [galleryLimit, setGalleryLimit] = useState(5);
  const [galleryNotice, setGalleryNotice] = useState('');
  const [galleryError, setGalleryError] = useState('');
  const [portfolioItems, setPortfolioItems] = useState([]);
  const [workTitle, setWorkTitle] = useState('');
  const [workUrl, setWorkUrl] = useState('');
  const [workNotice, setWorkNotice] = useState('');
  const [workError, setWorkError] = useState('');
  const [portfolioInstagram, setPortfolioInstagram] = useState('');
  const [portfolioFacebook, setPortfolioFacebook] = useState('');
  const [portfolioLinkedin, setPortfolioLinkedin] = useState('');
  const [portfolioYoutube, setPortfolioYoutube] = useState('');
  const [portfolioImdb, setPortfolioImdb] = useState('');
  const [portfolioWebsite, setPortfolioWebsite] = useState('');
  const [portfolioAvailableForWork, setPortfolioAvailableForWork] = useState(true);
  const [portfolioPublishInDiscover, setPortfolioPublishInDiscover] = useState(false);
  const [portfolioConfirmedAge, setPortfolioConfirmedAge] = useState(false);
  const [portfolioSaveSuccess, setPortfolioSaveSuccess] = useState('');
  const [portfolioSaveError, setPortfolioSaveError] = useState('');
  const [portfolioSaving, setPortfolioSaving] = useState(false);
  const [isEditingPortfolio, setIsEditingPortfolio] = useState(false);
  const savedPortfolioSnapshotRef = useRef(null);

  const photoUploadRef = useRef(null);
  const workUploadRef = useRef(null);
  const galleryUploadRef = useRef(null);

  const hydrateProfile = useCallback((p) => {
    if (!p) return;
    savedPortfolioSnapshotRef.current = p;
    setPortfolioFullName(p.fullName ?? '');
    setPortfolioEmail(p.email ?? '');
    setPortfolioPhone(p.phone ?? '');
    setPortfolioPageLink(p.pageLink ?? '');
    setPortfolioLocation(p.location ?? '');
    setPortfolioLanguages(p.languages ?? '');
    setPortfolioPhotoUrl(p.photoUrl ?? '');
    setPortfolioShowreelUrl(p.showreelUrl ?? '');
    setPortfolioPrimaryRole(p.primaryRole || 'Actor');
    setPortfolioSecondaryRoles(Array.isArray(p.secondaryRoles) ? p.secondaryRoles : []);
    setPortfolioAboutYou(p.bio ?? p.aboutYou ?? '');
    setPortfolioCredits(p.credits ?? '');
    setPortfolioExperiences(
      Array.isArray(p.experiences) && p.experiences.length > 0
        ? p.experiences
        : [{ id: Date.now(), title: '', format: 'Feature film', role: '', year: '2026', watchLink: '' }]
    );
    setPortfolioYoutubeVideos(Array.isArray(p.youtubeVideos) ? p.youtubeVideos : []);
    setGalleryPhotos(Array.isArray(p.galleryPhotos) ? p.galleryPhotos : []);
    setPortfolioInstagram(p.instagram ?? '');
    setPortfolioFacebook(p.facebook ?? '');
    setPortfolioLinkedin(p.linkedin ?? '');
    setPortfolioYoutube(p.youtube ?? '');
    setPortfolioImdb(p.imdb ?? '');
    setPortfolioWebsite(p.website ?? '');
    setPortfolioAvailableForWork(p.availableForWork !== undefined ? p.availableForWork : true);
    setPortfolioPublishInDiscover(Boolean(p.publishInDiscover));
    setPortfolioConfirmedAge(Boolean(p.confirmedAge));
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [projRes, profileRes, portfolioRes, creditsRes, collabRes, briefsRes, plansRes, payCfg] = await Promise.all([
        api.getProjects().catch(() => ({ projects: [] })),
        api.getStudioProfile().catch(() => null),
        api.getPortfolioItems().catch(() => ({ items: [] })),
        api.getFilmCredits().catch(() => ({ credits: [] })),
        api.getCollaborators().catch(() => ({ collaborators: [] })),
        api.getBriefs().catch(() => ({ sent: [], received: [] })),
        api.getPlans().catch(() => ({ requests: [], activePlans: {}, galleryPhotoLimit: 5 })),
        api.getPaymentConfig().catch(() => null),
      ]);

      if (payCfg) setPaymentConfig(payCfg);
      setProjects(Array.isArray(projRes?.projects) ? projRes.projects : []);
      if (profileRes?.profile) hydrateProfile(profileRes.profile);
      if (profileRes?.galleryLimit) setGalleryLimit(profileRes.galleryLimit);
      setPortfolioItems(Array.isArray(portfolioRes?.items) ? portfolioRes.items : []);
      setWorkspaceFilms(Array.isArray(creditsRes?.credits) ? creditsRes.credits : []);
      setCollaborators(Array.isArray(collabRes?.collaborators) ? collabRes.collaborators : []);
      setSentBriefs(Array.isArray(briefsRes?.sent) ? briefsRes.sent : []);
      setReceivedBriefs(Array.isArray(briefsRes?.received) ? briefsRes.received : []);
      setPlanRequests(Array.isArray(plansRes?.requests) ? plansRes.requests : []);
      if (plansRes?.activePlans) setActivePlans(plansRes.activePlans);
      if (plansRes?.galleryPhotoLimit) setGalleryLimit(plansRes.galleryPhotoLimit);
      if (plansRes?.entitlements) setEntitlements(plansRes.entitlements);
    } catch {
      // handled per call
    }
  }, [currentUser, hydrateProfile]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const draftCount = projects.filter((p) => p.status === 'Draft').length;
  const crewSearchCount = projects.filter((p) => p.status === 'Crew search').length;
  const inProductionCount = projects.filter((p) => p.status === 'In production').length;
  const completedCount = projects.filter((p) => p.status === 'Completed').length;

  const filteredProjects = projects.filter((p) => {
    if (statusFilter !== 'All statuses' && p.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.title?.toLowerCase().includes(q) ||
        (p.logline && p.logline.toLowerCase().includes(q)) ||
        (p.location && p.location.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // ==================== PROJECTS CRUD ====================
  const openCreateProjectModal = () => {
    setEditingProjectId(null);
    setNewProj(EMPTY_PROJECT);
    setProjectError('');
    setNewProjectModal(true);
  };

  const openEditProjectModal = (proj) => {
    setEditingProjectId(proj.id);
    setNewProj({
      title: proj.title || '',
      format: proj.format || 'Feature film',
      status: proj.status || 'Draft',
      logline: proj.logline || '',
      location: proj.location || '',
      targetStartDate: proj.targetStartDate || '',
    });
    setProjectError('');
    setNewProjectModal(true);
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    if (!newProj.title.trim() || projectSaving) return;
    setProjectSaving(true);
    setProjectError('');
    try {
      if (editingProjectId) {
        const res = await api.updateProject(editingProjectId, newProj);
        const updated = res.project || res;
        setProjects((prev) => prev.map((p) => (p.id === editingProjectId ? updated : p)));
        setProjectNotice('Project updated and saved.');
      } else {
        const res = await api.createProject(newProj);
        const created = res.project || res;
        setProjects((prev) => [created, ...prev]);
        setProjectNotice('Project created and saved.');
      }
      setNewProjectModal(false);
      setEditingProjectId(null);
      setNewProj(EMPTY_PROJECT);
      setTimeout(() => setProjectNotice(''), 3500);
    } catch (err) {
      setProjectError(err.message || 'Unable to save project.');
    } finally {
      setProjectSaving(false);
    }
  };

  const handleDeleteProject = async (id) => {
    setProjectError('');
    try {
      await api.deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setDeleteProjectConfirmId(null);
      setProjectNotice('Project deleted.');
      setTimeout(() => setProjectNotice(''), 3000);
    } catch (err) {
      setProjectError(err.message || 'Unable to delete project.');
      setDeleteProjectConfirmId(null);
    }
  };

  // ==================== FILM CREDITS & COLLABORATORS ====================
  const openCreateCreditModal = () => {
    setEditingCreditId(null);
    setNewFilmData(EMPTY_CREDIT);
    setNewFilmModal(true);
  };

  const openEditCreditModal = (credit) => {
    setEditingCreditId(credit.id);
    setNewFilmData({
      title: credit.title || '',
      year: credit.releaseYear || credit.year || '2026',
      format: credit.format || 'Feature film',
      role: credit.role || 'Director',
      watchLink: credit.watchLink || '',
    });
    setNewFilmModal(true);
  };

  const handleSaveCredit = async (e) => {
    e.preventDefault();
    if (!newFilmData.title.trim() || creditSaving) return;
    setCreditSaving(true);
    try {
      if (editingCreditId) {
        const res = await api.updateFilmCredit(editingCreditId, newFilmData);
        const updated = res.credit || res;
        setWorkspaceFilms((prev) => prev.map((f) => (f.id === editingCreditId ? updated : f)));
      } else {
        const res = await api.createFilmCredit(newFilmData);
        const created = res.credit || res;
        setWorkspaceFilms((prev) => [created, ...prev]);
      }
      setNewFilmModal(false);
      setEditingCreditId(null);
      setNewFilmData(EMPTY_CREDIT);
    } finally {
      setCreditSaving(false);
    }
  };

  const handleDeleteCredit = async (id) => {
    if (!window.confirm('Are you sure you want to delete this film?')) return;
    try {
      await api.deleteFilmCredit(id);
      setWorkspaceFilms((prev) => prev.filter((f) => f.id !== id));
    } catch { }
  };

  const handleAddCollaborator = async (e) => {
    if (e) e.preventDefault();
    if (!collabName.trim()) return;
    try {
      const res = await api.addCollaborator({ name: collabName.trim(), bio: collabBio.trim() });
      if (res?.collaborator) {
        setCollaborators((prev) => [res.collaborator, ...prev]);
      }
      setCollabName('');
      setCollabBio('');
    } catch { }
  };

  const handleLinkPortfolio = async () => {
    const defaultName = portfolioFullName || currentUser?.name || 'Primary Portfolio';
    if (!collaborators.some((c) => c.name === defaultName)) {
      try {
        const res = await api.addCollaborator({ name: defaultName, bio: 'Primary Creator Portfolio (Linked)' });
        if (res?.collaborator) setCollaborators((prev) => [res.collaborator, ...prev]);
      } catch { }
    }
  };

  const handleDeleteCollaborator = async (id) => {
    try {
      await api.deleteCollaborator(id);
      setCollaborators((prev) => prev.filter((c) => c.id !== id));
    } catch { }
  };

  // ==================== CREW BRIEFS ====================
  const handleSendBrief = async (e) => {
    e.preventDefault();
    setBriefError('');
    const resolvedProject = briefProduction.trim() || briefProject.trim();
    if (!resolvedProject) {
      setBriefError('Please enter a project name or select an existing project.');
      return;
    }
    if (briefSubmitting) return;
    setBriefSubmitting(true);

    try {
      const selectedMember = crew.find((c) => String(c.id) === String(briefCreatorId));
      if (selectedMember && currentUser?.id && String(selectedMember.userId) === String(currentUser.id)) {
        setBriefError('You cannot send a project brief to yourself.');
        setBriefSubmitting(false);
        return;
      }
      const linkedProj = projects.find((p) => p.title === briefProject);
      const res = await api.sendBrief({
        recipientCrewMemberId: selectedMember ? selectedMember.id : null,
        recipientUserId: selectedMember?.userId || null,
        recipientName: selectedMember?.name || briefCreatorName.trim() || 'Selected Creator',
        projectId: linkedProj ? linkedProj.id : null,
        projectTitle: resolvedProject,
        shootDates: briefShootDates.trim(),
        location: briefLocation.trim(),
        compensation: briefCompensation.trim(),
        department: briefDepartment,
        details: briefDetails.trim(),
      });
      if (res?.brief) {
        setSentBriefs((prev) => [res.brief, ...prev]);
      }
      setBriefNotification(`Brief saved and sent for "${resolvedProject}"!`);
      setTimeout(() => setBriefNotification(''), 4000);
      setBriefCreatorId('');
      setBriefCreatorName('');
      setBriefProject('');
      setBriefProduction('');
      setBriefShootDates('');
      setBriefLocation('');
      setBriefCompensation('');
      setBriefDetails('');
    } catch (err) {
      setBriefError(err.message || 'Unable to send crew brief.');
    } finally {
      setBriefSubmitting(false);
    }
  };

  const handleSaveBriefEdit = async (id) => {
    try {
      const res = await api.updateBrief(id, editingBriefData);
      const updated = res.brief || res;
      setSentBriefs((prev) => prev.map((b) => (b.id === id ? updated : b)));
      setEditingBriefId(null);
      setBriefNotification('Brief updated.');
      setTimeout(() => setBriefNotification(''), 3000);
    } catch (err) {
      setBriefError(err.message || 'Failed to update brief.');
    }
  };

  const handleDeleteBrief = async (id) => {
    try {
      await api.deleteBrief(id);
      setSentBriefs((prev) => prev.filter((b) => b.id !== id));
      setBriefNotification('Brief deleted.');
      setTimeout(() => setBriefNotification(''), 3000);
    } catch (err) {
      setBriefError(err.message || 'Failed to delete brief.');
    }
  };

  const syncBriefs = useCallback(async () => {
    if (!currentUser || briefPollInFlightRef.current) return;
    briefPollInFlightRef.current = true;
    try {
      const briefsRes = await api.getBriefs();
      const nextSent = Array.isArray(briefsRes?.sent) ? briefsRes.sent : [];
      const nextReceived = Array.isArray(briefsRes?.received) ? briefsRes.received : [];
      setSentBriefs((prev) => (JSON.stringify(prev) === JSON.stringify(nextSent) ? prev : nextSent));
      setReceivedBriefs((prev) => (JSON.stringify(prev) === JSON.stringify(nextReceived) ? prev : nextReceived));
    } catch {
      // Keep existing state on transient poll error
    } finally {
      briefPollInFlightRef.current = false;
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || activeSubTab !== 'briefs') return;
    syncBriefs();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      syncBriefs();
    }, 4000);
    return () => clearInterval(timer);
  }, [currentUser, activeSubTab, syncBriefs]);

  const handleBriefUpdated = useCallback((updated) => {
    if (!updated?.id) return;
    setReceivedBriefs((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setSentBriefs((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }, []);

  const handleUpdateReceivedStatus = async (id, status) => {
    if (updatingBriefStatusId === id) return;
    setUpdatingBriefStatusId(id);
    setBriefError('');
    try {
      const res = await api.updateBrief(id, { status });
      const updated = res.brief || res;
      handleBriefUpdated(updated);
      setBriefNotification(status === 'ACCEPTED' ? 'Brief accepted. You can now exchange replies below.' : `Brief marked as ${status}.`);
      setTimeout(() => setBriefNotification(''), 3000);
    } catch (err) {
      setBriefError(err?.message || 'Failed to update brief status.');
    } finally {
      setUpdatingBriefStatusId(null);
    }
  };

  const selectableCrew = crew.filter(
    (c) =>
      (!currentUser?.id || String(c.userId) !== String(currentUser.id)) &&
      (!currentUser?.email || !c.email || c.email.toLowerCase() !== currentUser.email.toLowerCase())
  );

  const handleMatchCrewSuggestions = () => {
    const dept = briefDepartment.toLowerCase();
    const matches = selectableCrew.filter((m) =>
      (m.department && m.department.toLowerCase().includes(dept)) ||
      (m.role && m.role.toLowerCase().includes(dept))
    );
    setAiMatches(matches.length > 0 ? matches.slice(0, 4) : selectableCrew.slice(0, 4));
  };

  // ==================== PLANS ====================
  const handleActivatePlan = async (planCode, options = {}) => {
    setPlanError('');
    setPlanNotification('');
    setActivatingPlanCode(planCode);
    const planLabelMap = {
      FREE_PAGE: 'Free Page',
      CREATOR_PRO: 'Creator Pro',
      SETUP_SERVICE: 'Setup Service',
      PRODUCTION_WORKSPACE: 'Production Workspace',
    };
    try {
      const rawCycle = options.billingCycle || billingCycle;
      const normalizedCycle = rawCycle === '3months' ? 'threeMonths' : rawCycle;
      const res = await api.activatePlanWithCheckout({
        payload: {
          planCode,
          billingCycle: planCode === 'FREE_PAGE' ? 'forever' : normalizedCycle,
          renew: Boolean(options.renew),
          fullName: portfolioFullName || currentUser?.name,
          email: portfolioEmail || currentUser?.email,
          phone: portfolioPhone || currentUser?.phone || '',
        },
        planLabel: planLabelMap[planCode] || planCode,
        user: currentUser,
        paymentConfig,
      });
      setPlanRequests(Array.isArray(res?.requests) ? res.requests : []);
      if (res?.activePlans) setActivePlans(res.activePlans);
      if (res?.galleryPhotoLimit) setGalleryLimit(res.galleryPhotoLimit);
      if (res?.entitlements) setEntitlements(res.entitlements);
      setPlanNotification(res?.message || 'Plan updated.');
      setTimeout(() => setPlanNotification(''), 4000);
    } catch (err) {
      if (!err?.cancelled) {
        setPlanError(err.message || 'Unable to process plan request.');
      }
    } finally {
      setActivatingPlanCode('');
    }
  };

  const handleCancelPlan = async (id) => {
    setPlanError('');
    try {
      const res = await api.cancelPlanRequest(id);
      setPlanRequests(Array.isArray(res.requests) ? res.requests : []);
      if (res.activePlans) setActivePlans(res.activePlans);
      if (res.galleryPhotoLimit) setGalleryLimit(res.galleryPhotoLimit);
      setPlanNotification(res.message || 'Plan cancelled.');
      setTimeout(() => setPlanNotification(''), 3500);
    } catch (err) {
      setPlanError(err.message || 'Failed to cancel plan.');
    }
  };

  // ==================== PORTFOLIO UPLOADS & SAVE ====================
  const toggleSecondaryRole = (role) => {
    if (portfolioSecondaryRoles.includes(role)) {
      setPortfolioSecondaryRoles(portfolioSecondaryRoles.filter((r) => r !== role));
    } else {
      setPortfolioSecondaryRoles([...portfolioSecondaryRoles, role]);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPortfolioSaveError('');
    try {
      const res = await api.uploadProfilePhoto(file);
      if (res?.photoUrl) setPortfolioPhotoUrl(res.photoUrl);
      if (res?.user && onUserUpdated) onUserUpdated(res.user);
      setPortfolioSaveSuccess('Profile photo uploaded.');
      setTimeout(() => setPortfolioSaveSuccess(''), 3000);
    } catch (err) {
      setPortfolioSaveError(err.message || 'Failed to upload photo.');
    }
  };

  const handleWorkFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWorkError('');
    setWorkNotice('');
    try {
      const res = await api.uploadPortfolioWork(file, workTitle.trim() || file.name, '');
      if (res?.item) setPortfolioItems((prev) => [res.item, ...prev]);
      setWorkTitle('');
      setWorkNotice('Portfolio work uploaded and saved.');
    } catch (err) {
      setWorkError(err.message || 'Failed to upload portfolio file.');
    }
  };

  const handleAddWorkLink = async () => {
    setWorkError('');
    setWorkNotice('');
    if (!workTitle.trim() || !workUrl.trim()) {
      setWorkError('Enter both title and URL.');
      return;
    }
    try {
      const res = await api.addPortfolioUrl({ title: workTitle.trim(), externalUrl: workUrl.trim(), itemType: 'URL' });
      if (res?.item) setPortfolioItems((prev) => [res.item, ...prev]);
      setWorkTitle('');
      setWorkUrl('');
      setWorkNotice('Portfolio link saved.');
    } catch (err) {
      setWorkError(err.message || 'Failed to save link.');
    }
  };

  const handleDeleteWorkItem = async (id) => {
    try {
      await api.deletePortfolioItem(id);
      setPortfolioItems((prev) => prev.filter((it) => it.id !== id));
    } catch { }
  };

  const handleGalleryUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setGalleryError('');
    setGalleryNotice('');
    const remaining = galleryLimit - galleryPhotos.length;
    if (remaining <= 0) {
      setGalleryError(`Gallery limit (${galleryLimit}) reached.`);
      return;
    }
    try {
      let count = 0;
      for (const file of files.slice(0, remaining)) {
        const res = await api.uploadGalleryPhoto(file);
        if (Array.isArray(res.photos)) setGalleryPhotos(res.photos);
        if (res.limit) setGalleryLimit(res.limit);
        count += 1;
      }
      if (count > 0) setGalleryNotice(`${count} gallery photo(s) uploaded.`);
    } catch (err) {
      setGalleryError(err.message || 'Failed to upload gallery photo.');
    }
  };

  const handleDeleteGalleryPhoto = async (photoId) => {
    setGalleryError('');
    try {
      const res = await api.deleteGalleryPhoto(photoId);
      setGalleryPhotos(Array.isArray(res.photos) ? res.photos : []);
    } catch (err) {
      setGalleryError(err.message || 'Unable to delete photo.');
    }
  };

  const handleSavePortfolio = async (e) => {
    e.preventDefault();
    if (portfolioSaving) return;
    setPortfolioSaveError('');
    setPortfolioSaveSuccess('');

    if (!portfolioFullName.trim()) {
      setPortfolioSaveError('Full Name is required.');
      return;
    }

    setPortfolioSaving(true);

    try {
      const res = await api.updateStudioProfile({
        fullName: portfolioFullName.trim(),
        email: (portfolioEmail || currentUser?.email || '').trim(),
        phone: portfolioPhone.trim(),
        pageLink: portfolioPageLink.trim(),
        location: portfolioLocation.trim(),
        languages: portfolioLanguages.trim(),
        photoUrl: portfolioPhotoUrl.trim(),
        showreelUrl: portfolioShowreelUrl.trim(),
        primaryRole: portfolioPrimaryRole,
        secondaryRoles: portfolioSecondaryRoles,
        bio: portfolioAboutYou.trim(),
        aboutYou: portfolioAboutYou.trim(),
        credits: portfolioCredits.trim(),
        experiences: portfolioExperiences,
        youtubeVideos: portfolioYoutubeVideos,
        instagram: portfolioInstagram.trim(),
        facebook: portfolioFacebook.trim(),
        linkedin: portfolioLinkedin.trim(),
        youtube: portfolioYoutube.trim(),
        imdb: portfolioImdb.trim(),
        website: portfolioWebsite.trim(),
        availableForWork: portfolioAvailableForWork,
        publishInDiscover: portfolioPublishInDiscover,
        confirmedAge: portfolioConfirmedAge,
      });
      if (res?.profile) hydrateProfile(res.profile);
      if (onSaveProfile) {
        onSaveProfile({ profile: res.profile, user: res.user, crewMember: res.crewMember });
      }
      setIsEditingPortfolio(false);
      setPortfolioSaveSuccess('Your page changes have been saved to the database.');
      setTimeout(() => setPortfolioSaveSuccess(''), 4000);
    } catch (err) {
      setPortfolioSaveError(err.message || 'Failed to save profile.');
    } finally {
      setPortfolioSaving(false);
    }
  };

  const hasUnsavedPortfolioChanges = useCallback(() => {
    const p = savedPortfolioSnapshotRef.current;
    if (!isEditingPortfolio || !p) return false;
    return (
      portfolioFullName !== (p.fullName ?? '') ||
      portfolioEmail !== (p.email ?? '') ||
      portfolioPhone !== (p.phone ?? '') ||
      portfolioPageLink !== (p.pageLink ?? '') ||
      portfolioLocation !== (p.location ?? '') ||
      portfolioLanguages !== (p.languages ?? '') ||
      portfolioPhotoUrl !== (p.photoUrl ?? '') ||
      portfolioShowreelUrl !== (p.showreelUrl ?? '') ||
      portfolioPrimaryRole !== (p.primaryRole || 'Actor') ||
      JSON.stringify(portfolioSecondaryRoles) !== JSON.stringify(Array.isArray(p.secondaryRoles) ? p.secondaryRoles : []) ||
      portfolioAboutYou !== (p.bio ?? p.aboutYou ?? '') ||
      portfolioCredits !== (p.credits ?? '') ||
      JSON.stringify(portfolioYoutubeVideos) !== JSON.stringify(Array.isArray(p.youtubeVideos) ? p.youtubeVideos : []) ||
      portfolioInstagram !== (p.instagram ?? '') ||
      portfolioFacebook !== (p.facebook ?? '') ||
      portfolioLinkedin !== (p.linkedin ?? '') ||
      portfolioYoutube !== (p.youtube ?? '') ||
      portfolioImdb !== (p.imdb ?? '') ||
      portfolioWebsite !== (p.website ?? '') ||
      portfolioAvailableForWork !== (p.availableForWork !== undefined ? p.availableForWork : true) ||
      portfolioPublishInDiscover !== Boolean(p.publishInDiscover) ||
      portfolioConfirmedAge !== Boolean(p.confirmedAge)
    );
  }, [
    isEditingPortfolio, portfolioFullName, portfolioEmail, portfolioPhone,
    portfolioPageLink, portfolioLocation, portfolioLanguages, portfolioPhotoUrl,
    portfolioShowreelUrl, portfolioPrimaryRole, portfolioSecondaryRoles,
    portfolioAboutYou, portfolioCredits, portfolioYoutubeVideos,
    portfolioInstagram, portfolioFacebook, portfolioLinkedin, portfolioYoutube,
    portfolioImdb, portfolioWebsite, portfolioAvailableForWork,
    portfolioPublishInDiscover, portfolioConfirmedAge,
  ]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (hasUnsavedPortfolioChanges()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedPortfolioChanges]);

  const handleCancelPortfolioEdit = () => {
    if (hasUnsavedPortfolioChanges()) {
      if (!window.confirm('You have unsaved portfolio changes. Discard them?')) {
        return;
      }
    }
    if (savedPortfolioSnapshotRef.current) {
      hydrateProfile(savedPortfolioSnapshotRef.current);
    }
    setPortfolioSaveError('');
    setIsEditingPortfolio(false);
  };

  const activeCreatorPlanName = activePlans?.creatorPlan?.planName || 'Free Page';

  return (
    <div className="w-full bg-white text-gray-900 min-h-[calc(100vh-80px)] selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-24">

        {/* 1. Header & Creator Studio Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
              YOUR LOOPIAZ
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-gray-950 mb-2">
              Production Workspace
            </h1>
            <p className="text-gray-500 text-sm sm:text-base font-normal">
              Projects, people and your next production.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => onOpenSupport && onOpenSupport('Account Issues')}
              className="inline-flex items-center gap-2 border border-gray-300 rounded-lg px-4 py-2 text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors"
            >
              <span>Help &amp; Support</span>
            </button>
            <button
              type="button"
              onClick={onOpenCreatorStudio}
              className="inline-flex items-center gap-2 border border-gray-300 rounded-lg px-4 py-2 text-sm font-medium text-gray-800 bg-white hover:bg-gray-50 transition-colors shadow-xs active:scale-[0.98]"
            >
              <span>Creator Studio</span>
            </button>
          </div>
        </div>

        {/* 2. Stat Counters Row */}
        <div className="py-6 mb-8 grid grid-cols-3 gap-6 sm:gap-12 max-w-2xl">
          <div>
            <p className="text-xs sm:text-[13px] text-gray-500 font-normal mb-1">{activeCreatorPlanName}</p>
            <p className="text-2xl sm:text-3xl font-bold text-gray-950">{galleryPhotos.length} / {galleryLimit} photos</p>
          </div>
          <div>
            <p className="text-xs sm:text-[13px] text-gray-500 font-normal mb-1">New briefs</p>
            <p className="text-2xl sm:text-3xl font-bold text-gray-950">{receivedBriefs.length}</p>
          </div>
          <div>
            <p className="text-xs sm:text-[13px] text-gray-500 font-normal mb-1">Sent briefs</p>
            <p className="text-2xl sm:text-3xl font-bold text-gray-950">{sentBriefs.length}</p>
          </div>
        </div>

        {/* 3. Sub-tabs Navigation Bar */}
        <div className="bg-[var(--surface-muted)] w-full p-1 rounded-xl flex items-center gap-1 mb-10 overflow-x-auto border border-gray-200/50">
          {[
            { id: 'projects', label: 'Projects' },
            { id: 'portfolio', label: 'Portfolio' },
            { id: 'films', label: 'Films & credits' },
            { id: 'briefs', label: 'Crew briefs' },
            { id: 'plans', label: 'Plans' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (activeSubTab === 'portfolio' && tab.id !== 'portfolio' && hasUnsavedPortfolioChanges()) {
                  if (!window.confirm('You have unsaved portfolio changes. Discard them and switch tabs?')) {
                    return;
                  }
                  if (savedPortfolioSnapshotRef.current) {
                    hydrateProfile(savedPortfolioSnapshotRef.current);
                  }
                  setIsEditingPortfolio(false);
                }
                setActiveSubTab(tab.id);
              }}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all shrink-0 ${activeSubTab === tab.id
                  ? 'bg-white text-gray-950 font-semibold shadow-xs'
                  : 'text-gray-600 hover:text-black'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 4. PORTFOLIO SUB-TAB CONTENT */}
        {activeSubTab === 'portfolio' && (
          <MyStudioPage
            currentUser={currentUser}
            onUserUpdated={onUserUpdated}
            onSaveProfile={onSaveProfile}
            onOpenSupport={onOpenSupport}
            embeddedPortfolioOnly
          />
        )}
        {/* 5. FILMS & CREDITS SUB-TAB */}
        {activeSubTab === 'films' && (
          <div>
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight">Films &amp; linked credits</h2>
              <button type="button" onClick={openCreateCreditModal} className="theme-btn-primary text-white font-medium px-5 py-2.5 rounded-lg text-sm shadow-sm inline-flex items-center gap-1.5">
                <span className="text-base font-bold leading-none">+</span>
                <span>New film</span>
              </button>
            </div>

            {workspaceFilms.length === 0 ? (
              <div className="pt-4 pb-8">
                <p className="text-sm sm:text-base text-gray-600">No films added yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-8">
                {workspaceFilms.map((film) => (
                  <div key={film.id} className="p-5 rounded-2xl border border-gray-200 bg-white shadow-xs space-y-2 relative">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--primary-text)] uppercase tracking-wider block">
                          {film.format} · {film.releaseYear || film.year}
                        </span>
                        <h4 className="text-lg font-bold text-gray-950">{film.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCreditModal(film)}
                          title="Edit"
                          aria-label="Edit"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-gray-950 hover:bg-gray-100 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCredit(film.id)}
                          title="Delete"
                          aria-label="Delete"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-gray-600">Credit: <span className="font-medium text-gray-900">{film.role}</span></p>
                    {toSafeHttpUrl(film.watchLink) && (
                      <a href={toSafeHttpUrl(film.watchLink)} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-[var(--primary-text)] hover:underline pt-1">Watch film ↗</a>
                    )}
                  </div>
                ))}
              </div>
            )}

            <hr className="border-t border-gray-200 my-8" />

            <div className="space-y-4">
              <h3 className="text-xl sm:text-2xl font-bold text-gray-950">People</h3>
              <div>
                <button type="button" onClick={handleLinkPortfolio} className="px-4 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs sm:text-sm font-medium text-gray-800">
                  Link my portfolio
                </button>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <input type="text" value={collabName} onChange={(e) => setCollabName(e.target.value)} placeholder="Collaborator name" className="flex-1 px-4 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                <input type="text" value={collabBio} onChange={(e) => setCollabBio(e.target.value)} placeholder="Short biography" className="flex-[1.5] px-4 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                <button type="button" onClick={handleAddCollaborator} className="theme-btn-primary text-white font-medium px-5 py-2.5 rounded-lg text-sm shrink-0">
                  + Add person
                </button>
              </div>
              {collaborators.length > 0 && (
                <div className="pt-3 flex flex-wrap gap-2.5">
                  {collaborators.map((c) => (
                    <div key={c.id} className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-xs sm:text-sm">
                      <span className="font-semibold text-gray-900">{c.name}</span>
                      {c.bio && <span className="text-gray-500">· {c.bio}</span>}
                      <button type="button" onClick={() => handleDeleteCollaborator(c.id)} className="text-gray-400 hover:text-red-600 text-xs font-bold ml-1">✕</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 6. CREW BRIEFS SUB-TAB */}
        {activeSubTab === 'briefs' && (
          <div>
            {briefNotification && (
              <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-sm font-medium flex items-center justify-between">
                <span>{briefNotification}</span>
                <button type="button" onClick={() => setBriefNotification('')} className="text-xs font-bold">✕</button>
              </div>
            )}
            {briefError && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-medium flex items-center justify-between">
                <span>{briefError}</span>
                <button type="button" onClick={() => setBriefError('')} className="text-xs font-bold">✕</button>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight">New project brief</h2>
              <button type="button" onClick={handleMatchCrewSuggestions} className="inline-flex items-center gap-2 border border-gray-300 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium text-gray-800 bg-white hover:bg-gray-50">
                <span className="text-[var(--primary-text)]">✨</span>
                <span>Match crew</span>
              </button>
            </div>

            {aiMatches.length > 0 && (
              <div className="mb-6 p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-2">
                <p className="text-xs font-bold text-[var(--primary-text)] uppercase">Suggested Crew Matches</p>
                <div className="flex flex-wrap gap-2">
                  {aiMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setBriefCreatorId(String(m.id));
                        setBriefCreatorName(m.name);
                        setAiMatches([]);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-medium text-gray-900 hover:bg-blue-50"
                    >
                      {m.name} · {m.role} ({m.location || 'India'})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSendBrief} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Creator (from Loopiaz directory)</label>
                  <select
                    value={briefCreatorId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setBriefCreatorId(id);
                      const found = crew.find((c) => String(c.id) === id);
                      if (found) setBriefCreatorName(found.name);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white"
                  >
                    <option value="">Choose a published creator</option>
                    {selectableCrew.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name} · {member.role || member.department}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Or Recipient Name</label>
                  <input type="text" value={briefCreatorName} onChange={(e) => setBriefCreatorName(e.target.value)} placeholder="Creator name" className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">From project (optional)</label>
                <select
                  value={briefProject}
                  onChange={(e) => {
                    setBriefProject(e.target.value);
                    if (e.target.value && !briefProduction) setBriefProduction(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  <option value="">No linked project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.title}>{p.title} ({p.format})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Project / production *</label>
                  <input type="text" value={briefProduction} onChange={(e) => setBriefProduction(e.target.value)} placeholder="Production title" className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Shoot dates</label>
                  <input type="text" value={briefShootDates} onChange={(e) => setBriefShootDates(e.target.value)} placeholder="e.g. Jan 10 - Jan 25, 2027" className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Location</label>
                  <input type="text" value={briefLocation} onChange={(e) => setBriefLocation(e.target.value)} placeholder="e.g. Bengaluru" className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Compensation</label>
                  <input type="text" value={briefCompensation} onChange={(e) => setBriefCompensation(e.target.value)} placeholder="e.g. ₹25,000 / day" className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Department</label>
                <select value={briefDepartment} onChange={(e) => setBriefDepartment(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white">
                  <option value="Actor">Actor</option>
                  <option value="Director">Director</option>
                  <option value="Cinematographer">Cinematographer</option>
                  <option value="Editor">Editor</option>
                  <option value="Sound">Sound</option>
                  <option value="Screenwriting">Screenwriting</option>
                  <option value="Producer">Producer</option>
                  <option value="Gaffer">Gaffer</option>
                  <option value="Art director">Art director</option>
                  <option value="Costume designer">Costume designer</option>
                  <option value="Colorist">Colorist</option>
                  <option value="VFX artist">VFX artist</option>
                </select>
              </div>

              <div>
                <label className="block text-xs sm:text-sm text-gray-700 font-medium mb-1.5">Project details</label>
                <textarea rows="4" value={briefDetails} onChange={(e) => setBriefDetails(e.target.value)} placeholder="Role requirements, schedule, deliverables..." className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white" />
              </div>

              <div className="pt-1">
                <button type="submit" disabled={briefSubmitting} className="theme-btn-primary text-white font-medium px-6 py-2.5 rounded-lg text-sm shadow-sm disabled:opacity-60">
                  {briefSubmitting ? 'Sending...' : 'Send brief'}
                </button>
              </div>
            </form>

            {/* Sent briefs */}
            <div className="mt-12 space-y-3">
              <h3 className="text-xl sm:text-2xl font-bold text-gray-950">Sent briefs ({sentBriefs.length})</h3>
              {sentBriefs.length === 0 ? (
                <p className="text-sm text-gray-500">No briefs yet.</p>
              ) : (
                <div className="space-y-3">
                  {sentBriefs.map((b) => (
                    <BriefConversationSection
                      key={b.id}
                      brief={b}
                      currentUser={currentUser}
                      mode="sent"
                      isEditing={editingBriefId === b.id}
                      editingData={editingBriefData}
                      onEditingDataChange={setEditingBriefData}
                      onSaveEdit={handleSaveBriefEdit}
                      onCancelEdit={() => setEditingBriefId(null)}
                      onEditStart={(briefItem) => {
                        setEditingBriefId(briefItem.id);
                        setEditingBriefData({
                          projectTitle: briefItem.projectTitle || '',
                          shootDates: briefItem.shootDates || '',
                          location: briefItem.location || '',
                          compensation: briefItem.compensation || '',
                          details: briefItem.details || '',
                        });
                      }}
                      onDelete={handleDeleteBrief}
                      onBriefUpdated={handleBriefUpdated}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Received briefs */}
            <div className="mt-10 space-y-3 pb-8">
              <h3 className="text-xl sm:text-2xl font-bold text-gray-950">Received briefs ({receivedBriefs.length})</h3>
              {receivedBriefs.length === 0 ? (
                <p className="text-sm text-gray-500">No briefs yet.</p>
              ) : (
                <div className="space-y-3">
                  {receivedBriefs.map((b) => (
                    <BriefConversationSection
                      key={b.id}
                      brief={b}
                      currentUser={currentUser}
                      mode="received"
                      isUpdatingStatus={updatingBriefStatusId === b.id}
                      onAccept={(id) => handleUpdateReceivedStatus(id, 'ACCEPTED')}
                      onDecline={(id) => handleUpdateReceivedStatus(id, 'DECLINED')}
                      onBriefUpdated={handleBriefUpdated}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 7. PLANS SUB-TAB */}
        {activeSubTab === 'plans' && (
          <div>
            {planNotification && (
              <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-sm font-medium flex items-center justify-between">
                <span>{planNotification}</span>
                <button type="button" onClick={() => setPlanNotification('')} className="text-xs font-bold">✕</button>
              </div>
            )}
            {planError && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-medium flex items-center justify-between">
                <span>{planError}</span>
                <button type="button" onClick={() => setPlanError('')} className="text-xs font-bold">✕</button>
              </div>
            )}

            <div className="mb-8">
              <MySubscriptionPanel
                activePlans={activePlans}
                planRequests={planRequests}
                entitlements={entitlements}
                galleryLimit={galleryLimit}
                activatingPlanCode={activatingPlanCode}
                onActivatePlan={handleActivatePlan}
                onCancelPlan={handleCancelPlan}
                isWorkspaceView
              />
            </div>

            <div className="mb-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight mb-2">{activeCreatorPlanName}</h2>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-2xl sm:text-3xl font-bold text-gray-950">{activePlans?.creatorPlan?.price || '₹0'}</span>
                <span className="text-gray-600 text-sm sm:text-base">Current creator plan · {galleryLimit} gallery photos</span>
              </div>
              {activePlans?.workspacePlan && (
                <p className="text-xs text-[var(--primary-text)] font-semibold">
                  Active workspace plan: {activePlans.workspacePlan.planName} ({activePlans.workspacePlan.price})
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 mb-8">
              <button type="button" onClick={() => setBillingCycle('monthly')} className={`px-4 py-2 rounded-lg text-sm font-medium ${billingCycle === 'monthly' ? 'bg-[var(--primary-color)] text-white shadow-sm' : 'bg-white text-gray-700 border border-gray-300'}`}>
                Monthly
              </button>
              <button type="button" onClick={() => setBillingCycle('3months')} className={`px-4 py-2 rounded-lg text-sm font-medium ${billingCycle === '3months' ? 'bg-[var(--primary-color)] text-white shadow-sm' : 'bg-white text-gray-700 border border-gray-300'}`}>
                3 months
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-950 mb-3">Creator Pro</h3>
                  <div className="mb-1"><span className="text-3xl font-bold text-gray-950">{billingCycle === 'monthly' ? '₹99' : '₹199'}</span></div>
                  <p className="text-xs sm:text-sm text-gray-500 mb-6">{billingCycle === 'monthly' ? '1 month' : '3 months'}</p>
                </div>
                <button type="button" disabled={activePlans?.creatorPlan?.planCode === 'CREATOR_PRO'} onClick={() => handleActivatePlan('CREATOR_PRO')} className="w-full theme-btn-primary text-white font-medium py-2.5 rounded-lg text-sm disabled:opacity-50">
                  {activePlans?.creatorPlan?.planCode === 'CREATOR_PRO'
                    ? 'Currently Active'
                    : `Activate Plan (${billingCycle === 'monthly' ? '₹99' : '₹199'})`}
                </button>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-950 mb-3">Setup service</h3>
                  <div className="mb-1"><span className="text-3xl font-bold text-gray-950">{billingCycle === 'monthly' ? '₹999' : '₹199'}</span></div>
                  <p className="text-xs sm:text-sm text-gray-500 mb-6">{billingCycle === 'monthly' ? 'One-time setup' : '3 months'}</p>
                </div>
                <button type="button" onClick={() => handleActivatePlan('SETUP_SERVICE')} className="w-full bg-white hover:bg-gray-50 text-gray-900 border border-gray-300 font-medium py-2.5 rounded-lg text-sm">
                  {`Activate Plan (${billingCycle === 'monthly' ? '₹999' : '₹199'})`}
                </button>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-950 mb-3">Production workspace</h3>
                  <div className="mb-1"><span className="text-3xl font-bold text-gray-950">{billingCycle === 'monthly' ? '₹2,999' : '₹4,999'}</span></div>
                  <p className="text-xs sm:text-sm text-gray-500 mb-6">{billingCycle === 'monthly' ? '1 month' : '3 months'}</p>
                </div>
                <button type="button" disabled={activePlans?.workspacePlan?.planCode === 'PRODUCTION_WORKSPACE'} onClick={() => handleActivatePlan('PRODUCTION_WORKSPACE')} className="w-full theme-btn-primary text-white font-medium py-2.5 rounded-lg text-sm disabled:opacity-50">
                  {activePlans?.workspacePlan?.planCode === 'PRODUCTION_WORKSPACE'
                    ? 'Currently Active'
                    : `Activate Plan (${billingCycle === 'monthly' ? '₹2,999' : '₹4,999'})`}
                </button>
              </div>
            </div>

            <div className="space-y-3 pb-8 mt-10">
              <h3 className="text-xl sm:text-2xl font-bold text-gray-950">Your plan requests</h3>
              {planRequests.length === 0 ? (
                <p className="text-sm text-gray-500">No plan requests yet.</p>
              ) : (
                <div className="space-y-3">
                  {planRequests.map((req) => (
                    <div key={req.id} className="p-4 sm:p-5 rounded-xl border border-gray-200 bg-white shadow-xs flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-gray-950 text-base">{req.planName}</h4>
                        <p className="text-xs text-gray-500">{req.billingCycle} · {req.price}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${req.status === 'ACTIVE' || req.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : req.status === 'PENDING'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-gray-100 text-gray-600 border-gray-200'
                          }`}>
                          {req.status}
                        </span>
                        {(req.status === 'ACTIVE' || req.status === 'PENDING') && (
                          <button type="button" onClick={() => handleCancelPlan(req.id)} className="text-xs text-red-600 hover:underline font-medium">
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
        )}

        {/* 8. PROJECTS SUB-TAB */}
        {activeSubTab === 'projects' && (
          <div>
            <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">PRODUCTION DESK</p>

            <div className="flex items-center justify-between mb-8">
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-950 tracking-tight">Your projects</h2>
              <button type="button" onClick={openCreateProjectModal} className="theme-btn-primary text-white font-medium px-5 py-2.5 rounded-lg text-sm shadow-sm inline-flex items-center gap-1.5">
                <span>+</span>
                <span>New project</span>
              </button>
            </div>

            {projectNotice && (
              <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium flex items-center justify-between">
                <span>{projectNotice}</span>
                <button type="button" onClick={() => setProjectNotice('')} className="text-xs font-bold">✕</button>
              </div>
            )}
            {projectError && !newProjectModal && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium flex items-center justify-between">
                <span>{projectError}</span>
                <button type="button" onClick={() => setProjectError('')} className="text-xs font-bold">✕</button>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-4 mb-6 border-t border-gray-100">
              <div><p className="text-xs text-gray-500 mb-1">Draft</p><p className="text-2xl font-bold text-gray-950">{draftCount}</p></div>
              <div><p className="text-xs text-gray-500 mb-1">Crew search</p><p className="text-2xl font-bold text-gray-950">{crewSearchCount}</p></div>
              <div><p className="text-xs text-gray-500 mb-1">In production</p><p className="text-2xl font-bold text-gray-950">{inProductionCount}</p></div>
              <div><p className="text-xs text-gray-500 mb-1">Completed</p><p className="text-2xl font-bold text-gray-950">{completedCount}</p></div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 mb-12">
              <div className="relative flex-1">
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search projects" className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm bg-white" />
              </div>
              <div className="min-w-[160px]">
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white">
                  <option value="All statuses">All statuses</option>
                  <option value="Draft">Draft</option>
                  <option value="Crew search">Crew search</option>
                  <option value="In production">In production</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="py-20 sm:py-28 text-center border-t border-gray-100">
                <h3 className="text-xl sm:text-2xl font-normal text-gray-800 tracking-tight">Your first project starts here.</h3>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-12">
                {filteredProjects.map((proj) => (
                  <div key={proj.id} className="p-5 rounded-2xl border border-gray-200/90 hover:border-gray-300 bg-white hover:shadow-md transition-all space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--primary-text)] uppercase tracking-wider block">{proj.format}</span>
                        <h4 className="text-lg font-bold text-gray-950 mt-0.5">{proj.title}</h4>
                      </div>
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${proj.status === 'Draft' ? 'bg-gray-100 text-gray-700'
                          : proj.status === 'Crew search' ? 'bg-blue-50 text-[var(--primary-text)] border border-blue-100'
                            : proj.status === 'In production' ? 'bg-amber-50 text-amber-700 border border-amber-100'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}>
                        {proj.status}
                      </span>
                    </div>

                    {proj.logline && <p className="text-xs sm:text-sm text-gray-600 line-clamp-2 leading-relaxed">{proj.logline}</p>}

                    <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-500">
                      <span>{proj.location || 'Pan-India'}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditProjectModal(proj)}
                          title="Edit"
                          aria-label="Edit"
                          className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {deleteProjectConfirmId === proj.id ? (
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => handleDeleteProject(proj.id)} className="px-2 py-1 rounded bg-red-600 text-white font-medium">Confirm</button>
                            <button type="button" onClick={() => setDeleteProjectConfirmId(null)} className="px-2 py-1 rounded border border-gray-200 text-gray-600">Cancel</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteProjectConfirmId(proj.id)}
                            title="Delete"
                            aria-label="Delete"
                            className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL: New / Edit Project */}
      {newProjectModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider">PRODUCTION DESK</span>
                <h3 className="text-xl font-bold text-gray-950 mt-0.5">{editingProjectId ? 'Edit Project' : 'Start New Project'}</h3>
              </div>
              <button type="button" onClick={() => setNewProjectModal(false)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold">✕</button>
            </div>

            <form onSubmit={handleSaveProject} className="p-6 space-y-4">
              {projectError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{projectError}</div>}

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Project Title *</label>
                <input type="text" required value={newProj.title} onChange={(e) => setNewProj({ ...newProj, title: e.target.value })} placeholder="e.g. Kaadhal Solla Vandhen" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Format</label>
                  <select value={newProj.format} onChange={(e) => setNewProj({ ...newProj, format: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white">
                    <option value="Feature film">Feature film</option>
                    <option value="Short film">Short film</option>
                    <option value="Web series">Web series</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Music video">Music video</option>
                    <option value="Documentary">Documentary</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Status</label>
                  <select value={newProj.status} onChange={(e) => setNewProj({ ...newProj, status: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white">
                    <option value="Draft">Draft</option>
                    <option value="Crew search">Crew search</option>
                    <option value="In production">In production</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Shoot Location / Base</label>
                <input type="text" value={newProj.location} onChange={(e) => setNewProj({ ...newProj, location: e.target.value })} placeholder="e.g. Bengaluru, Chennai" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Logline / Synopsis</label>
                <textarea rows="3" value={newProj.logline} onChange={(e) => setNewProj({ ...newProj, logline: e.target.value })} placeholder="Brief overview..." className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setNewProjectModal(false)} className="px-4 py-2 rounded-xl border text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={projectSaving} className="px-5 py-2 rounded-xl theme-btn-primary text-white text-sm font-medium shadow-sm disabled:opacity-60">
                  {projectSaving ? 'Saving...' : editingProjectId ? 'Update Project' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New / Edit Film Credit */}
      {newFilmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider">FILMS &amp; CREDITS</span>
                <h3 className="text-xl font-bold text-gray-950 mt-0.5">{editingCreditId ? 'Edit Film Credit' : 'Add Film to Workspace'}</h3>
              </div>
              <button type="button" onClick={() => setNewFilmModal(false)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold">✕</button>
            </div>

            <form onSubmit={handleSaveCredit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Film / Project Title *</label>
                <input type="text" required value={newFilmData.title} onChange={(e) => setNewFilmData({ ...newFilmData, title: e.target.value })} placeholder="e.g. Echoes of the Valley" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Format</label>
                  <select value={newFilmData.format} onChange={(e) => setNewFilmData({ ...newFilmData, format: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white">
                    <option value="Feature film">Feature film</option>
                    <option value="Short film">Short film</option>
                    <option value="Web series">Web series</option>
                    <option value="Documentary">Documentary</option>
                    <option value="Music video">Music video</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Year</label>
                  <input type="text" value={newFilmData.year} onChange={(e) => setNewFilmData({ ...newFilmData, year: e.target.value })} placeholder="2026" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Your Role / Credit</label>
                <input type="text" value={newFilmData.role} onChange={(e) => setNewFilmData({ ...newFilmData, role: e.target.value })} placeholder="e.g. Director, Producer" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Link to watch (optional)</label>
                <input type="url" value={newFilmData.watchLink} onChange={(e) => setNewFilmData({ ...newFilmData, watchLink: e.target.value })} placeholder="https://..." className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm" />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setNewFilmModal(false)} className="px-4 py-2 rounded-xl border text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={creditSaving} className="px-5 py-2 rounded-xl theme-btn-primary text-white text-sm font-medium shadow-sm disabled:opacity-60">
                  {creditSaving ? 'Saving...' : editingCreditId ? 'Update Credit' : 'Save Credit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
