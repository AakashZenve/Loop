import { DEPARTMENTS, CRAFTS } from '../data/mockData';

const envOrigin = import.meta.env.VITE_BACKEND_ORIGIN;
export const BACKEND_ORIGIN =
  typeof envOrigin === 'string' && envOrigin.trim().length > 0
    ? envOrigin.trim().replace(/\/+$/, '')
    : import.meta.env.DEV
      ? 'http://localhost:8080'
      : '';
const API_BASE_URL = `${BACKEND_ORIGIN}/api`;

/**
 * Resolves relative backend media paths (e.g. /uploads/profile-photos/...) to full backend URLs.
 */
export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  if (url.startsWith('/uploads/')) {
    return `${BACKEND_ORIGIN}${url}`;
  }
  if (url.startsWith('uploads/')) {
    return `${BACKEND_ORIGIN}/${url}`;
  }
  return url;
}

function readCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const match = document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
}

function getAuthHeaders(extra = {}, method = 'GET') {
  const upperMethod = String(method || 'GET').toUpperCase();
  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(upperMethod);
  const csrf = isMutating ? readCookie('XSRF-TOKEN') : '';
  return {
    ...(csrf ? { 'X-CSRF-TOKEN': csrf } : {}),
    ...extra,
  };
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function handleUnauthorizedIfNeeded(status) {
  if (status === 401) {
    // Clean up any legacy client-side auth storage entries
    try {
      localStorage.removeItem('loopiaz_token');
      localStorage.removeItem('loopiaz_user');
    } catch {}
    window.dispatchEvent(new CustomEvent('loopiaz:auth-expired'));
  }
}

let refreshInFlight = null;
let sessionCheckInFlight = null;
async function tryRefreshSession() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders({ Accept: 'application/json', 'Content-Type': 'application/json' }, 'POST'),
        body: '{}',
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * Authenticated / JSON request helper using HttpOnly cookies + CSRF token (throws structured Error on failure).
 */
async function requestJson(endpoint, options = {}, networkErrorMsg = 'Network error. Please verify the backend server is running.') {
  const method = options.method || 'GET';
  const doFetch = () =>
    fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers: getAuthHeaders(
        {
          Accept: 'application/json',
          ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers || {}),
        },
        method
      ),
    });

  let res;
  try {
    res = await doFetch();
    if (res.status === 401 && !endpoint.startsWith('/auth/refresh') && !endpoint.startsWith('/auth/login')) {
      const refreshed = await tryRefreshSession();
      if (refreshed) {
        res = await doFetch();
      }
    }
  } catch {
    throw new Error(networkErrorMsg);
  }

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    handleUnauthorizedIfNeeded(res.status);
    const err = new Error(data?.error || `Request failed (${res.status}).`);
    err.status = res.status;
    err.fieldErrors = data?.fieldErrors || {};
    err.data = data;
    throw err;
  }
  return data;
}

/**
 * Public read-only API helper with graceful fallback when backend is offline.
 */
async function fetchWithFallback(endpoint, fallbackData, options = {}) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const headers = getAuthHeaders(
      {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
      options.method || 'GET'
    );

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    return { data, source: 'backend' };
  } catch (err) {
    return { data: fallbackData, source: 'mock', error: err.message };
  }
}

