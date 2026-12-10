import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api, resolveMediaUrl } from '../services/api';
import { toSafeHttpUrl, validateImageUrl } from '../utils/urlSecurity';
import UserPrivacyDashboard from './UserPrivacyDashboard';
import BriefConversationSection from './BriefConversationSection';
import MySubscriptionPanel from './MySubscriptionPanel';
import ImageCropperModal from './ImageCropperModal';

const SECONDARY_ROLE_CATEGORIES = [
  {
    category: 'Production and producing',
    roles: [
      'Producer',
      'Executive producer',
      'Co-producer',
      'Associate producer',
      'Line producer',
      'Production manager',
      'Production coordinator',
      'Post production supervisor',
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

const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PORTFOLIO_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_PHOTO_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const ALLOWED_PORTFOLIO_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm', 'mov', 'pdf'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[0-9\s\-().]{7,20}$/;

function createEmptyExperience() {
  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    title: '',
    format: 'Feature film',
    role: '',
    year: '',
    watchLink: '',
  };
}

export default function MyStudioPage({
  currentUser,
  onSaveProfile,
  onUserUpdated,
  onAuthExpired,
  onAccountDeleted,
  onOpenProductionWorkspace,
  onOpenSupport,
  onOpenPolicy,
  onAccountClosed,
  embeddedPortfolioOnly = false,
}) {
  const [activeSubTab, setActiveSubTab] = useState('portfolio'); // 'portfolio' | 'films' | 'briefs' | 'plans'
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const savingLockRef = useRef(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saveError, setSaveError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Profile photo upload
  const photoInputRef = useRef(null);
  const uploadingPhotoLockRef = useRef(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoMode, setPhotoMode] = useState('device'); // 'device' | 'url'
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState('');
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoSuccess, setPhotoSuccess] = useState('');

  // Gallery photos (up to 5 on Free Page, 50 Pro, 250 Workspace)
  const galleryInputRef = useRef(null);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [galleryLimit, setGalleryLimit] = useState(5);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [galleryMode, setGalleryMode] = useState('device'); // 'device' | 'url'
  const [galleryUrlInput, setGalleryUrlInput] = useState('');
  const [galleryUploadProgress, setGalleryUploadProgress] = useState(null);
  const [galleryError, setGalleryError] = useState('');
  const [gallerySuccess, setGallerySuccess] = useState('');

  // Portfolio Work items (local file upload + URL option)
  const portfolioFileInputRef = useRef(null);
  const [portfolioItems, setPortfolioItems] = useState([]);
  const [workMode, setWorkMode] = useState('file'); // 'file' | 'url'
  const [workTitle, setWorkTitle] = useState('');
  const [workUrl, setWorkUrl] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [isUploadingWork, setIsUploadingWork] = useState(false);
  const [workError, setWorkError] = useState('');
  const [workSuccess, setWorkSuccess] = useState('');
  const [editingWorkId, setEditingWorkId] = useState(null);
  const [editingWorkData, setEditingWorkData] = useState({ title: '', description: '', externalUrl: '' });

  // Snapshot of last saved DB profile
  const [savedProfile, setSavedProfile] = useState(null);

  // Portfolio form state
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [pageLink, setPageLink] = useState('');
  const [location, setLocation] = useState(currentUser?.location || '');
  const [languages, setLanguages] = useState(currentUser?.languages || '');
  const [photoUrl, setPhotoUrl] = useState(currentUser?.avatarUrl || currentUser?.avatar || '');
  const [showreelUrl, setShowreelUrl] = useState('');
  const [primaryRole, setPrimaryRole] = useState(currentUser?.role || 'Actor');
  const [secondaryRoles, setSecondaryRoles] = useState([]);
  const [aboutYou, setAboutYou] = useState(currentUser?.bio || '');
  const [credits, setCredits] = useState('');
  const [experiences, setExperiences] = useState([createEmptyExperience()]);
  const [youtubeInput, setYoutubeInput] = useState('');
  const [youtubeVideos, setYoutubeVideos] = useState([]);

  // Social profiles
  const [instagram, setInstagram] = useState('');
  const [facebook, setFacebook] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [youtube, setYoutube] = useState('');
  const [imdb, setImdb] = useState('');
  const [website, setWebsite] = useState('');

  // Checkboxes
  const [availableForWork, setAvailableForWork] = useState(true);
  const [publishInDiscover, setPublishInDiscover] = useState(false);
  const [confirmedAge, setConfirmedAge] = useState(false);

  // Film credits & Collaborators state (persisted)
  const [studioFilms, setStudioFilms] = useState([]);
  const [newFilmModal, setNewFilmModal] = useState(false);
  const [editingCreditId, setEditingCreditId] = useState(null);
  const [newFilmData, setNewFilmData] = useState({
    title: '',
    format: 'Feature film',
    year: '2026',
    role: 'Director',
    watchLink: '',
  });
  const [creditError, setCreditError] = useState('');
  const [savingCredit, setSavingCredit] = useState(false);

  const [collaborators, setCollaborators] = useState([]);
  const [collabName, setCollabName] = useState('');
  const [collabBio, setCollabBio] = useState('');
  const [editingCollabId, setEditingCollabId] = useState(null);
  const [collabError, setCollabError] = useState('');
  const [collabNotice, setCollabNotice] = useState('');
  const [savingCollab, setSavingCollab] = useState(false);

  // Briefs state (persisted)
  const [receivedBriefs, setReceivedBriefs] = useState([]);
  const [sentBriefs, setSentBriefs] = useState([]);
  const [editingBriefId, setEditingBriefId] = useState(null);
  const [editingBriefData, setEditingBriefData] = useState({ projectTitle: '', shootDates: '', location: '', compensation: '', details: '' });
  const [briefNotice, setBriefNotice] = useState('');
  const [updatingBriefStatusId, setUpdatingBriefStatusId] = useState(null);
  const briefPollInFlightRef = useRef(false);

  // Plans state (persisted)
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [planRequests, setPlanRequests] = useState([]);
  const [activePlans, setActivePlans] = useState({ creatorPlan: null, workspacePlan: null, setupPlan: null });
  const [entitlements, setEntitlements] = useState({});
  const [activatingPlanCode, setActivatingPlanCode] = useState('');
  const [paymentConfig, setPaymentConfig] = useState({ razorpayEnabled: false, freeBetaAllowed: false });
  const [planNotice, setPlanNotice] = useState('');
  const [planError, setPlanError] = useState('');
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [editingPlanData, setEditingPlanData] = useState({ billingCycle: 'monthly', phone: '', portfolioLinks: '', notes: '' });

  // Permanent account deletion state
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteCurrentPassword, setDeleteCurrentPassword] = useState('');
  const [deleteMfaCode, setDeleteMfaCode] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');

  const hydrateFromProfile = useCallback((p) => {
    if (!p) return;
    setSavedProfile(p);
    setFullName(p.fullName ?? '');
    setEmail(p.email ?? '');
    setPhone(p.phone ?? '');
    setPageLink(p.pageLink ?? '');
    setLocation(p.location ?? '');
    setLanguages(p.languages ?? '');
    setPhotoUrl(p.photoUrl ?? '');
    setShowreelUrl(p.showreelUrl ?? '');
    setPrimaryRole(p.primaryRole || 'Actor');
    setSecondaryRoles(Array.isArray(p.secondaryRoles) ? p.secondaryRoles : []);
    setAboutYou(p.bio ?? p.aboutYou ?? '');
    setCredits(p.credits ?? '');
    setExperiences(
      Array.isArray(p.experiences) && p.experiences.length > 0
        ? p.experiences
        : [createEmptyExperience()]
    );
    setYoutubeVideos(Array.isArray(p.youtubeVideos) ? p.youtubeVideos : []);
    setGalleryPhotos(Array.isArray(p.galleryPhotos) ? p.galleryPhotos : []);
    setInstagram(p.instagram ?? '');
    setFacebook(p.facebook ?? '');
    setLinkedin(p.linkedin ?? '');
    setYoutube(p.youtube ?? '');
    setImdb(p.imdb ?? '');
    setWebsite(p.website ?? '');
    setAvailableForWork(p.availableForWork !== undefined ? p.availableForWork : true);
    setPublishInDiscover(Boolean(p.publishInDiscover));
    setConfirmedAge(Boolean(p.confirmedAge));
  }, []);

  const loadAllStudioData = useCallback(async () => {
    setIsLoadingProfile(true);
    setLoadError('');
    try {
      const [profileRes, portfolioRes, creditsRes, collabRes, briefsRes, plansRes, payCfg] = await Promise.all([
        api.getStudioProfile(),
        api.getPortfolioItems().catch(() => ({ items: [] })),
        api.getFilmCredits().catch(() => ({ credits: [] })),
        api.getCollaborators().catch(() => ({ collaborators: [] })),
        api.getBriefs().catch(() => ({ sent: [], received: [] })),
        api.getPlans().catch(() => ({ requests: [], activePlans: {}, galleryPhotoLimit: 5 })),
        api.getPaymentConfig().catch(() => null),
      ]);

      if (payCfg) setPaymentConfig(payCfg);
      if (profileRes?.profile) {
        hydrateFromProfile(profileRes.profile);
      }
      if (profileRes?.galleryLimit) {
        setGalleryLimit(profileRes.galleryLimit);
      }
      if (profileRes?.user && onUserUpdated) {
        onUserUpdated(profileRes.user);
      }
      setPortfolioItems(Array.isArray(portfolioRes?.items) ? portfolioRes.items : []);
      setStudioFilms(Array.isArray(creditsRes?.credits) ? creditsRes.credits : []);
      setCollaborators(Array.isArray(collabRes?.collaborators) ? collabRes.collaborators : []);
      setSentBriefs(Array.isArray(briefsRes?.sent) ? briefsRes.sent : []);
      setReceivedBriefs(Array.isArray(briefsRes?.received) ? briefsRes.received : []);
      setPlanRequests(Array.isArray(plansRes?.requests) ? plansRes.requests : []);
      if (plansRes?.activePlans) setActivePlans(plansRes.activePlans);
      if (plansRes?.galleryPhotoLimit) setGalleryLimit(plansRes.galleryPhotoLimit);
      if (plansRes?.entitlements) setEntitlements(plansRes.entitlements);
    } catch (err) {
      if (err.status === 401 && onAuthExpired) {
        onAuthExpired();
        return;
      }
      setLoadError(err.message || 'Unable to load your profile from the server.');
    } finally {
      setIsLoadingProfile(false);
    }
  }, [hydrateFromProfile, onUserUpdated, onAuthExpired]);

  useEffect(() => {
    loadAllStudioData();
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (pendingPhotoPreview) {
        URL.revokeObjectURL(pendingPhotoPreview);
      }
    };
  }, [pendingPhotoPreview]);

  const validateProfileForm = () => {
    const errors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.fullName = 'Full name must be between 2 and 100 characters.';
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (trimmedPhone && !PHONE_REGEX.test(trimmedPhone)) {
      errors.phone = 'Phone number must be 7–20 digits (may include +, spaces, or dashes).';
    }
    if (pageLink.trim() && !/^[a-zA-Z0-9_-]{2,120}$/.test(pageLink.trim())) {
      errors.pageLink = 'Page link may only contain letters, numbers, hyphens, and underscores.';
    }
    if (aboutYou.trim().length > 2000) {
      errors.aboutYou = 'Bio must be 2000 characters or fewer.';
    }
    if (credits.trim().length > 2000) {
      errors.credits = 'Credits must be 2000 characters or fewer.';
    }

    const urlChecks = [
      ['showreelUrl', showreelUrl, 'Showreel URL'],
      ['instagram', instagram, 'Instagram URL'],
      ['facebook', facebook, 'Facebook URL'],
      ['linkedin', linkedin, 'LinkedIn URL'],
      ['youtube', youtube, 'YouTube URL'],
      ['imdb', imdb, 'IMDb URL'],
      ['website', website, 'Website URL'],
    ];
    for (const [key, val, label] of urlChecks) {
      const trimmed = (val || '').trim();
      if (trimmed && !/^https?:\/\//i.test(trimmed)) {
        errors[key] = `${label} must start with http:// or https://.`;
      }
    }

    const trimmedPhoto = (photoUrl || '').trim();
    if (trimmedPhoto) {
      const photoErr = validateImageUrl(trimmedPhoto);
      if (photoErr) {
        errors.photoUrl = photoErr;
      }
    }

    setFieldErrors(errors);
    return errors;
  };

  const handleSecondaryRolesChange = (e) => {
    const selected = Array.from(e.target.selectedOptions, (option) => option.value);
    setSecondaryRoles(selected);
  };

  const handleAddExperience = () => {
    setExperiences((prev) => [...prev, createEmptyExperience()]);
  };

  const handleUpdateExperience = (id, field, value) => {
    setExperiences((prev) =>
      prev.map((exp) => (exp.id === id ? { ...exp, [field]: value } : exp))
    );
  };

  const handleRemoveExperience = (id) => {
    setExperiences((prev) => {
      const filtered = prev.filter((exp) => exp.id !== id);
      return filtered.length > 0 ? filtered : [createEmptyExperience()];
    });
  };

  const handleAddYoutubeVideo = () => {
    const trimmed = youtubeInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setSaveError('YouTube video link must start with http:// or https://.');
      return;
    }
    if (youtubeVideos.length >= 10) {
      setSaveError('You can add up to 10 YouTube videos.');
      return;
    }
    setSaveError('');
    setYoutubeVideos((prev) => [...prev, trimmed]);
    setYoutubeInput('');
  };

  const handleRemoveYoutubeVideo = (idx) => {
    setYoutubeVideos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCancelEdit = () => {
    if (savedProfile) {
      hydrateFromProfile(savedProfile);
    }
    setFieldErrors({});
    setSaveError('');
    setSaveSuccess('');
    setIsEditingProfile(false);
  };

  const handleSavePage = async (e) => {
    e.preventDefault();
    if (savingLockRef.current) return;

    setSaveSuccess('');
    setSaveError('');

    const errors = validateProfileForm();
    if (Object.keys(errors).length > 0) {
      setSaveError(Object.values(errors)[0]);
      return;
    }

    savingLockRef.current = true;
    setIsSaving(true);

    const payload = {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      pageLink: pageLink.trim(),
      location: location.trim(),
      languages: languages.trim(),
      photoUrl: photoUrl.trim(),
      showreelUrl: showreelUrl.trim(),
      primaryRole,
      secondaryRoles,
      bio: aboutYou.trim(),
      aboutYou: aboutYou.trim(),
      credits: credits.trim(),
      experiences,
      youtubeVideos,
      instagram: instagram.trim(),
      facebook: facebook.trim(),
      linkedin: linkedin.trim(),
      youtube: youtube.trim(),
      imdb: imdb.trim(),
      website: website.trim(),
      availableForWork,
      publishInDiscover,
      confirmedAge,
    };

    try {
      const response = await api.updateStudioProfile(payload);
      if (response?.profile) {
        hydrateFromProfile(response.profile);
      }
      if (onSaveProfile) {
        onSaveProfile({
          profile: response.profile,
          user: response.user,
          crewMember: response.crewMember,
        });
      }
      setFieldErrors({});
      setSaveSuccess('Your profile and experience details have been saved to the database.');
      setIsEditingProfile(false);
    } catch (err) {
      if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      setSaveError(err.message || 'Failed to save profile changes.');
    } finally {
      savingLockRef.current = false;
      setIsSaving(false);
    }
  };

  // Profile Photo handlers
  const handlePhotoFileSelected = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPhotoError('');
    setPhotoSuccess('');
    if (!file) return;

    const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
    const mime = (file.type || '').toLowerCase();
    if (!ALLOWED_PHOTO_EXTENSIONS.includes(ext) || (mime && !ALLOWED_PHOTO_TYPES.includes(mime))) {
      setPhotoError('Unsupported file format. Please choose a JPG, JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Image is too large. Maximum allowed size is 10 MB.');
      return;
    }
    if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
    setPendingPhotoFile(file);
    setPendingPhotoPreview(URL.createObjectURL(file));
  };

  const handleCancelPhotoPreview = () => {
    if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
    setPendingPhotoFile(null);
    setPendingPhotoPreview('');
    setPendingPhotoUrl('');
    setPhotoError('');
  };

  const handleConfirmUploadPhoto = async (fileToUpload = pendingPhotoFile) => {
    if (!fileToUpload || uploadingPhotoLockRef.current) return;
    uploadingPhotoLockRef.current = true;
    setIsUploadingPhoto(true);
    setPhotoError('');
    setPhotoSuccess('');

    try {
      const response = await api.uploadProfilePhoto(fileToUpload);
      const uploadedUrl = response.photoUrl || response.profile?.photoUrl || '';
      setPhotoUrl(uploadedUrl);
      if (response.profile) setSavedProfile(response.profile);
      if (response.user && onUserUpdated) onUserUpdated(response.user);
      if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
      setPendingPhotoFile(null);
      setPendingPhotoPreview('');
      setPendingPhotoUrl('');
      setPhotoUrlInput('');
      setPhotoSuccess('Profile photo uploaded and saved.');
    } catch (err) {
      setPhotoError(err.message || 'Failed to upload profile photo.');
    } finally {
      uploadingPhotoLockRef.current = false;
      setIsUploadingPhoto(false);
    }
  };

  const handlePreviewPhotoUrl = () => {
    setPhotoError('');
    setPhotoSuccess('');
    const trimmed = photoUrlInput.trim();
    if (!trimmed) {
      setPhotoError('Please paste an image URL.');
      return;
    }
    const validationErr = validateImageUrl(trimmed);
    if (validationErr) {
      setPhotoError(validationErr);
      return;
    }
    if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
    setPendingPhotoFile(null);
    setPendingPhotoPreview('');
    setPendingPhotoUrl(trimmed);
  };

  const handleConfirmPhotoFromUrl = async (urlToImport = pendingPhotoUrl) => {
    if (!urlToImport || uploadingPhotoLockRef.current) return;
    uploadingPhotoLockRef.current = true;
    setIsUploadingPhoto(true);
    setPhotoError('');
    setPhotoSuccess('');

    try {
      const response = await api.uploadProfilePhotoFromUrl(urlToImport);
      const uploadedUrl = response.photoUrl || response.profile?.photoUrl || '';
      setPhotoUrl(uploadedUrl);
      if (response.profile) setSavedProfile(response.profile);
      if (response.user && onUserUpdated) onUserUpdated(response.user);
      setPendingPhotoUrl('');
      setPhotoUrlInput('');
      setPhotoSuccess('Profile photo imported and saved.');
    } catch (err) {
      setPhotoError(err.message || 'Failed to import profile photo from URL.');
    } finally {
      uploadingPhotoLockRef.current = false;
      setIsUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (uploadingPhotoLockRef.current) return;
    uploadingPhotoLockRef.current = true;
    setIsUploadingPhoto(true);
    setPhotoError('');
    setPhotoSuccess('');

    try {
      const response = await api.deleteProfilePhoto();
      setPhotoUrl('');
      if (response.profile) setSavedProfile(response.profile);
      if (response.user && onUserUpdated) onUserUpdated(response.user);
      setPhotoSuccess('Profile photo removed.');
    } catch (err) {
      setPhotoError(err.message || 'Failed to remove profile photo.');
    } finally {
      uploadingPhotoLockRef.current = false;
      setIsUploadingPhoto(false);
    }
  };

  // ==================== GALLERY PHOTOS (Real file upload up to plan limit) ====================
  const handleGalleryFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setGalleryError('');
    setGallerySuccess('');
    if (files.length === 0) return;

    const remaining = galleryLimit - galleryPhotos.length;
    if (remaining <= 0) {
      setGalleryError(`You have reached the ${galleryLimit}-photo limit for your current plan.`);
      return;
    }

    const toUpload = files.slice(0, remaining);
    setIsUploadingGallery(true);
    setGalleryUploadProgress({ current: 0, total: toUpload.length });
    let uploadedCount = 0;
    try {
      for (let i = 0; i < toUpload.length; i += 1) {
        const file = toUpload[i];
        setGalleryUploadProgress({ current: i + 1, total: toUpload.length });
        const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
        const mime = (file.type || '').toLowerCase();
        if (!ALLOWED_PHOTO_EXTENSIONS.includes(ext) || (mime && !ALLOWED_PHOTO_TYPES.includes(mime))) {
          setGalleryError(`"${file.name}" rejected: only JPG, JPEG, PNG, or WebP allowed.`);
          continue;
        }
        if (file.size > MAX_PHOTO_BYTES) {
          setGalleryError(`"${file.name}" rejected: max size is 10 MB.`);
          continue;
        }
        const res = await api.uploadGalleryPhoto(file);
        if (Array.isArray(res.photos)) {
          setGalleryPhotos(res.photos);
        }
        if (res.limit) setGalleryLimit(res.limit);
        uploadedCount += 1;
      }
      if (uploadedCount > 0) {
        setGallerySuccess(`${uploadedCount} photo${uploadedCount > 1 ? 's' : ''} uploaded and saved.`);
      }
    } catch (err) {
      setGalleryError(err.message || 'Failed to upload gallery photo.');
    } finally {
      setIsUploadingGallery(false);
      setGalleryUploadProgress(null);
    }
  };

  const handleAddGalleryUrl = async () => {
    setGalleryError('');
    setGallerySuccess('');
    const trimmed = galleryUrlInput.trim();
    if (!trimmed) {
      setGalleryError('Please paste an image URL.');
      return;
    }
    const validationErr = validateImageUrl(trimmed);
    if (validationErr) {
      setGalleryError(validationErr);
      return;
    }
    if (galleryPhotos.length >= galleryLimit) {
      setGalleryError(`You have reached the ${galleryLimit}-photo limit for your current plan.`);
      return;
    }
    const isDuplicate = galleryPhotos.some(
      (p) => p.sourceUrl && p.sourceUrl.toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setGalleryError('This image URL is already in your gallery.');
      return;
    }

    setIsUploadingGallery(true);
    try {
      const res = await api.uploadGalleryPhotoFromUrl(trimmed);
      if (Array.isArray(res.photos)) {
        setGalleryPhotos(res.photos);
      }
      if (res.limit) setGalleryLimit(res.limit);
      setGalleryUrlInput('');
      setGallerySuccess('Image imported from URL and added to your gallery.');
    } catch (err) {
      setGalleryError(err.message || 'Failed to import image from URL.');
    } finally {
      setIsUploadingGallery(false);
    }
  };

  const handleMoveGalleryPhoto = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= galleryPhotos.length) return;
    const reordered = [...galleryPhotos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setGalleryPhotos(reordered);
    setGalleryError('');
    try {
      const res = await api.reorderGalleryPhotos(reordered.map((p) => p.id));
      if (Array.isArray(res.photos)) {
        setGalleryPhotos(res.photos);
      }
    } catch (err) {
      setGalleryError(err.message || 'Could not save new gallery order.');
    }
  };

  const handleDeleteGalleryPhoto = async (photoId) => {
    setGalleryError('');
    setGallerySuccess('');
    try {
      const res = await api.deleteGalleryPhoto(photoId);
      setGalleryPhotos(Array.isArray(res.photos) ? res.photos : []);
      if (res.limit) setGalleryLimit(res.limit);
      setGallerySuccess('Photo removed from gallery.');
    } catch (err) {
      setGalleryError(err.message || 'Unable to delete photo.');
    }
  };

  // ==================== PORTFOLIO WORK (Local file upload + URL option) ====================
  const handlePortfolioFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setWorkError('');
    setWorkSuccess('');
    if (!file) return;

    const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
    if (!ALLOWED_PORTFOLIO_EXTENSIONS.includes(ext)) {
      setWorkError('Unsupported format. Upload JPG, PNG, WebP, MP4, WebM, MOV, or PDF.');
      return;
    }
    if (file.size > MAX_PORTFOLIO_BYTES) {
      setWorkError('File exceeds 50 MB limit.');
      return;
    }

    setIsUploadingWork(true);
    try {
      const res = await api.uploadPortfolioWork(file, workTitle.trim() || file.name, workDescription.trim());
      if (res?.item) {
        setPortfolioItems((prev) => [res.item, ...prev]);
      }
      setWorkTitle('');
      setWorkDescription('');
      setWorkSuccess('Portfolio work uploaded and saved.');
    } catch (err) {
      setWorkError(err.message || 'Failed to upload portfolio file.');
    } finally {
      setIsUploadingWork(false);
    }
  };

  const handleAddWorkUrl = async (e) => {
    e.preventDefault();
    setWorkError('');
    setWorkSuccess('');
    if (!workTitle.trim() || !workUrl.trim()) {
      setWorkError('Please provide both a title and a valid http(s) URL.');
      return;
    }
    setIsUploadingWork(true);
    try {
      const res = await api.addPortfolioUrl({
        title: workTitle.trim(),
        externalUrl: workUrl.trim(),
        description: workDescription.trim(),
        itemType: 'URL',
      });
      if (res?.item) {
        setPortfolioItems((prev) => [res.item, ...prev]);
      }
      setWorkTitle('');
      setWorkUrl('');
      setWorkDescription('');
      setWorkSuccess('Portfolio link saved.');
    } catch (err) {
      setWorkError(err.message || 'Failed to save portfolio URL.');
    } finally {
      setIsUploadingWork(false);
    }
  };

  const handleSaveWorkEdit = async (id) => {
    setWorkError('');
    try {
      const res = await api.updatePortfolioItem(id, editingWorkData);
      if (res?.item) {
        setPortfolioItems((prev) => prev.map((it) => (it.id === id ? res.item : it)));
      }
      setEditingWorkId(null);
      setWorkSuccess('Portfolio item updated.');
    } catch (err) {
      setWorkError(err.message || 'Failed to update portfolio item.');
    }
  };

  const handleDeleteWorkItem = async (id) => {
    setWorkError('');
    try {
      await api.deletePortfolioItem(id);
      setPortfolioItems((prev) => prev.filter((it) => it.id !== id));
      setWorkSuccess('Portfolio item deleted.');
    } catch (err) {
      setWorkError(err.message || 'Failed to delete portfolio item.');
    }
  };

  // ==================== FILM CREDITS & COLLABORATORS ====================
  const openCreateCreditModal = () => {
    setEditingCreditId(null);
    setNewFilmData({ title: '', format: 'Feature film', year: '2026', role: primaryRole || 'Director', watchLink: '' });
    setCreditError('');
    setNewFilmModal(true);
  };

  const openEditCreditModal = (credit) => {
    setEditingCreditId(credit.id);
    setNewFilmData({
      title: credit.title || '',
      format: credit.format || 'Feature film',
      year: credit.releaseYear || credit.year || '2026',
      role: credit.role || '',
      watchLink: credit.watchLink || '',
    });
    setCreditError('');
    setNewFilmModal(true);
  };

  const handleSaveFilmCredit = async (e) => {
    e.preventDefault();
    if (!newFilmData.title.trim() || savingCredit) return;
    setCreditError('');
    setSavingCredit(true);
    try {
      if (editingCreditId) {
        const res = await api.updateFilmCredit(editingCreditId, newFilmData);
        const updated = res.credit || res;
        setStudioFilms((prev) => prev.map((c) => (c.id === editingCreditId ? updated : c)));
      } else {
        const res = await api.createFilmCredit(newFilmData);
        const created = res.credit || res;
        setStudioFilms((prev) => [created, ...prev]);
      }
      setNewFilmModal(false);
      setEditingCreditId(null);
    } catch (err) {
      setCreditError(err.message || 'Failed to save film credit.');
    } finally {
      setSavingCredit(false);
    }
  };

  const handleDeleteFilmCredit = async (id) => {
    if (!window.confirm('Are you sure you want to delete this film?')) return;
    try {
      await api.deleteFilmCredit(id);
      setStudioFilms((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      setCreditError(err.message || 'Failed to delete film credit.');
    }
  };

  const handleAddCollaboratorPerson = async (nameToAdd, bioToAdd, linkedUserId = null) => {
    const trimmedName = (nameToAdd || '').trim();
    const trimmedBio = (bioToAdd || '').trim();
    setCollabError('');
    setCollabNotice('');

    if (!trimmedName) {
      setCollabError('Please enter a person\'s name.');
      return;
    }
    if (!trimmedBio && !linkedUserId) {
      setCollabError('Please enter a role for this person.');
      return;
    }

    const isEditing = Boolean(editingCollabId) && !linkedUserId;
    const duplicate = collaborators.some(
      (c) =>
        (!isEditing || c.id !== editingCollabId) &&
        (c.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      setCollabError('A person with this name is already added.');
      return;
    }

    if (savingCollab) return;
    setSavingCollab(true);
    try {
      if (isEditing) {
        const res = await api.updateCollaborator(editingCollabId, {
          name: trimmedName,
          bio: trimmedBio,
        });
        const updated = res?.collaborator || res;
        if (updated?.id) {
          setCollaborators((prev) => prev.map((c) => (c.id === editingCollabId ? updated : c)));
        }
        setEditingCollabId(null);
        setCollabName('');
        setCollabBio('');
        setCollabNotice('Person updated.');
      } else {
        const payload = { name: trimmedName, bio: trimmedBio };
        if (linkedUserId) payload.linkedUserId = linkedUserId;
        const res = await api.addCollaborator(payload);
        if (res?.collaborator) {
          setCollaborators((prev) => [res.collaborator, ...prev]);
        }
        if (!linkedUserId) {
          setCollabName('');
          setCollabBio('');
        }
        setCollabNotice(linkedUserId ? 'Your portfolio has been linked in People.' : 'Person added.');
      }
    } catch (err) {
      setCollabError(err?.message || 'Failed to save person.');
    } finally {
      setSavingCollab(false);
    }
  };

  const startEditCollaborator = (person) => {
    setCollabError('');
    setCollabNotice('');
    setEditingCollabId(person.id);
    setCollabName(person.name || '');
    setCollabBio(person.bio || '');
  };

  const cancelEditCollaborator = () => {
    setEditingCollabId(null);
    setCollabName('');
    setCollabBio('');
    setCollabError('');
  };

  const handleDeleteCollaboratorPerson = async (id) => {
    setCollabError('');
    setCollabNotice('');
    try {
      await api.deleteCollaborator(id);
      setCollaborators((prev) => prev.filter((c) => c.id !== id));
      if (editingCollabId === id) {
        setEditingCollabId(null);
        setCollabName('');
        setCollabBio('');
      }
      setCollabNotice('Person removed.');
    } catch (err) {
      setCollabError(err?.message || 'Failed to remove person.');
    }
  };

  // ==================== BRIEFS ====================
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

  const handleUpdateBriefStatus = async (id, status) => {
    if (updatingBriefStatusId === id) return;
    setUpdatingBriefStatusId(id);
    try {
      const res = await api.updateBrief(id, { status });
      const updated = res.brief || res;
      handleBriefUpdated(updated);
      setBriefNotice(status === 'ACCEPTED' ? 'Brief accepted. You can now exchange replies below.' : `Brief marked as ${status}.`);
      setTimeout(() => setBriefNotice(''), 3000);
    } catch (err) {
      setBriefNotice(err.message || 'Failed to update brief.');
    } finally {
      setUpdatingBriefStatusId(null);
    }
  };

  const handleSaveBriefEdit = async (id) => {
    try {
      const res = await api.updateBrief(id, editingBriefData);
      const updated = res.brief || res;
      setSentBriefs((prev) => prev.map((b) => (b.id === id ? updated : b)));
      setEditingBriefId(null);
      setBriefNotice('Brief updated.');
      setTimeout(() => setBriefNotice(''), 3000);
    } catch (err) {
      setBriefNotice(err.message || 'Failed to update brief.');
    }
  };

  const handleDeleteSentBrief = async (id) => {
    try {
      await api.deleteBrief(id);
      setSentBriefs((prev) => prev.filter((b) => b.id !== id));
      setBriefNotice('Sent brief deleted.');
      setTimeout(() => setBriefNotice(''), 3000);
    } catch (err) {
      setBriefNotice(err.message || 'Failed to delete brief.');
    }
  };

  // ==================== PLANS ====================
  const handleActivatePlan = async (planCode, options = {}) => {
    setPlanError('');
    setPlanNotice('');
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
          fullName: fullName || currentUser?.name,
          email: email || currentUser?.email,
          phone: phone || currentUser?.phone || '',
        },
        planLabel: planLabelMap[planCode] || planCode,
        user: currentUser,
        paymentConfig,
      });
      setPlanRequests(Array.isArray(res?.requests) ? res.requests : []);
      if (res?.activePlans) setActivePlans(res.activePlans);
      if (res?.galleryPhotoLimit) setGalleryLimit(res.galleryPhotoLimit);
      if (res?.entitlements) setEntitlements(res.entitlements);
      setPlanNotice(res?.message || 'Plan updated.');
      setTimeout(() => setPlanNotice(''), 4000);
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
    setPlanNotice('');
    try {
      const res = await api.cancelPlanRequest(id);
      setPlanRequests(Array.isArray(res.requests) ? res.requests : []);
      if (res.activePlans) setActivePlans(res.activePlans);
      if (res.galleryPhotoLimit) setGalleryLimit(res.galleryPhotoLimit);
      setPlanNotice(res.message || 'Plan cancelled.');
      setTimeout(() => setPlanNotice(''), 4000);
    } catch (err) {
      setPlanError(err.message || 'Failed to cancel plan.');
    }
  };

  const handleSavePlanEdit = async (id) => {
    setPlanError('');
    try {
      const res = await api.updatePlanRequest(id, editingPlanData);
      setPlanRequests(Array.isArray(res.requests) ? res.requests : []);
      if (res.activePlans) setActivePlans(res.activePlans);
      setEditingPlanId(null);
      setPlanNotice('Plan request updated.');
      setTimeout(() => setPlanNotice(''), 3500);
    } catch (err) {
      setPlanError(err.message || 'Failed to update plan request.');
    }
  };

  const handleDeletePlanHistory = async (id) => {
    setPlanError('');
    try {
      const res = await api.deletePlanRequest(id);
      setPlanRequests(Array.isArray(res.requests) ? res.requests : []);
      setPlanNotice('Request removed from history.');
      setTimeout(() => setPlanNotice(''), 3000);
    } catch (err) {
      setPlanError(err.message || 'Failed to remove request.');
    }
  };

  const handleOpenDeleteAccountModal = () => {
    setDeleteConfirmText('');
    setDeleteCurrentPassword('');
    setDeleteMfaCode('');
    setDeleteAccountError('');
    setShowDeleteAccountModal(true);
  };

  const handleConfirmDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteAccountError('');
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteAccountError('Please type DELETE in all caps to confirm permanent account deletion.');
      return;
    }
    if (currentUser?.mfaEnabled && !deleteMfaCode.trim()) {
      setDeleteAccountError('Please enter your 6-digit authenticator code.');
      return;
    }
    setIsDeletingAccount(true);
    try {
      await api.deleteAccount({
        confirmation: deleteConfirmText.trim(),
        currentPassword: deleteCurrentPassword,
        mfaCode: deleteMfaCode.trim(),
      });
      setShowDeleteAccountModal(false);
      if (onAccountDeleted) {
        onAccountDeleted(currentUser?.id);
      }
    } catch (err) {
      if (err.status === 401 && !deleteCurrentPassword && onAuthExpired) {
        onAuthExpired();
        return;
      }
      setDeleteAccountError(err.message || 'Failed to delete your account. Please try again.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-soft)] transition-colors';
  const errorInputClass =
    'w-full px-3 py-2 rounded-lg border border-red-400 bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/15 transition-colors';
  const labelClass = 'block text-xs font-medium text-gray-700 mb-1.5';

  const displayAvatarSrc = resolveMediaUrl(photoUrl);
  const currentCreatorPlan = activePlans?.creatorPlan;
  const currentWorkspacePlan = activePlans?.workspacePlan;
  const activePlanHeading = currentCreatorPlan?.planName || 'Free Page';

  return (
    <div className={embeddedPortfolioOnly ? 'w-full text-gray-900' : 'w-full bg-white text-gray-900 min-h-[calc(100vh-80px)] selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)]'}>
      <div className={embeddedPortfolioOnly ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-20'}>
        {!embeddedPortfolioOnly && (
          <>
        {/* 1. Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[var(--primary-text)] font-semibold text-[11px] sm:text-xs tracking-wider uppercase mb-1.5">
              YOUR LOOPIAZ
            </p>
            <h1 className="text-3xl sm:text-[36px] font-bold tracking-tight text-gray-950 leading-tight mb-1.5">
              Creator Studio
            </h1>
            <p className="text-gray-500 text-sm font-normal">
              Your work. Your page. Your next opportunity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
            {(fullName || pageLink) && (
              <a
                href={`https://loopiaz.com/${encodeURIComponent((fullName || pageLink).trim())}`}
                target="_blank"
                rel="noreferrer"
                className="theme-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all"
              >
                <span>View Public Profile ↗</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onOpenSupport && onOpenSupport('Account Issues')}
              className="inline-flex items-center gap-1.5 border border-gray-200 hover:border-gray-300 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors"
            >
              <span>Help &amp; Support</span>
            </button>
            <button
              type="button"
              onClick={onOpenProductionWorkspace}
              className="inline-flex items-center gap-2 border border-gray-200 hover:border-gray-300 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium text-gray-800 bg-white hover:bg-gray-50 transition-colors"
            >
              <svg className="w-4 h-4 text-gray-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
              </svg>
              <span>Production Workspace</span>
            </button>
          </div>
        </div>

        {/* 2. Stats Row */}
        <div className="grid grid-cols-3 gap-6 py-5 border-y border-gray-200 mb-6">
          <div>
            <p className="text-xs text-gray-500 font-normal mb-1">{activePlanHeading}</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-950">
              {galleryPhotos.length} / {galleryLimit} photos
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500 font-normal mb-1">New briefs</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-950">{receivedBriefs.length}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 font-normal mb-1">Sent briefs</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-950">{sentBriefs.length}</p>
          </div>
        </div>

        {/* 3. Sub-Tabs Bar */}
        <div className="bg-[var(--surface-muted)] w-full p-1 rounded-xl flex items-center gap-1 mb-7 overflow-x-auto">
          {[
            { id: 'portfolio', label: 'Portfolio' },
            { id: 'films', label: 'Films & credits' },
            { id: 'briefs', label: 'Brief inbox' },
            { id: 'plans', label: 'Plans' },
            { id: 'privacy', label: 'Privacy & Consent' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm transition-all shrink-0 ${
                activeSubTab === tab.id
                  ? 'bg-white text-gray-950 font-semibold shadow-xs'
                  : 'text-gray-600 hover:text-gray-950 font-medium'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
          </>
        )}

        {/* 4. PORTFOLIO TAB */}
        {activeSubTab === 'portfolio' && (
          <div className="w-full max-w-3xl">
            <input
              ref={photoInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handlePhotoFileSelected}
              className="hidden"
              data-testid="profile-photo-input"
            />
            <input
              ref={galleryInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleGalleryFilesSelected}
              className="hidden"
              data-testid="gallery-photo-input"
            />
            <input
              ref={portfolioFileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,.pdf"
              onChange={handlePortfolioFileSelected}
              className="hidden"
              data-testid="portfolio-work-input"
            />

            {loadError && (
              <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-xs sm:text-sm flex items-center justify-between gap-3">
                <span>{loadError}</span>
                <button type="button" onClick={loadAllStudioData} className="px-3 py-1 rounded border border-red-300 bg-white text-xs font-medium text-red-700 hover:bg-red-50 shrink-0">
                  Retry
                </button>
              </div>
            )}

            {saveSuccess && (
              <div role="status" className="mb-6 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs sm:text-sm font-medium flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-600 text-white rounded-full flex items-center justify-center text-xs">✓</span>
                  <span>{saveSuccess}</span>
                </div>
                <button type="button" onClick={() => setSaveSuccess('')} className="text-emerald-700 hover:text-emerald-900 text-xs font-bold">✕</button>
              </div>
            )}

            {saveError && (
              <div role="alert" className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-xs sm:text-sm font-medium flex items-center justify-between">
                <span>{saveError}</span>
                <button type="button" onClick={() => setSaveError('')} className="text-red-700 hover:text-red-900 text-xs font-bold">✕</button>
              </div>
            )}

            {/* Profile Summary Header */}
            <div className="pb-6 mb-6 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg bg-[var(--surface-muted)] overflow-hidden flex items-center justify-center shrink-0 border border-gray-200">
                  {displayAvatarSrc ? (
                    <img
                      src={displayAvatarSrc}
                      alt={fullName || 'Profile'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <svg className="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-950 truncate">{fullName || 'Your Creator Profile'}</h2>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--primary-text)] bg-blue-50 px-2 py-0.5 rounded">
                      {primaryRole || 'Actor'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 truncate mt-0.5">
                    {email || 'No email set'}{phone ? ` · ${phone}` : ''}{location ? ` · ${location}` : ''}
                  </p>
                  {aboutYou && <p className="text-xs text-gray-500 line-clamp-2 mt-1">{aboutYou}</p>}
                  <p className="text-[11px] text-gray-500 mt-1.5">
                    Need help with your profile?{' '}
                    <button
                      type="button"
                      onClick={() => onOpenSupport && onOpenSupport('Profile Issues')}
                      className="text-[var(--primary-text)] font-medium hover:underline"
                    >
                      Contact Support (supportloopiaz@zenvevet.com)
                    </button>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isEditingProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSaveSuccess('');
                      setSaveError('');
                      setFieldErrors({});
                      setIsEditingProfile(true);
                    }}
                    className="inline-flex items-center gap-1.5 theme-btn-primary text-white font-medium px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors"
                  >
                    <span>Edit Profile</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={isSaving}
                    className="inline-flex items-center px-3.5 py-2 border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 rounded-lg text-xs sm:text-sm font-medium text-gray-700 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {isLoadingProfile ? (
              <div className="py-10 text-sm text-gray-500">Loading your Studio profile...</div>
            ) : !isEditingProfile ? (
              <div className="space-y-6">
                {/* Profile Photo Upload / Replace / Remove */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-gray-950">Profile photo</h3>
                    <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoMode('device');
                          setPhotoError('');
                        }}
                        className={`px-3 py-1 rounded-md font-medium transition-colors ${
                          photoMode === 'device' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        Upload from Device
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoMode('url');
                          setPhotoError('');
                        }}
                        className={`px-3 py-1 rounded-md font-medium transition-colors ${
                          photoMode === 'url' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        Paste Image URL
                      </button>
                    </div>
                  </div>

                  {photoSuccess && <p role="status" className="text-xs text-emerald-700 font-medium">{photoSuccess}</p>}
                  {photoError && <p role="alert" className="text-xs text-red-600 font-medium">{photoError}</p>}

                  {photoMode === 'device' ? (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-800 transition-colors disabled:opacity-50"
                      >
                        <span>{photoUrl ? 'Replace photo' : 'Upload photo'}</span>
                      </button>

                      {photoUrl && (
                        <button
                          type="button"
                          disabled={isUploadingPhoto}
                          onClick={handleRemovePhoto}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-200 hover:border-red-300 bg-white hover:bg-red-50 rounded-lg text-xs font-medium text-red-600 transition-colors disabled:opacity-50"
                        >
                          Remove photo
                        </button>
                      )}
                      <span className="text-[11px] text-gray-400">JPG, JPEG, PNG or WebP · up to 10 MB</span>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="url"
                        value={photoUrlInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPhotoUrlInput(val);
                          setPhotoError('');
                          const trimmed = val.trim();
                          if (trimmed && !validateImageUrl(trimmed)) {
                            setPendingPhotoUrl(trimmed);
                          } else if (!trimmed) {
                            setPendingPhotoUrl('');
                          }
                        }}
                        placeholder="https://example.com/profile-photo.jpg"
                        className="flex-1 px-3 py-1.5 border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isUploadingPhoto || !photoUrlInput.trim()}
                          onClick={handlePreviewPhotoUrl}
                          className="px-3.5 py-1.5 border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-800 disabled:opacity-50"
                        >
                          Add Image
                        </button>
                        {photoUrl && (
                          <button
                            type="button"
                            disabled={isUploadingPhoto}
                            onClick={handleRemovePhoto}
                            className="px-3 py-1.5 border border-gray-200 hover:border-red-300 bg-white hover:bg-red-50 rounded-lg text-xs font-medium text-red-600 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {(pendingPhotoPreview || pendingPhotoUrl) && (
                    <ImageCropperModal
                      imageSrc={pendingPhotoPreview || pendingPhotoUrl}
                      fileName={pendingPhotoFile?.name || 'profile-photo.jpg'}
                      isSubmitting={isUploadingPhoto}
                      onCancel={handleCancelPhotoPreview}
                      onConfirmBlob={(croppedFile) => handleConfirmUploadPhoto(croppedFile)}
                      onConfirmOriginalUrl={
                        pendingPhotoUrl ? () => handleConfirmPhotoFromUrl(pendingPhotoUrl) : undefined
                      }
                    />
                  )}
                </div>

                {/* Portfolio Work Section (Local Upload + URL) */}
                <div className="pt-6 border-t border-gray-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-gray-950">Portfolio work</h3>
                      <p className="text-xs text-gray-500">Upload images, MP4/WebM/MOV videos, PDFs (up to 50 MB) or add external URLs.</p>
                    </div>
                    <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-xs">
                      <button
                        type="button"
                        onClick={() => setWorkMode('file')}
                        className={`px-3 py-1 rounded-md font-medium ${workMode === 'file' ? 'bg-white text-gray-950 shadow-xs' : 'text-gray-600'}`}
                      >
                        Upload file
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkMode('url')}
                        className={`px-3 py-1 rounded-md font-medium ${workMode === 'url' ? 'bg-white text-gray-950 shadow-xs' : 'text-gray-600'}`}
                      >
                        Add URL
                      </button>
                    </div>
                  </div>

                  {workSuccess && <p role="status" className="text-xs text-emerald-700 font-medium">{workSuccess}</p>}
                  {workError && <p role="alert" className="text-xs text-red-600 font-medium">{workError}</p>}

                  {workMode === 'file' ? (
                    <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={workTitle}
                          onChange={(e) => setWorkTitle(e.target.value)}
                          placeholder="Title (optional — defaults to filename)"
                          className={inputClass}
                        />
                        <input
                          type="text"
                          value={workDescription}
                          onChange={(e) => setWorkDescription(e.target.value)}
                          placeholder="Short description (optional)"
                          className={inputClass}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isUploadingWork}
                        onClick={() => portfolioFileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-800 disabled:opacity-50"
                      >
                        <span>{isUploadingWork ? 'Uploading file...' : 'Choose file from device'}</span>
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleAddWorkUrl} className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={workTitle}
                          onChange={(e) => setWorkTitle(e.target.value)}
                          placeholder="Work title *"
                          className={inputClass}
                        />
                        <input
                          type="url"
                          required
                          value={workUrl}
                          onChange={(e) => setWorkUrl(e.target.value)}
                          placeholder="https://vimeo.com/... or https://..."
                          className={inputClass}
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={workDescription}
                          onChange={(e) => setWorkDescription(e.target.value)}
                          placeholder="Short description (optional)"
                          className={`${inputClass} flex-1`}
                        />
                        <button
                          type="submit"
                          disabled={isUploadingWork}
                          className="px-4 py-2 theme-btn-primary text-white rounded-lg text-xs font-medium shrink-0 disabled:opacity-50"
                        >
                          {isUploadingWork ? 'Saving...' : 'Add link'}
                        </button>
                      </div>
                    </form>
                  )}

                  {portfolioItems.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {portfolioItems.map((item) => {
                        const rawHref = item.sourceType === 'UPLOAD' ? resolveMediaUrl(item.fileUrl) : item.externalUrl;
                        const targetHref = toSafeHttpUrl(rawHref, true);
                        return (
                          <div key={item.id} className="p-3.5 rounded-xl border border-gray-200 bg-white space-y-2">
                            {item.itemType === 'IMAGE' && targetHref && (
                              <img src={targetHref} alt={item.title} className="w-full h-36 object-cover rounded-lg border border-gray-100" />
                            )}
                            {item.itemType === 'VIDEO' && targetHref && (
                              <video src={targetHref} controls className="w-full h-36 rounded-lg bg-black" />
                            )}

                            {editingWorkId === item.id ? (
                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={editingWorkData.title}
                                  onChange={(e) => setEditingWorkData({ ...editingWorkData, title: e.target.value })}
                                  className={inputClass}
                                />
                                {item.sourceType === 'URL' && (
                                  <input
                                    type="url"
                                    value={editingWorkData.externalUrl}
                                    onChange={(e) => setEditingWorkData({ ...editingWorkData, externalUrl: e.target.value })}
                                    className={inputClass}
                                  />
                                )}
                                <input
                                  type="text"
                                  value={editingWorkData.description}
                                  onChange={(e) => setEditingWorkData({ ...editingWorkData, description: e.target.value })}
                                  placeholder="Description"
                                  className={inputClass}
                                />
                                <div className="flex gap-2">
                                  <button type="button" onClick={() => handleSaveWorkEdit(item.id)} className="px-3 py-1 bg-[var(--primary-color)] text-white rounded text-xs font-medium">Save</button>
                                  <button type="button" onClick={() => setEditingWorkId(null)} className="px-3 py-1 border rounded text-xs">Cancel</button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary-text)]">
                                      {item.itemType} · {item.sourceType}
                                    </span>
                                    <h4 className="text-sm font-bold text-gray-950 truncate">{item.title}</h4>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingWorkId(item.id);
                                        setEditingWorkData({
                                          title: item.title || '',
                                          description: item.description || '',
                                          externalUrl: item.externalUrl || '',
                                        });
                                      }}
                                      className="text-gray-600 hover:text-gray-950"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteWorkItem(item.id)}
                                      className="text-red-600 hover:underline"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                                {item.description && <p className="text-xs text-gray-600">{item.description}</p>}
                                {targetHref && (
                                  <a href={targetHref} target="_blank" rel="noreferrer" className="inline-block text-xs text-[var(--primary-text)] hover:underline">
                                    Open {item.itemType === 'DOCUMENT' ? 'PDF' : 'work'} ↗
                                  </a>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Free Page Photo Gallery (Real file uploads + URL import up to limit) */}
                <div className="pt-6 border-t border-gray-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-gray-950">Photo gallery</h3>
                      <p className="text-xs text-gray-500">
                        {galleryPhotos.length} of {galleryLimit} photos · {activePlanHeading}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setGalleryMode('device');
                            setGalleryError('');
                          }}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            galleryMode === 'device' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                          }`}
                        >
                          Device Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGalleryMode('url');
                            setGalleryError('');
                          }}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            galleryMode === 'url' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                          }`}
                        >
                          Image URL
                        </button>
                      </div>
                      {galleryMode === 'device' && (
                        <button
                          type="button"
                          disabled={isUploadingGallery || galleryPhotos.length >= galleryLimit}
                          onClick={() => galleryInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-800 disabled:opacity-50"
                        >
                          <span>
                            {galleryUploadProgress
                              ? `Uploading ${galleryUploadProgress.current}/${galleryUploadProgress.total}...`
                              : isUploadingGallery
                                ? 'Uploading...'
                                : '+ Add photos'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {galleryMode === 'url' && (
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="url"
                          value={galleryUrlInput}
                          onChange={(e) => {
                            setGalleryUrlInput(e.target.value);
                            setGalleryError('');
                          }}
                          placeholder="https://example.com/gallery-photo.jpg"
                          disabled={isUploadingGallery || galleryPhotos.length >= galleryLimit}
                          className="flex-1 px-3 py-1.5 border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-500 disabled:opacity-50"
                        />
                        <button
                          type="button"
                          disabled={isUploadingGallery || !galleryUrlInput.trim() || galleryPhotos.length >= galleryLimit}
                          onClick={handleAddGalleryUrl}
                          className="theme-btn-primary text-white font-medium px-3.5 py-1.5 rounded-lg text-xs disabled:opacity-50"
                        >
                          {isUploadingGallery ? 'Importing...' : 'Add to Gallery'}
                        </button>
                      </div>
                      {galleryUrlInput.trim() && !validateImageUrl(galleryUrlInput.trim()) && (
                        <div className="flex items-center gap-3 p-2 rounded-lg border border-gray-200 bg-gray-50">
                          <img
                            src={galleryUrlInput.trim()}
                            alt="URL preview"
                            className="w-12 h-12 rounded object-cover border border-gray-200 bg-white"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <span className="text-xs text-gray-600 truncate">
                            Preview ready · Click &ldquo;Add to Gallery&rdquo; to import securely
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {gallerySuccess && <p role="status" className="text-xs text-emerald-700 font-medium">{gallerySuccess}</p>}
                  {galleryError && <p role="alert" className="text-xs text-red-600 font-medium">{galleryError}</p>}

                  {galleryPhotos.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {galleryPhotos.map((photo, idx) => (
                        <div key={photo.id} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100 group">
                          <img src={resolveMediaUrl(photo.imageUrl)} alt={photo.originalFilename || 'Gallery'} className="w-full h-full object-cover" />
                          {isEditingProfile && (
                            <>
                              <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 opacity-90 group-hover:opacity-100">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveGalleryPhoto(idx, -1)}
                                  className="w-6 h-6 rounded-full bg-black/75 text-white text-xs flex items-center justify-center disabled:opacity-30"
                                  title="Move left"
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === galleryPhotos.length - 1}
                                  onClick={() => handleMoveGalleryPhoto(idx, 1)}
                                  className="w-6 h-6 rounded-full bg-black/75 text-white text-xs flex items-center justify-center disabled:opacity-30"
                                  title="Move right"
                                >
                                  →
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteGalleryPhoto(photo.id)}
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white text-xs flex items-center justify-center opacity-90 hover:opacity-100"
                                title="Delete photo"
                              >
                                ✕
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400">No gallery photos uploaded yet.</p>
                  )}
                </div>

                {/* Profile Details Summary */}
                <div className="pt-6 border-t border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Full name</p>
                    <p className="font-medium text-gray-950">{fullName || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Email</p>
                    <p className="font-medium text-gray-950">{email || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Phone number</p>
                    <p className="font-medium text-gray-950">{phone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Location</p>
                    <p className="font-medium text-gray-950">{location || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Languages</p>
                    <p className="font-medium text-gray-950">{languages || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Page link</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs text-gray-700">
                        {(fullName || pageLink) ? `https://loopiaz.com/${(fullName || pageLink).trim()}` : '—'}
                      </p>
                      {(fullName || pageLink) && (
                        <a
                          href={`https://loopiaz.com/${encodeURIComponent((fullName || pageLink).trim())}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[var(--primary-text)] hover:underline"
                        >
                          Open public page ↗
                        </a>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Primary role</p>
                    <p className="font-medium text-gray-950">{primaryRole || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-0.5">Secondary roles</p>
                    <p className="font-medium text-gray-950">{secondaryRoles.length > 0 ? secondaryRoles.join(', ') : '—'}</p>
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-200 space-y-4 text-sm">
                  <div>
                    <p className="text-xs text-gray-500 mb-1">About you</p>
                    <p className="text-gray-800 whitespace-pre-line leading-relaxed">
                      {aboutYou || 'No bio added yet. Click Edit Profile to update.'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Film &amp; project credits</p>
                    <p className="text-gray-800 whitespace-pre-line leading-relaxed">
                      {credits || 'No summary credits added yet.'}
                    </p>
                    {studioFilms.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {studioFilms.map((c) => (
                          <div key={c.id} className="text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 flex items-center justify-between">
                            <span><strong>{c.title}</strong> · {c.role} ({c.format}, {c.releaseYear})</span>
                            {toSafeHttpUrl(c.watchLink) && <a href={toSafeHttpUrl(c.watchLink)} target="_blank" rel="noopener noreferrer" className="text-[var(--primary-text)] hover:underline">Watch ↗</a>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Experience displayed in Portfolio read-only view */}
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Experience</p>
                    {experiences.filter((e) => e.title || e.role).length === 0 ? (
                      <p className="text-xs text-gray-400">No experience entries added yet. Click Edit Profile to add.</p>
                    ) : (
                      <div className="space-y-2">
                        {experiences.filter((e) => e.title || e.role).map((exp) => (
                          <div key={exp.id} className="p-3 rounded-lg border border-gray-200 bg-gray-50/70 text-xs flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-gray-950">{exp.title || 'Untitled Project'}</span>
                              <span className="text-gray-600 ml-2">{exp.format} · {exp.role} {exp.year ? `(${exp.year})` : ''}</span>
                            </div>
                            {toSafeHttpUrl(exp.watchLink) && (
                              <a href={toSafeHttpUrl(exp.watchLink)} target="_blank" rel="noopener noreferrer" className="text-[var(--primary-text)] hover:underline">Watch ↗</a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-200 flex flex-wrap gap-4 text-xs text-gray-700">
                  <span>Status: <strong className="text-gray-950">{availableForWork ? 'Available for work' : 'Currently unavailable'}</strong></span>
                  <span>Discover: <strong className="text-gray-950">{publishInDiscover ? 'Published' : 'Private draft'}</strong></span>
                </div>

                {/* Your briefs summary */}
                <div className="pt-6 border-t border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-gray-950">Your briefs</h2>
                    {(receivedBriefs.length > 0 || sentBriefs.length > 0) && (
                      <button type="button" onClick={() => setActiveSubTab('briefs')} className="text-xs text-[var(--primary-text)] hover:underline">
                        Open Brief inbox →
                      </button>
                    )}
                  </div>
                  {receivedBriefs.length === 0 && sentBriefs.length === 0 ? (
                    <p className="text-xs sm:text-sm text-gray-500">No briefs yet.</p>
                  ) : (
                    <p className="text-xs sm:text-sm text-gray-600">
                      {receivedBriefs.length} received · {sentBriefs.length} sent
                    </p>
                  )}
                </div>
              </div>
            ) : (
              /* EDIT PROFILE FORM */
              <form onSubmit={handleSavePage} noValidate className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Full name *</label>
                    <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" className={fieldErrors.fullName ? errorInputClass : inputClass} />
                    {fieldErrors.fullName && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.fullName}</p>}
                  </div>
                  <div>
                    <label className={labelClass}>Email address *</label>
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={fieldErrors.email ? errorInputClass : inputClass} />
                    {fieldErrors.email && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.email}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Phone number</label>
                    <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className={fieldErrors.phone ? errorInputClass : inputClass} />
                    {fieldErrors.phone && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.phone}</p>}
                  </div>
                  <div>
                    <label className={labelClass}>Page link</label>
                    <input type="text" value={pageLink} onChange={(e) => setPageLink(e.target.value)} className={`${fieldErrors.pageLink ? errorInputClass : inputClass} font-mono text-xs sm:text-sm text-gray-700`} />
                    {fieldErrors.pageLink && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.pageLink}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Location</label>
                    <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Bengaluru" className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Languages, separated by commas</label>
                    <input type="text" value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="English, Hindi, Tamil" className={inputClass} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Photo URL (https)</label>
                    <input type="text" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://... or upload below" className={fieldErrors.photoUrl ? errorInputClass : inputClass} />
                    {fieldErrors.photoUrl && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.photoUrl}</p>}
                  </div>
                  <div>
                    <label className={labelClass}>Showreel or work URL (https)</label>
                    <input type="url" value={showreelUrl} onChange={(e) => setShowreelUrl(e.target.value)} placeholder="https://vimeo.com/..." className={fieldErrors.showreelUrl ? errorInputClass : inputClass} />
                    {fieldErrors.showreelUrl && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.showreelUrl}</p>}
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Primary role</label>
                  <select value={primaryRole} onChange={(e) => setPrimaryRole(e.target.value)} className={`${inputClass} cursor-pointer`}>
                    <option value="Actor">Actor</option>
                    <option value="Director">Director</option>
                    <option value="Director / Producer">Director / Producer</option>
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
                  <label className={labelClass}>Secondary roles</label>
                  <select multiple value={secondaryRoles} onChange={handleSecondaryRolesChange} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 h-36 focus:outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-soft)]">
                    {SECONDARY_ROLE_CATEGORIES.map((cat) => (
                      <optgroup key={cat.category} label={cat.category}>
                        {cat.roles.map((role) => (
                          <option key={role} value={role} className="py-0.5">{role}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>About you / Bio</label>
                  <textarea rows={3} value={aboutYou} onChange={(e) => setAboutYou(e.target.value)} className={`${fieldErrors.aboutYou ? errorInputClass : inputClass} leading-relaxed`} />
                  {fieldErrors.aboutYou && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.aboutYou}</p>}
                </div>

                <div>
                  <label className={labelClass}>Film &amp; project credits</label>
                  <textarea rows={3} value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="Project title · Your role · Year" className={`${fieldErrors.credits ? errorInputClass : inputClass} leading-relaxed`} />
                  {fieldErrors.credits && <p className="text-[11px] text-red-600 mt-1">{fieldErrors.credits}</p>}
                </div>

                {/* Experience */}
                <div className="pt-6 border-t border-gray-200 space-y-3">
                  <div>
                    <h2 className="text-lg font-bold text-gray-950">Experience</h2>
                    <p className="text-xs text-gray-500 mt-0.5">Movies, music videos, ads, web series — anything you worked on.</p>
                  </div>

                  <div className="space-y-4">
                    {experiences.map((exp) => (
                      <div key={exp.id} className="space-y-2.5 p-3.5 rounded-xl border border-gray-200 bg-gray-50/40 relative">
                        <div className="flex justify-end">
                          <button type="button" onClick={() => handleRemoveExperience(exp.id)} className="text-[11px] text-gray-400 hover:text-red-600">
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input type="text" value={exp.title} onChange={(e) => handleUpdateExperience(exp.id, 'title', e.target.value)} placeholder="Project name (e.g. movie or song title)" className={inputClass} />
                          <select value={exp.format} onChange={(e) => handleUpdateExperience(exp.id, 'format', e.target.value)} className={`${inputClass} cursor-pointer`}>
                            <option value="Feature film">Feature film</option>
                            <option value="Short film">Short film</option>
                            <option value="Web series">Web series</option>
                            <option value="Music video">Music video</option>
                            <option value="Commercial">Commercial</option>
                            <option value="Documentary">Documentary</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input type="text" value={exp.role} onChange={(e) => handleUpdateExperience(exp.id, 'role', e.target.value)} placeholder="Your role (e.g. Editor, Lead actor)" className={inputClass} />
                          <input type="text" value={exp.year} onChange={(e) => handleUpdateExperience(exp.id, 'year', e.target.value)} placeholder="Year" className={inputClass} />
                        </div>
                        <input type="url" value={exp.watchLink} onChange={(e) => handleUpdateExperience(exp.id, 'watchLink', e.target.value)} placeholder="Link to watch (optional, https://...)" className={inputClass} />
                      </div>
                    ))}
                  </div>

                  <button type="button" onClick={handleAddExperience} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-800">
                    <span>+ Add experience</span>
                  </button>
                </div>

                {/* YouTube videos */}
                <div className="pt-6 border-t border-gray-200 space-y-3">
                  <div>
                    <h2 className="text-lg font-bold text-gray-950">YouTube videos</h2>
                    <p className="text-xs text-gray-500 mt-0.5">{youtubeVideos.length} of 10 · showreels, songs, trailers</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input type="url" value={youtubeInput} onChange={(e) => setYoutubeInput(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." className={`${inputClass} flex-1`} />
                    <button type="button" onClick={handleAddYoutubeVideo} className="px-3.5 py-2 border border-gray-200 hover:border-gray-300 bg-white rounded-lg text-xs font-medium text-gray-800 shrink-0">
                      Add video
                    </button>
                  </div>
                  {youtubeVideos.length > 0 && (
                    <div className="space-y-1.5">
                      {youtubeVideos.map((video, idx) => (
                        <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-lg border border-gray-200 bg-gray-50 text-xs">
                          <span className="truncate max-w-md text-gray-700 font-mono">{video}</span>
                          <button type="button" onClick={() => handleRemoveYoutubeVideo(idx)} className="text-xs text-red-600 hover:underline font-medium ml-2">Remove</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Photo gallery upload inside Edit form as well */}
                <div className="pt-6 border-t border-gray-200 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-gray-950">Photo gallery</h2>
                      <p className="text-xs text-gray-500 mt-0.5">{galleryPhotos.length} of {galleryLimit} photos · {activePlanHeading}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isUploadingGallery || galleryPhotos.length >= galleryLimit}
                      onClick={() => galleryInputRef.current?.click()}
                      className="px-3.5 py-2 border border-gray-200 hover:border-gray-300 bg-white rounded-lg text-xs font-medium text-gray-800 disabled:opacity-50"
                    >
                      {isUploadingGallery ? 'Uploading...' : '+ Add photos'}
                    </button>
                  </div>
                  {gallerySuccess && <p className="text-xs text-emerald-700 font-medium">{gallerySuccess}</p>}
                  {galleryError && <p className="text-xs text-red-600 font-medium">{galleryError}</p>}
                  {galleryPhotos.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                      {galleryPhotos.map((photo) => (
                        <div key={photo.id} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100">
                          <img src={resolveMediaUrl(photo.imageUrl)} alt={photo.originalFilename || 'Gallery'} className="w-full h-full object-cover" />
                          <button type="button" onClick={() => handleDeleteGalleryPhoto(photo.id)} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white text-[10px] flex items-center justify-center">✕</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Social profiles */}
                <div className="pt-6 border-t border-gray-200 space-y-3.5">
                  <h2 className="text-lg font-bold text-gray-950">Social profiles</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Instagram</label>
                      <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="https://www.instagram.com/..." className={fieldErrors.instagram ? errorInputClass : inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Facebook</label>
                      <input type="text" value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="https://www.facebook.com/..." className={fieldErrors.facebook ? errorInputClass : inputClass} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>LinkedIn</label>
                      <input type="text" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="https://www.linkedin.com/..." className={fieldErrors.linkedin ? errorInputClass : inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>YouTube</label>
                      <input type="text" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://www.youtube.com/..." className={fieldErrors.youtube ? errorInputClass : inputClass} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>IMDb</label>
                      <input type="text" value={imdb} onChange={(e) => setImdb(e.target.value)} placeholder="https://www.imdb.com/..." className={fieldErrors.imdb ? errorInputClass : inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Website</label>
                      <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." className={fieldErrors.website ? errorInputClass : inputClass} />
                    </div>
                  </div>
                </div>

                {/* Checkboxes & Save */}
                <div className="pt-6 border-t border-gray-200 space-y-3">
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm text-gray-800 select-none">
                    <input type="checkbox" checked={availableForWork} onChange={(e) => setAvailableForWork(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[var(--primary-text)]" />
                    <span>Available for work</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm text-gray-700 select-none">
                    <input type="checkbox" checked={publishInDiscover} onChange={(e) => setPublishInDiscover(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[var(--primary-text)]" />
                    <span>Publish my page in Discover</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm text-gray-700 select-none">
                    <input type="checkbox" checked={confirmedAge} onChange={(e) => setConfirmedAge(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[var(--primary-text)]" />
                    <span>I am 18 or older and have permission to publish these details and this work.</span>
                  </label>

                  <div className="pt-2 flex items-center gap-3">
                    <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 theme-btn-primary text-white font-medium px-5 py-2 rounded-lg text-xs sm:text-sm disabled:opacity-60">
                      <span>{isSaving ? 'Saving...' : 'Save page'}</span>
                    </button>
                    <button type="button" disabled={isSaving} onClick={handleCancelEdit} className="px-4 py-2 border border-gray-200 bg-white hover:bg-gray-50 rounded-lg text-xs sm:text-sm font-medium text-gray-700">
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}

            {!isLoadingProfile && (
              <div className="mt-8 pt-6 border-t border-red-200/80">
                <div className="p-4 sm:p-5 rounded-xl border border-red-200 bg-red-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-red-700">Danger Zone</p>
                    <h3 className="text-base font-bold text-gray-950 mt-0.5">Delete account permanently</h3>
                    <p className="text-xs text-gray-600 mt-1 max-w-xl">
                      Permanently remove your Loopiaz account, public profile, uploaded gallery photos, portfolio work, film credits, production projects, and active sessions. This action cannot be undone.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenDeleteAccountModal}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold shrink-0 transition-colors"
                  >
                    Delete Account Permanently
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. FILMS & CREDITS TAB */}
        {activeSubTab === 'films' && (
          <div>
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-gray-200">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-950 tracking-tight">Films &amp; linked credits</h2>
              <button
                type="button"
                onClick={openCreateCreditModal}
                className="theme-btn-primary text-white font-medium px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center gap-1.5"
              >
                <span className="text-sm font-bold leading-none">+</span>
                <span>New film credit</span>
              </button>
            </div>

            {studioFilms.length === 0 ? (
              <div className="py-7 border-b border-gray-200">
                <p className="text-xs sm:text-sm text-gray-500 font-normal">No film credits added yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-7 border-b border-gray-200">
                {studioFilms.map((film) => (
                  <div key={film.id} className="p-4 rounded-xl border border-gray-200 bg-white space-y-1.5 relative">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--primary-text)] uppercase tracking-wider block">
                          {film.format} · {film.releaseYear || film.year}
                        </span>
                        <h4 className="text-base font-bold text-gray-950">{film.title}</h4>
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
                          onClick={() => handleDeleteFilmCredit(film.id)}
                          title="Delete"
                          aria-label="Delete"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-gray-600">
                      Credit: <span className="font-medium text-gray-900">{film.role}</span>
                    </p>
                    {toSafeHttpUrl(film.watchLink) && (
                      <a href={toSafeHttpUrl(film.watchLink)} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-[var(--primary-text)] hover:underline pt-1">
                        Watch film ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* People / Collaborators section */}
            <div className="py-7 border-b border-gray-200 space-y-4">
              <h3 className="text-lg font-semibold text-gray-950">People</h3>
              <div>
                <button
                  type="button"
                  disabled={savingCollab}
                  onClick={() => {
                    const name = (fullName || currentUser?.name || '').trim() || 'Primary Portfolio';
                    const alreadyLinked = collaborators.some(
                      (c) =>
                        (currentUser?.id && c.linkedUserId === currentUser.id) ||
                        (c.name || '').trim().toLowerCase() === name.toLowerCase()
                    );
                    if (alreadyLinked) {
                      setCollabError('');
                      setCollabNotice('Your primary portfolio is already linked in People.');
                      return;
                    }
                    const linkedBio = primaryRole
                      ? `${primaryRole} · Primary Creator Portfolio (Linked)`
                      : 'Primary Creator Portfolio (Linked)';
                    handleAddCollaboratorPerson(name, linkedBio, currentUser?.id || null);
                  }}
                  className="inline-flex items-center px-3.5 py-2 rounded-lg border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 text-xs font-medium text-gray-800 disabled:opacity-60"
                >
                  Link my portfolio
                </button>
              </div>

              {collabError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {collabError}
                </div>
              )}
              {collabNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                  {collabNotice}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddCollaboratorPerson(collabName, collabBio);
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <input
                  type="text"
                  value={collabName}
                  onChange={(e) => {
                    setCollabName(e.target.value);
                    if (collabError) setCollabError('');
                  }}
                  placeholder="Collaborator name"
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white"
                />
                <input
                  type="text"
                  value={collabBio}
                  onChange={(e) => {
                    setCollabBio(e.target.value);
                    if (collabError) setCollabError('');
                  }}
                  placeholder="Role (required)"
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={savingCollab || !collabName.trim() || !collabBio.trim()}
                    className="theme-btn-primary text-white font-medium px-4 py-2 rounded-lg text-xs sm:text-sm shrink-0 disabled:opacity-60"
                  >
                    {savingCollab ? 'Saving...' : editingCollabId ? 'Save person' : '+ Add person'}
                  </button>
                  {editingCollabId && (
                    <button
                      type="button"
                      onClick={cancelEditCollaborator}
                      className="px-3 py-2 rounded-lg border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              {collaborators.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {collaborators.map((c) => (
                    <div
                      key={c.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs ${
                        editingCollabId === c.id
                          ? 'bg-blue-50/70 border-blue-300'
                          : 'bg-gray-50 border-gray-200'
                      }`}
                    >
                      <span className="font-semibold text-gray-900">{c.name}</span>
                      {c.bio && <span className="text-gray-500">· {c.bio}</span>}
                      <div className="inline-flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          onClick={() => startEditCollaborator(c)}
                          title="Edit"
                          aria-label="Edit"
                          className="p-1 rounded text-gray-400 hover:text-gray-900 hover:bg-gray-200/70 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCollaboratorPerson(c.id)}
                          title="Delete"
                          aria-label="Delete"
                          className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-7 space-y-2">
              <h3 className="text-lg font-semibold text-gray-950">Credit confirmations</h3>
              <p className="text-xs sm:text-sm text-gray-500 font-normal">
                {studioFilms.length > 0 ? `${studioFilms.length} confirmed film credit(s) synced to your portfolio.` : 'No linked credits yet.'}
              </p>
            </div>
          </div>
        )}

        {/* 6. BRIEF INBOX TAB */}
        {activeSubTab === 'briefs' && (
          <div className="w-full max-w-3xl space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-950">Brief inbox</h2>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                Incoming and sent production briefs synced with your account.
              </p>
            </div>

            {briefNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                {briefNotice}
              </div>
            )}

            <div className="pt-4 border-t border-gray-200 space-y-3">
              <h3 className="text-base font-bold text-gray-950">Received briefs ({receivedBriefs.length})</h3>
              {receivedBriefs.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500">No briefs received yet.</p>
              ) : (
                receivedBriefs.map((b) => (
                  <BriefConversationSection
                    key={b.id}
                    brief={b}
                    currentUser={currentUser}
                    mode="received"
                    isUpdatingStatus={updatingBriefStatusId === b.id}
                    onAccept={(id) => handleUpdateBriefStatus(id, 'ACCEPTED')}
                    onDecline={(id) => handleUpdateBriefStatus(id, 'DECLINED')}
                    onBriefUpdated={handleBriefUpdated}
                  />
                ))
              )}
            </div>

            <div className="pt-4 border-t border-gray-200 space-y-3">
              <h3 className="text-base font-bold text-gray-950">Sent briefs ({sentBriefs.length})</h3>
              {sentBriefs.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500">No sent briefs yet.</p>
              ) : (
                sentBriefs.map((b) => (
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
                    onDelete={handleDeleteSentBrief}
                    onBriefUpdated={handleBriefUpdated}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {/* 7. PLANS TAB */}
        {activeSubTab === 'plans' && (
          <div className="space-y-8">
            {planNotice && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs sm:text-sm font-medium">{planNotice}</div>
            )}
            {planError && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs sm:text-sm font-medium">{planError}</div>
            )}

            <MySubscriptionPanel
              activePlans={activePlans}
              planRequests={planRequests}
              entitlements={entitlements}
              galleryLimit={galleryLimit}
              activatingPlanCode={activatingPlanCode}
              onActivatePlan={handleActivatePlan}
              onCancelPlan={handleCancelPlan}
            />

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-950 mb-1.5">{activePlanHeading}</h2>
                <div className="flex items-baseline gap-2 mb-1.5">
                  <span className="text-2xl font-bold text-gray-950">{currentCreatorPlan?.price || '₹0'}</span>
                  <span className="text-gray-600 text-sm">Current creator plan · {galleryLimit} gallery photos</span>
                </div>
                {currentWorkspacePlan && (
                  <p className="text-xs text-[var(--primary-text)] font-semibold">
                    Active workspace plan: {currentWorkspacePlan.planName} ({currentWorkspacePlan.price})
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${billingCycle === 'monthly' ? 'bg-[var(--primary-color)] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('3months')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${billingCycle === '3months' ? 'bg-[var(--primary-color)] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}
              >
                3 months
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-950 mb-2">Creator Pro</h3>
                  <div className="text-2xl font-bold text-gray-950 mb-1">{billingCycle === 'monthly' ? '₹99' : '₹199'}</div>
                  <p className="text-xs text-gray-500 mb-6">{billingCycle === 'monthly' ? '1 month' : '3 months'} · 50 photos</p>
                </div>
                <button
                  type="button"
                  disabled={currentCreatorPlan?.planCode === 'CREATOR_PRO'}
                  onClick={() => handleActivatePlan('CREATOR_PRO')}
                  className="w-full theme-btn-primary text-white font-medium py-2 rounded-lg text-xs sm:text-sm disabled:opacity-50"
                >
                  {currentCreatorPlan?.planCode === 'CREATOR_PRO'
                    ? 'Currently Active'
                    : `Activate Plan (${billingCycle === 'monthly' ? '₹99' : '₹199'})`}
                </button>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-950 mb-2">Setup service</h3>
                  <div className="text-2xl font-bold text-gray-950 mb-1">{billingCycle === 'monthly' ? '₹999' : '₹199'}</div>
                  <p className="text-xs text-gray-500 mb-6">{billingCycle === 'monthly' ? 'One-time setup' : '3 months'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivatePlan('SETUP_SERVICE')}
                  className="w-full bg-white hover:bg-gray-50 text-gray-900 border border-gray-200 font-medium py-2 rounded-lg text-xs sm:text-sm"
                >
                  {`Activate Plan (${billingCycle === 'monthly' ? '₹999' : '₹199'})`}
                </button>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-950 mb-2">Production workspace</h3>
                  <div className="text-2xl font-bold text-gray-950 mb-1">{billingCycle === 'monthly' ? '₹2,999' : '₹4,999'}</div>
                  <p className="text-xs text-gray-500 mb-6">{billingCycle === 'monthly' ? '1 month' : '3 months'} · 250 photos</p>
                </div>
                <button
                  type="button"
                  disabled={currentWorkspacePlan?.planCode === 'PRODUCTION_WORKSPACE'}
                  onClick={() => handleActivatePlan('PRODUCTION_WORKSPACE')}
                  className="w-full theme-btn-primary text-white font-medium py-2 rounded-lg text-xs sm:text-sm disabled:opacity-50"
                >
                  {currentWorkspacePlan?.planCode === 'PRODUCTION_WORKSPACE'
                    ? 'Currently Active'
                    : `Activate Plan (${billingCycle === 'monthly' ? '₹2,999' : '₹4,999'})`}
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200 space-y-3">
              <h3 className="text-lg font-bold text-gray-950">Your plan requests</h3>
              {planRequests.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500">No plan requests yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {planRequests.map((req) => (
                    <div key={req.id} className="p-4 rounded-xl border border-gray-200 bg-white space-y-2 text-sm">
                      {editingPlanId === req.id ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select value={editingPlanData.billingCycle} onChange={(e) => setEditingPlanData({ ...editingPlanData, billingCycle: e.target.value })} className={inputClass}>
                              <option value="monthly">Monthly</option>
                              <option value="threeMonths">3 months</option>
                            </select>
                            <input type="text" value={editingPlanData.phone} onChange={(e) => setEditingPlanData({ ...editingPlanData, phone: e.target.value })} placeholder="Phone" className={inputClass} />
                          </div>
                          <input type="text" value={editingPlanData.portfolioLinks} onChange={(e) => setEditingPlanData({ ...editingPlanData, portfolioLinks: e.target.value })} placeholder="Portfolio links" className={inputClass} />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => handleSavePlanEdit(req.id)} className="px-3 py-1 bg-[var(--primary-color)] text-white rounded text-xs">Save</button>
                            <button type="button" onClick={() => setEditingPlanId(null)} className="px-3 py-1 border rounded text-xs">Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-gray-950">{req.planName}</span>
                            <span className="text-xs text-gray-500 ml-2">
                              {req.billingCycle} · {req.price}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                              req.status === 'ACTIVE' || req.status === 'APPROVED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : req.status === 'PENDING'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : req.status === 'REJECTED'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}>
                              {req.status}
                            </span>
                            {(req.status === 'ACTIVE' || req.status === 'PENDING') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPlanId(req.id);
                                    setEditingPlanData({
                                      billingCycle: req.billingCycle || 'monthly',
                                      phone: req.phone || '',
                                      portfolioLinks: req.portfolioLinks || '',
                                      notes: req.notes || '',
                                    });
                                  }}
                                  className="text-gray-600 hover:text-gray-950 font-medium"
                                >
                                  Edit
                                </button>
                                <button type="button" onClick={() => handleCancelPlan(req.id)} className="text-red-600 hover:underline font-medium">Cancel</button>
                              </>
                            )}
                            {(req.status === 'CANCELLED' || req.status === 'EXPIRED' || req.status === 'REJECTED') && (
                              <button type="button" onClick={() => handleDeletePlanHistory(req.id)} className="text-gray-500 hover:text-red-600">Remove</button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 8. PRIVACY & CONSENT TAB */}
        {activeSubTab === 'privacy' && (
          <div className="w-full">
            <UserPrivacyDashboard
              currentUser={currentUser}
              onOpenPolicy={onOpenPolicy}
              onOpenSupport={onOpenSupport}
              onUserUpdated={onUserUpdated}
              onAccountClosed={onAccountClosed}
            />
          </div>
        )}
      </div>

      {/* MODAL: New / Edit Film Credit */}
      {newFilmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider">FILMS &amp; CREDITS</span>
                <h3 className="text-xl font-bold text-gray-950 mt-0.5">{editingCreditId ? 'Edit Film Credit' : 'Add Film Credit'}</h3>
              </div>
              <button type="button" onClick={() => setNewFilmModal(false)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold">✕</button>
            </div>

            <form onSubmit={handleSaveFilmCredit} className="p-6 space-y-4">
              {creditError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{creditError}</div>}

              <div>
                <label className={labelClass}>Film / Project Title *</label>
                <input type="text" required value={newFilmData.title} onChange={(e) => setNewFilmData({ ...newFilmData, title: e.target.value })} placeholder="e.g. Echoes of the Valley" className={inputClass} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Format</label>
                  <select value={newFilmData.format} onChange={(e) => setNewFilmData({ ...newFilmData, format: e.target.value })} className={inputClass}>
                    <option value="Feature film">Feature film</option>
                    <option value="Short film">Short film</option>
                    <option value="Web series">Web series</option>
                    <option value="Documentary">Documentary</option>
                    <option value="Music video">Music video</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Year</label>
                  <input type="text" value={newFilmData.year} onChange={(e) => setNewFilmData({ ...newFilmData, year: e.target.value })} placeholder="2026" className={inputClass} />
                </div>
              </div>

              <div>
                <label className={labelClass}>Your Role / Credit *</label>
                <input type="text" required value={newFilmData.role} onChange={(e) => setNewFilmData({ ...newFilmData, role: e.target.value })} placeholder="e.g. Director, Producer, Cinematographer" className={inputClass} />
              </div>

              <div>
                <label className={labelClass}>Link to watch (optional)</label>
                <input type="url" value={newFilmData.watchLink} onChange={(e) => setNewFilmData({ ...newFilmData, watchLink: e.target.value })} placeholder="https://..." className={inputClass} />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setNewFilmModal(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-xs sm:text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={savingCredit} className="px-5 py-2 rounded-lg theme-btn-primary text-white text-xs sm:text-sm font-medium disabled:opacity-60">
                  {savingCredit ? 'Saving...' : editingCreditId ? 'Update Credit' : 'Save Credit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Permanent Account Deletion Confirmation */}
      {showDeleteAccountModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-red-100">
            <div className="p-5 sm:p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-red-600 font-bold text-[11px] uppercase tracking-wider">PERMANENT ACTION</span>
                <h3 className="text-lg sm:text-xl font-bold text-gray-950 mt-0.5">Delete your Loopiaz account?</h3>
              </div>
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={() => setShowDeleteAccountModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmDeleteAccount} className="p-5 sm:p-6 space-y-4">
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                <p className="font-bold">This will permanently erase:</p>
                <p>Your account ({currentUser?.email || fullName}), public Discover listing, Creator Studio profile, uploaded photos/portfolio files, film credits, production projects, and briefs.</p>
              </div>

              {deleteAccountError && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {deleteAccountError}
                </div>
              )}

              <div>
                <label className={labelClass}>Type <span className="font-mono font-bold text-red-600">DELETE</span> to confirm *</label>
                <input
                  type="text"
                  required
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Current password (if you sign in with email &amp; password)</label>
                <input
                  type="password"
                  value={deleteCurrentPassword}
                  onChange={(e) => setDeleteCurrentPassword(e.target.value)}
                  placeholder="Enter password (leave blank for mobile OTP accounts)"
                  className={inputClass}
                />
              </div>

              {currentUser?.mfaEnabled && (
                <div>
                  <label className={labelClass}>Authenticator MFA code *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={deleteMfaCode}
                    onChange={(e) => setDeleteMfaCode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="6-digit MFA code"
                    className={`${inputClass} font-mono tracking-widest`}
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isDeletingAccount}
                  onClick={() => setShowDeleteAccountModal(false)}
                  className="px-4 py-2 rounded-lg border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeletingAccount || deleteConfirmText.trim() !== 'DELETE'}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
                >
                  {isDeletingAccount ? 'Deleting...' : 'Permanently Delete Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