export const api = {
  // ==================== AUTH ====================
  login: async ({ email, password }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server. Please verify the backend is running.' };
    }

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return { success: false, error: data?.error || 'Invalid email or password.' };
    }
    return {
      success: true,
      user: data?.user,
      mfaRequired: Boolean(data?.mfaRequired),
      mfaSetupRequired: Boolean(data?.mfaSetupRequired),
      mfaChallengeToken: data?.mfaChallengeToken || '',
    };
  },

  verifyMfa: async ({ mfaChallengeToken, code }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/mfa/verify`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mfaChallengeToken, code }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server.' };
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return { success: false, error: data?.error || 'Invalid authenticator code.' };
    }
    return { success: true, user: data?.user };
  },

  setupMfa: () =>
    requestJson('/auth/mfa/setup', { method: 'POST', body: '{}' }, 'Unable to initialize MFA setup.'),

  enableMfa: (code) =>
    requestJson('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) }, 'Unable to verify MFA code.'),

  sendPasswordResetOtp: async ({ email, phone, countryCode }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/password-reset/send-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, phone, countryCode }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server.' };
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return { success: false, error: data?.error || 'Could not send password reset OTP.' };
    }
    return { success: true, ...data };
  },

  confirmPasswordResetByOtp: async ({ email, phone, countryCode, otp, newPassword }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/password-reset/confirm`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, phone, countryCode, otp, newPassword }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server.' };
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return { success: false, error: data?.error || 'Password reset failed.' };
    }
    return { success: true, message: data?.message };
  },

  register: async ({ name, email, password, phone, location, role, department, consentAccepted, privacyPolicyVersion, termsVersion }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password,
          phone,
          location,
          role,
          department,
          consentAccepted,
          privacyPolicyVersion,
          termsVersion,
        }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server. Please verify the backend is running.' };
    }

    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return { success: false, error: data?.error || 'Registration failed.' };
    }
    return { success: true, user: data?.user };
  },

  getPhoneAuthStatus: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/phone/config`, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      const data = await parseJsonSafe(res);
      if (res.ok && data) return data;
    } catch {}
    return { success: false, enabled: true, twilioConfigured: false, mode: 'unconfigured', defaultCountryCode: '+91' };
  },

  sendPhoneOtp: async ({ phone, countryCode, purpose = 'auto' }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/phone/send-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone, countryCode, purpose }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server. Please verify the backend is running.' };
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return {
        success: false,
        error: data?.error || 'Unable to send OTP.',
      };
    }
    return { success: true, ...data };
  },

  verifyPhoneLogin: async ({ phone, countryCode, otp }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/phone/verify-login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone, countryCode, otp }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server. Please verify the backend is running.' };
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return {
        success: false,
        needsRegistration: Boolean(data?.needsRegistration),
        error: data?.error || 'OTP verification failed.',
      };
    }
    return {
      success: true,
      user: data?.user,
      mfaRequired: Boolean(data?.mfaRequired),
      mfaSetupRequired: Boolean(data?.mfaSetupRequired),
      mfaChallengeToken: data?.mfaChallengeToken || '',
    };
  },

  registerWithPhone: async ({ phone, countryCode, otp, name, email, location, role, department, consentAccepted, privacyPolicyVersion, termsVersion }) => {
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/phone/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          phone,
          countryCode,
          otp,
          name,
          email,
          location,
          role,
          department,
          consentAccepted,
          privacyPolicyVersion,
          termsVersion,
        }),
      });
    } catch {
      return { success: false, error: 'Unable to reach the server. Please verify the backend is running.' };
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      return {
        success: false,
        alreadyExists: Boolean(data?.alreadyExists),
        error: data?.error || 'Mobile registration failed.',
      };
    }
    return { success: true, user: data?.user };
  },

  getCurrentUser: async () => {
    if (sessionCheckInFlight) return sessionCheckInFlight;
    sessionCheckInFlight = (async () => {
      try {
        let res = await fetch(`${API_BASE_URL}/auth/session`, {
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return null;
        let data = await parseJsonSafe(res);
        if (data?.authenticated && data?.user) {
          return data.user;
        }
        if (data?.canRefresh) {
          const refreshed = await tryRefreshSession();
          if (refreshed) {
            res = await fetch(`${API_BASE_URL}/auth/session`, {
              credentials: 'include',
              headers: { Accept: 'application/json' },
            });
            if (res.ok) {
              data = await parseJsonSafe(res);
              return data?.user || null;
            }
          }
        }
      } catch {}
      return null;
    })();
    try {
      return await sessionCheckInFlight;
    } finally {
      sessionCheckInFlight = null;
    }
  },

  logout: async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders({}, 'POST'),
      });
    } catch {}
    try {
      localStorage.removeItem('loopiaz_token');
      localStorage.removeItem('loopiaz_user');
      localStorage.removeItem('loopiaz_studio_profile');
    } catch {}
    return { success: true };
  },

  changePassword: (currentPassword, newPassword) =>
    requestJson('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }, 'Unable to update password.'),

  logoutAll: () =>
    requestJson('/auth/logout-all', { method: 'POST', body: '{}' }, 'Unable to sign out from all sessions.'),

  deleteAccount: async ({ confirmation, currentPassword, mfaCode }) => {
    const res = await requestJson(
      '/auth/account',
      {
        method: 'DELETE',
        body: JSON.stringify({ confirmation, currentPassword, mfaCode }),
      },
      'Unable to permanently delete your account right now.'
    );
    try {
      localStorage.removeItem('loopiaz_token');
      localStorage.removeItem('loopiaz_user');
      localStorage.removeItem('loopiaz_studio_profile');
    } catch {}
    return res;
  },

  // ==================== STUDIO PROFILE & GALLERY ====================
  getStudioProfile: () =>
    requestJson('/studio/profile', { method: 'GET' }, 'Network error while loading your Studio profile.'),

  updateStudioProfile: async (profilePayload) => {
    return requestJson(
      '/studio/profile',
      { method: 'PUT', body: JSON.stringify(profilePayload) },
      'Network error while saving your profile. Please retry.'
    );
  },

  uploadProfilePhoto: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson(
      '/studio/profile/photo',
      { method: 'POST', body: formData },
      'Network error while uploading profile photo.'
    );
  },

  uploadProfilePhotoFromUrl: async (url) => {
    return requestJson(
      '/studio/profile/photo/url',
      { method: 'POST', body: JSON.stringify({ url }) },
      'Network error while importing profile photo from URL.'
    );
  },

  deleteProfilePhoto: async () => {
    return requestJson(
      '/studio/profile/photo',
      { method: 'DELETE' },
      'Network error while removing profile photo.'
    );
  },

  getGalleryPhotos: () =>
    requestJson('/studio/gallery', { method: 'GET' }, 'Network error while loading gallery photos.'),

  uploadGalleryPhoto: (file, caption = '') => {
    const formData = new FormData();
    formData.append('file', file);
    if (caption) formData.append('caption', caption);
    return requestJson(
      '/studio/gallery',
      { method: 'POST', body: formData },
      'Network error while uploading gallery photo.'
    );
  },

  uploadGalleryPhotoFromUrl: (url, caption = '') =>
    requestJson(
      '/studio/gallery/url',
      { method: 'POST', body: JSON.stringify({ url, caption }) },
      'Network error while importing gallery photo from URL.'
    ),

  reorderGalleryPhotos: (orderedIds) =>
    requestJson(
      '/studio/gallery/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      'Network error while reordering gallery photos.'
    ),

  deleteGalleryPhoto: (photoId) =>
    requestJson(`/studio/gallery/${photoId}`, { method: 'DELETE' }, 'Network error while deleting gallery photo.'),

  // ==================== PORTFOLIO WORK ====================
  getPortfolioItems: () =>
    requestJson('/portfolio', { method: 'GET' }, 'Network error while loading portfolio work.'),

  uploadPortfolioWork: (file, title = '', description = '') => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);
    if (description) formData.append('description', description);
    return requestJson(
      '/portfolio/upload',
      { method: 'POST', body: formData },
      'Network error while uploading portfolio file.'
    );
  },

  addPortfolioUrl: (payload) =>
    requestJson('/portfolio', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while saving portfolio link.'),

  updatePortfolioItem: (id, payload) =>
    requestJson(`/portfolio/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating portfolio item.'),

  deletePortfolioItem: (id) =>
    requestJson(`/portfolio/${id}`, { method: 'DELETE' }, 'Network error while deleting portfolio item.'),

  // ==================== FILM CREDITS & COLLABORATORS ====================
  getFilmCredits: () =>
    requestJson('/credits', { method: 'GET' }, 'Network error while loading film credits.'),

  createFilmCredit: (payload) =>
    requestJson('/credits', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while saving film credit.'),

  updateFilmCredit: (id, payload) =>
    requestJson(`/credits/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating film credit.'),

  deleteFilmCredit: (id) =>
    requestJson(`/credits/${id}`, { method: 'DELETE' }, 'Network error while deleting film credit.'),

  getCollaborators: () =>
    requestJson('/collaborators', { method: 'GET' }, 'Network error while loading collaborators.'),

  addCollaborator: (payload) =>
    requestJson('/collaborators', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while adding collaborator.'),

  updateCollaborator: (id, payload) =>
    requestJson(`/collaborators/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating collaborator.'),

  deleteCollaborator: (id) =>
    requestJson(`/collaborators/${id}`, { method: 'DELETE' }, 'Network error while removing collaborator.'),

  // ==================== DEPARTMENTS, CRAFTS, CREW ====================
  getDepartments: async () => {
    const res = await fetchWithFallback('/departments', DEPARTMENTS);
    return res.data;
  },

  getCrafts: async () => {
    const res = await fetchWithFallback('/crafts', CRAFTS);
    return res.data;
  },

  getCrew: async (params = {}) => {
    let endpoint = '/crew';
    const queryParts = [];
    if (params.department) queryParts.push(`department=${encodeURIComponent(params.department)}`);
    if (params.location) queryParts.push(`location=${encodeURIComponent(params.location)}`);
    if (params.query) queryParts.push(`query=${encodeURIComponent(params.query)}`);
    if (queryParts.length > 0) endpoint += `?${queryParts.join('&')}`;

    const res = await fetchWithFallback(endpoint, []);
    return Array.isArray(res.data) ? res.data : [];
  },

  createCrewMember: async (crewData) => {
    const data = await requestJson('/crew', {
      method: 'POST',
      body: JSON.stringify(crewData),
    }, 'Network error while creating your free page.');
    return data;
  },

  getPublicProfile: async (slug) => {
    const clean = (slug || '').trim();
    if (!clean) {
      return { success: false, notFound: true, error: 'Profile name or page link is required.' };
    }

    try {
      const res = await fetch(`${API_BASE_URL}/profiles?slug=${encodeURIComponent(clean)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = await parseJsonSafe(res);
      if (res.ok && data?.profile) {
        return { success: true, source: 'backend', profile: data.profile };
      }
      if ((res.status === 404 || res.status === 400) && data?.success === false) {
        return { success: false, notFound: true, error: data?.error || `No profile found for "${clean}".` };
      }
    } catch {
      // Backend offline or endpoint unavailable — fall back to crew/filmiaz endpoints and mock data
    }

    const norm = (v) =>
      String(v || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    const compact = (v) =>
      String(v || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '');
    const targetNorm = norm(clean);
    const targetCompact = compact(clean);

    const isMatch = (candidate) => {
      if (!candidate) return false;
      if (String(candidate).trim().toLowerCase() === clean.toLowerCase()) return true;
      if (targetNorm && norm(candidate) === targetNorm) return true;
      return Boolean(targetCompact && compact(candidate) === targetCompact);
    };

    const crewRes = await fetchWithFallback('/crew', []);
    const crewCatalog = Array.isArray(crewRes.data) ? crewRes.data : [];
    const crewMatch = crewCatalog.find(
      (c) => isMatch(c.name) || isMatch(c.pageLink) || String(c.id) === clean
    );
    if (crewMatch) {
      return {
        success: true,
        source: crewRes.source || 'backend',
        profile: {
          profileType: 'CREATOR',
          crewMemberId: crewMatch.id,
          userId: crewMatch.userId || null,
          name: crewMatch.name,
          role: crewMatch.role,
          primaryRole: crewMatch.department || crewMatch.role,
          department: crewMatch.department,
          secondaryRoles: crewMatch.secondaryRoles || [],
          pageLink: crewMatch.pageLink || norm(crewMatch.name),
          location: crewMatch.location,
          languages: crewMatch.languages,
          bio: crewMatch.bio,
          avatarUrl: crewMatch.avatar || crewMatch.avatarUrl || '',
          coverImageUrl: crewMatch.coverImageUrl || '',
          showreelUrl: crewMatch.showreelUrl || '',
          rating: crewMatch.rating,
          experienceYears: crewMatch.experienceYears || null,
          experienceLabel: crewMatch.experience || '',
          ratePerDay: crewMatch.ratePerDay || crewMatch.rate || '',
          credits: crewMatch.credits || '',
          registered: crewMatch.registered !== false,
          featured: Boolean(crewMatch.featured),
          availableForWork: true,
          experiences: [],
          youtubeVideos: [],
          galleryPhotos: [],
          filmCredits: [],
          portfolioItems: [],
          socialLinks: {},
        },
      };
    }

    const legendRes = await fetchWithFallback('/filmiaz', []);
    const legendCatalog = Array.isArray(legendRes.data) ? legendRes.data : [];
    const legendMatch = legendCatalog.find((l) => isMatch(l.name));
    if (legendMatch) {
      return {
        success: true,
        source: legendRes.source || 'backend',
        profile: {
          profileType: 'LEGEND',
          legendId: legendMatch.id,
          name: legendMatch.name,
          role: legendMatch.role,
          primaryRole: legendMatch.role,
          department: legendMatch.role,
          secondaryRoles: [],
          bio: legendMatch.bio,
          avatarUrl: legendMatch.avatar || legendMatch.imageUrl || '',
          spritePos: legendMatch.spritePos || '',
          credits: legendMatch.notableWorks || '',
          notableWorks: legendMatch.notableWorks || '',
          awards: legendMatch.awards || '',
          statusText: legendMatch.statusText || 'Public profile · Not a registered member',
          registered: false,
          availableForWork: false,
          experiences: [],
          youtubeVideos: [],
          galleryPhotos: [],
          filmCredits: [],
          portfolioItems: [],
          socialLinks: {},
        },
      };
    }

    return { success: false, notFound: true, error: `No profile found for "${clean}".` };
  },

  getFilmiazProfiles: async () => {
    const res = await fetchWithFallback('/filmiaz', []);
    return Array.isArray(res.data) ? res.data : [];
  },

  // ==================== CASTING CALLS ====================
  getCastingCalls: async ({ department = '', includeClosed = false, mine = false } = {}) => {
    const params = new URLSearchParams();
    if (department) params.set('department', department);
    if (includeClosed) params.set('includeClosed', 'true');
    if (mine) params.set('mine', 'true');
    const qs = params.toString();
    const endpoint = qs ? `/casting?${qs}` : '/casting';

    if (mine) {
      return requestJson(endpoint, { method: 'GET' }, 'Network error while loading your casting calls.');
    }

    const res = await fetchWithFallback(endpoint, []);
    return Array.isArray(res.data) ? res.data : [];
  },

  createCastingCall: (payload) =>
    requestJson('/casting', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while publishing casting notice.'),

  updateCastingCall: (id, payload) =>
    requestJson(`/casting/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating casting notice.'),

  deleteCastingCall: (id) =>
    requestJson(`/casting/${id}`, { method: 'DELETE' }, 'Network error while deleting casting notice.'),

  applyToCasting: (applicationData) =>
    requestJson('/casting/apply', { method: 'POST', body: JSON.stringify(applicationData) }, 'Network error while submitting application.'),

  getCastingApplications: (castingCallId) =>
    requestJson(`/casting/${castingCallId}/applications`, { method: 'GET' }, 'Network error while loading applications.'),

  getMyCastingApplications: () =>
    requestJson('/casting/my-applications', { method: 'GET' }, 'Network error while loading your applications.'),

  selectCastingApplicant: (castingCallId, applicationId, closeJob = false) =>
    requestJson(
      `/casting/${castingCallId}/applications/${applicationId}/select`,
      { method: 'POST', body: JSON.stringify({ closeJob }) },
      'Network error while selecting applicant.'
    ),

  updateCastingApplicationStatus: (castingCallId, applicationId, status) =>
    requestJson(
      `/casting/${castingCallId}/applications/${applicationId}/status`,
      { method: 'PUT', body: JSON.stringify({ status }) },
      'Network error while updating application status.'
    ),

  // ==================== PRODUCTION WORKSPACE PROJECTS ====================
  getProjects: () =>
    requestJson('/projects', { method: 'GET' }, 'Network error while loading projects.'),

  createProject: (payload) =>
    requestJson('/projects', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while creating project.'),

  updateProject: (id, payload) =>
    requestJson(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating project.'),

  deleteProject: (id) =>
    requestJson(`/projects/${id}`, { method: 'DELETE' }, 'Network error while deleting project.'),

  // ==================== CREW BRIEFS ====================
  getBriefs: () =>
    requestJson('/briefs', { method: 'GET' }, 'Network error while loading crew briefs.'),

  sendBrief: (payload) =>
    requestJson('/briefs', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while sending brief.'),

  updateBrief: (id, payload) =>
    requestJson(`/briefs/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating brief.'),

  replyToBrief: (id, message) =>
    requestJson(`/briefs/${id}/replies`, { method: 'POST', body: JSON.stringify({ message }) }, 'Network error while sending reply.'),

  editBriefReply: (briefId, replyId, message) =>
    requestJson(`/briefs/${briefId}/replies/${replyId}`, { method: 'PUT', body: JSON.stringify({ message }) }, 'Network error while editing message.'),

  deleteBriefReply: (briefId, replyId) =>
    requestJson(`/briefs/${briefId}/replies/${replyId}`, { method: 'DELETE' }, 'Network error while deleting message.'),

  deleteBrief: (id) =>
    requestJson(`/briefs/${id}`, { method: 'DELETE' }, 'Network error while deleting brief.'),

  // ==================== PLANS, PAYMENTS & SUBSCRIPTIONS ====================
  getPaymentConfig: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/payments/config`, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      const data = await parseJsonSafe(res);
      if (res.ok && data) return data;
    } catch {}
    return { success: false, razorpayEnabled: false, razorpayKeyId: '', freeBetaAllowed: false, currency: 'INR' };
  },

  createRazorpayOrder: (payload, idempotencyKey) =>
    requestJson(
      '/payments/razorpay/order',
      {
        method: 'POST',
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
        body: JSON.stringify(payload),
      },
      'Network error while creating Razorpay payment order.'
    ),

  verifyRazorpayPayment: (payload) =>
    requestJson(
      '/payments/razorpay/verify',
      { method: 'POST', body: JSON.stringify(payload) },
      'Network error while verifying Razorpay payment.'
    ),

  getPaymentHistory: () =>
    requestJson('/payments/history', { method: 'GET' }, 'Network error while loading payment history.'),

  getPlans: () =>
    requestJson('/plans', { method: 'GET' }, 'Network error while loading plans.'),

  requestPlan: (payload) =>
    requestJson('/plans/request', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while submitting plan request.'),

  updatePlanRequest: (id, payload) =>
    requestJson(`/plans/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating plan request.'),

  cancelPlanRequest: (id) =>
    requestJson(`/plans/${id}/cancel`, { method: 'POST' }, 'Network error while cancelling plan request.'),

  deletePlanRequest: (id) =>
    requestJson(`/plans/${id}`, { method: 'DELETE' }, 'Network error while removing plan request.'),

  getStudioAnalytics: () =>
    requestJson('/studio/analytics', { method: 'GET' }, 'Network error while loading studio analytics.'),

  getWorkspaceFeatures: () =>
    requestJson('/workspace/features', { method: 'GET' }, 'Network error while loading workspace features.'),

  addWorkspaceShortlist: (payload) =>
    requestJson('/workspace/shortlists', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while saving shortlist.'),

  deleteWorkspaceShortlist: (id) =>
    requestJson(`/workspace/shortlists/${id}`, { method: 'DELETE' }, 'Network error while removing shortlist item.'),

  createWorkspaceNote: (payload) =>
    requestJson('/workspace/notes', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while saving note.'),

  deleteWorkspaceNote: (id) =>
    requestJson(`/workspace/notes/${id}`, { method: 'DELETE' }, 'Network error while deleting note.'),

  inviteWorkspaceTeammate: (payload) =>
    requestJson('/workspace/teammates', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while inviting teammate.'),

  removeWorkspaceTeammate: (id) =>
    requestJson(`/workspace/teammates/${id}`, { method: 'DELETE' }, 'Network error while removing teammate.'),

  createWorkspaceReviewLink: (payload) =>
    requestJson('/workspace/review-links', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while creating review link.'),

  deleteWorkspaceReviewLink: (id) =>
    requestJson(`/workspace/review-links/${id}`, { method: 'DELETE' }, 'Network error while revoking review link.'),

  loadRazorpayScript: () =>
    new Promise((resolve) => {
      if (typeof window !== 'undefined' && window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    }),

  activatePlanWithCheckout: async ({ payload, planLabel, user }) => {
    if (payload.planCode === 'FREE_PAGE') {
      return api.requestPlan(payload);
    }

    const cfg = await api.getPaymentConfig().catch(() => null);
    if (cfg && !cfg.razorpayEnabled && cfg.freeBetaAllowed) {
      return api.requestPlan(payload);
    }

    const sdkLoaded = await api.loadRazorpayScript();
    if (!sdkLoaded) {
      throw new Error('Could not load Razorpay Checkout SDK.');
    }
    const idempotencyKey = `${payload.planCode}-${payload.billingCycle}-${Date.now()}`;
    const order = await api.createRazorpayOrder(payload, idempotencyKey);
    return new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency || 'INR',
        name: 'Loopiaz',
        description: planLabel || payload.planCode,
        order_id: order.orderId,
        prefill: {
          name: user?.name || payload.fullName || '',
          email: user?.email || payload.email || '',
          contact: payload.phone || user?.phone || '',
        },
        handler: async (response) => {
          try {
            const verified = await api.verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            resolve(verified);
          } catch (verifyErr) {
            reject(verifyErr);
          }
        },
        modal: {
          ondismiss: () => reject(Object.assign(new Error('Payment cancelled.'), { cancelled: true })),
        },
      });
      rzp.open();
    });
  },

  // ==================== FILMS DIRECTORY ====================
  getFilms: async ({ search = '', filmType = '', language = '' } = {}) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (filmType && filmType !== 'All types') params.set('filmType', filmType);
    if (language && language !== 'All languages') params.set('language', language);
    const qs = params.toString();
    const res = await fetchWithFallback(qs ? `/films?${qs}` : '/films', []);
    return Array.isArray(res.data) ? res.data : [];
  },

  createFilm: (payload) =>
    requestJson('/films', { method: 'POST', body: JSON.stringify(payload) }, 'Network error while saving film.'),

  updateFilm: (id, payload) =>
    requestJson(`/films/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'Network error while updating film.'),

  deleteFilm: (id) =>
    requestJson(`/films/${id}`, { method: 'DELETE' }, 'Network error while deleting film.'),

  uploadFilmPoster: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson('/films/poster', { method: 'POST', body: formData }, 'Network error while uploading film poster.');
  },

  // ==================== SUPPORT & TICKETS ====================
  getSupportConfig: async () => {
    const res = await fetchWithFallback('/support/config', {
      supportEmail: 'supportloopiaz@zenvevet.com',
      projectName: 'Loopiaz',
      categories: [
        'Account Issues',
        'Login Problems',
        'Payment Issues',
        'OTP Verification Issues',
        'Technical Problems',
        'Profile Issues',
        'General Enquiries',
        'Other',
      ],
      maxAttachmentMb: 10,
      allowedExtensions: ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'txt'],
    });
    return res.data;
  },

  submitSupportTicket: ({ name, email, subject, category, description, attachment }) => {
    const formData = new FormData();
    if (name !== undefined && name !== null) formData.append('name', name);
    if (email !== undefined && email !== null) formData.append('email', email);
    formData.append('subject', subject);
    formData.append('category', category);
    formData.append('description', description);
    if (attachment) formData.append('attachment', attachment);
    return requestJson('/support/tickets', { method: 'POST', body: formData }, 'Network error while submitting support request.');
  },

  getMySupportTickets: () =>
    requestJson('/support/tickets', { method: 'GET' }, 'Network error while loading your support tickets.'),

  getSupportTicketDetail: (ticketId) =>
    requestJson(`/support/tickets/${encodeURIComponent(ticketId)}`, { method: 'GET' }, 'Network error while loading support ticket details.'),

  downloadSupportAttachment: async (ticketId, fallbackFilename = 'attachment') => {
    const res = await fetch(`${API_BASE_URL}/support/tickets/${encodeURIComponent(ticketId)}/attachment`, {
      method: 'GET',
      credentials: 'include',
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      handleUnauthorizedIfNeeded(res.status);
      const data = await parseJsonSafe(res);
      throw new Error(data?.error || 'Unable to download attachment.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // ==================== ADMIN EMAIL & SUPPORT ====================
  getAdminOverview: () =>
    requestJson('/admin/overview', { method: 'GET' }, 'Network error while loading admin overview.'),

  getAdminWelcomeStatus: (q = '') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    const qs = params.toString();
    return requestJson(qs ? `/admin/welcome-status?${qs}` : '/admin/welcome-status', { method: 'GET' }, 'Network error while loading welcome email statuses.');
  },

  getAdminEmailLogs: ({ q = '', type = 'ALL', status = 'ALL' } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (type && type !== 'ALL') params.set('type', type);
    if (status && status !== 'ALL') params.set('status', status);
    const qs = params.toString();
    return requestJson(qs ? `/admin/emails?${qs}` : '/admin/emails', { method: 'GET' }, 'Network error while loading email history.');
  },

  getAdminEmailDetail: (emailId) =>
    requestJson(`/admin/emails/${emailId}`, { method: 'GET' }, 'Network error while loading email details.'),

  retryAdminEmail: (emailId) =>
    requestJson(`/admin/emails/${emailId}/retry`, { method: 'POST' }, 'Network error while retrying email delivery.'),

  getAdminTickets: ({ q = '', status = 'ALL' } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status && status !== 'ALL') params.set('status', status);
    const qs = params.toString();
    return requestJson(qs ? `/admin/tickets?${qs}` : '/admin/tickets', { method: 'GET' }, 'Network error while loading support tickets.');
  },

  updateAdminTicket: (ticketId, payload) =>
    requestJson(`/admin/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, 'Network error while updating support ticket.'),

  getAdminSecurityOverview: () =>
    requestJson('/admin/security/overview', { method: 'GET' }, 'Network error while loading security monitoring events.'),

  // ==================== PRIVACY & USER CONSENT ====================
  getCurrentPolicies: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/privacy/policies/current`, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      const data = await parseJsonSafe(res);
      if (res.ok && data) return data;
    } catch {}
    return { success: false, policies: {} };
  },

  getMyPrivacyStatus: () =>
    requestJson('/privacy/me', { method: 'GET' }, 'Unable to load your privacy and consent settings.'),

  acceptPrivacyConsent: (payload = {}) =>
    requestJson('/privacy/consent/accept', {
      method: 'POST',
      body: JSON.stringify({ consentAccepted: true, ...payload }),
    }, 'Unable to record consent.'),

  declinePrivacyConsent: (payload = {}) =>
    requestJson('/privacy/consent/decline', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Unable to record your consent choice.'),

  exportMyPrivacyData: () =>
    requestJson('/privacy/export', { method: 'GET' }, 'Unable to export personal data.'),

  submitPrivacyRequest: (payload) =>
    requestJson('/privacy/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Unable to submit privacy request.'),

  closeMyAccount: (reason = '') =>
    requestJson('/privacy/account/close', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }, 'Unable to close account.'),

  // ==================== ADMIN PRIVACY & CONSENT ====================
  getAdminPrivacyOverview: ({ q = '', status = 'ALL', version = 'ALL' } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status && status !== 'ALL') params.set('status', status);
    if (version && version !== 'ALL') params.set('version', version);
    const qs = params.toString();
    return requestJson(
      qs ? `/admin/privacy/overview?${qs}` : '/admin/privacy/overview',
      { method: 'GET' },
      'Network error while loading consent management overview.'
    );
  },

  publishAdminPolicyUpdate: (payload) =>
    requestJson('/admin/privacy/policies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Unable to publish policy update.'),

  updateAdminPrivacyRequest: (requestId, payload) =>
    requestJson(`/admin/privacy/requests/${encodeURIComponent(requestId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, 'Unable to update privacy request.'),

  // Health check
  checkHealth: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      return res.ok;
    } catch {
      return false;
    }
  },
};
