import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  MapPin,
  PlayCircle,
  Send,
  Share2,
  Sparkles,
  Star,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../services/api';
import { toSafeHttpUrl } from '../utils/urlSecurity';

function formatFileSize(bytes) {
  if (!bytes || Number(bytes) <= 0) return '';
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

function extractYoutubeEmbedUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    let videoId = '';
    if (u.hostname.includes('youtu.be')) {
      videoId = u.pathname.replace(/^\//, '').split('/')[0];
    } else if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.replace('/embed/', '').split('/')[0];
      } else if (u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.replace('/shorts/', '').split('/')[0];
      } else {
        videoId = u.searchParams.get('v') || '';
      }
    }
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube.com/embed/${videoId}`;
  } catch {
    return null;
  }
}

export default function PublicProfilePage({
  profileSlug,
  initialMember = null,
  currentUser,
  onBack,
  onOpenDiscover,
  onRequireAuth,
}) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  // Brief form state
  const [projectTitle, setProjectTitle] = useState('');
  const [dates, setDates] = useState('');
  const [briefLocation, setBriefLocation] = useState('');
  const [message, setMessage] = useState('');
  const [sendingBrief, setSendingBrief] = useState(false);
  const [briefSent, setBriefSent] = useState(false);
  const [briefError, setBriefError] = useState('');

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      setLoading(true);
      setAvatarLoadFailed(false);
      setNotFoundError('');
      setBriefSent(false);
      setBriefError('');

      const targetSlug = (profileSlug || initialMember?.name || '').trim();
      const res = await api.getPublicProfile(targetSlug);
      if (!active) return;

      if (res.success && res.profile) {
        setProfile(res.profile);
      } else if (initialMember) {
        // Immediate fallback from clicked card data if backend lookup missed by name
        setProfile({
          profileType: initialMember.statusText ? 'LEGEND' : 'CREATOR',
          crewMemberId: initialMember.id || null,
          userId: initialMember.userId || null,
          name: initialMember.name,
          role: initialMember.role || initialMember.department || 'CREATOR',
          primaryRole: initialMember.department || initialMember.role || 'Creator',
          department: initialMember.department || initialMember.role || 'Creator',
          secondaryRoles: initialMember.secondaryRoles || [],
          pageLink: initialMember.pageLink || '',
          location: initialMember.location || initialMember.cinema || '',
          languages: initialMember.languages || '',
          bio: initialMember.bio || '',
          avatarUrl: initialMember.avatarUrl || initialMember.avatar || '',
          spritePos: initialMember.spritePos || '',
          showreelUrl: initialMember.showreelUrl || '',
          credits: initialMember.credits || initialMember.notableWorks || '',
          notableWorks: initialMember.notableWorks || '',
          awards: initialMember.awards || '',
          statusText: initialMember.statusText || '',
          experienceYears: initialMember.experienceYears || null,
          experienceLabel: initialMember.experience || '',
          ratePerDay: initialMember.ratePerDay || initialMember.rate || '',
          rating: initialMember.rating || 5.0,
          registered: initialMember.registered !== false && initialMember.isRegistered !== false,
          availableForWork: initialMember.availableForWork !== false,
          experiences: initialMember.experiences || [],
          youtubeVideos: initialMember.youtubeVideos || [],
          galleryPhotos: initialMember.galleryPhotos || [],
          filmCredits: initialMember.filmCredits || [],
          portfolioItems: initialMember.portfolioItems || [],
          socialLinks: initialMember.socialLinks || {},
        });
      } else {
        setProfile(null);
        setNotFoundError(res.error || 'We could not find a creator profile matching this URL.');
      }
      setLoading(false);
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [profileSlug, initialMember]);

  const displayName = profile?.name || profileSlug || 'Profile';
  const origin = 'https://loopiaz.com';
  const prettyUrl = `${origin}/${displayName}`;
  const encodedPath = `/${encodeURIComponent(displayName)}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${origin}${encodedPath}`);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSendBrief = async (e) => {
    e.preventDefault();
    setBriefError('');

    if (!currentUser) {
      if (onRequireAuth) onRequireAuth();
      return;
    }

    if (!projectTitle.trim()) {
      setBriefError('Please enter a project or production title.');
      return;
    }

    setSendingBrief(true);
    try {
      await api.sendBrief({
        recipientCrewMemberId: profile?.crewMemberId || null,
        recipientUserId: profile?.userId || null,
        recipientName: profile?.name || displayName,
        projectTitle: projectTitle.trim(),
        shootingDates: dates.trim(),
        location: briefLocation.trim(),
        message: message.trim(),
      });
      setBriefSent(true);
      setProjectTitle('');
      setDates('');
      setBriefLocation('');
      setMessage('');
    } catch (err) {
      setBriefError(err.message || 'Unable to send brief right now.');
    } finally {
      setSendingBrief(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-gray-200 p-8 animate-pulse space-y-6">
          <div className="flex items-center gap-5">
            <div className="w-24 h-24 rounded-full bg-gray-200" />
            <div className="space-y-3 flex-1">
              <div className="h-7 bg-gray-200 rounded w-1/3" />
              <div className="h-4 bg-gray-100 rounded w-1/2" />
            </div>
          </div>
          <div className="h-28 bg-gray-100 rounded-xl" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-24 bg-gray-100 rounded-xl" />
            <div className="h-24 bg-gray-100 rounded-xl" />
            <div className="h-24 bg-gray-100 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white rounded-2xl border border-gray-200 p-8 sm:p-10 text-center shadow-sm">
          <div
            className="w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary-text)' }}
          >
            <Film className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-gray-950 mb-2">Profile not found</h1>
          <p className="text-sm text-gray-600 mb-6">
            {notFoundError || `No creator page exists at /${profileSlug}.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              ← Go Back
            </button>
            <button
              type="button"
              onClick={onOpenDiscover}
              className="theme-btn-primary px-5 py-2.5 rounded-lg text-sm font-semibold"
            >
              Explore Discover
            </button>
          </div>
        </div>
      </div>
    );
  }

  const avatarResolved = resolveMediaUrl(profile.avatarUrl);
  const socialLinksObj = profile.socialLinks || {};
  const socialEntries = [
    { key: 'instagram', label: 'Instagram', url: socialLinksObj.instagram },
    { key: 'youtube', label: 'YouTube', url: socialLinksObj.youtube },
    { key: 'imdb', label: 'IMDb', url: socialLinksObj.imdb },
    { key: 'linkedin', label: 'LinkedIn', url: socialLinksObj.linkedin },
    { key: 'facebook', label: 'Facebook', url: socialLinksObj.facebook },
    { key: 'website', label: 'Website', url: socialLinksObj.website },
  ].filter((s) => s.url && s.url.trim());

  const secondaryRoles = Array.isArray(profile.secondaryRoles) ? profile.secondaryRoles : [];
  const experiences = Array.isArray(profile.experiences) ? profile.experiences : [];
  const filmCredits = Array.isArray(profile.filmCredits) ? profile.filmCredits : [];
  const portfolioItems = Array.isArray(profile.portfolioItems) ? profile.portfolioItems : [];
  const galleryPhotos = Array.isArray(profile.galleryPhotos) ? profile.galleryPhotos : [];
  const youtubeVideos = Array.isArray(profile.youtubeVideos) ? profile.youtubeVideos : [];

  const allVideos = [
    ...(profile.showreelUrl ? [{ url: profile.showreelUrl, label: 'Primary Showreel' }] : []),
    ...youtubeVideos
      .filter((u) => u && u !== profile.showreelUrl)
      .map((u, idx) => ({ url: u, label: `Featured Video ${idx + 1}` })),
  ];

  const isLegend = profile.profileType === 'LEGEND' || profile.registered === false;
  const initials = (profile.name || 'L')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Top Action & Share URL Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-800 hover:border-gray-300 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-mono text-gray-600">
            <Share2 className="w-3.5 h-3.5 text-[var(--primary-text)]" />
            <span className="truncate max-w-[280px]">{prettyUrl}</span>
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-800 hover:border-gray-300 transition-colors"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
          </button>
          <a
            href={encodedPath}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-[var(--primary-text)] hover:border-gray-300 transition-colors"
            title="Open this profile in a new browser tab"
          >
            <span>New Tab</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Hero Profile Header Card */}
      <section className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
        <div
          className="h-28 sm:h-36 w-full relative"
          style={{
            background: 'var(--gradient-hero, linear-gradient(120deg, var(--primary-color), var(--secondary-color)))',
          }}
        >
          <div className="absolute inset-0 bg-black/10" />
          <div className="absolute top-4 right-4 flex flex-wrap gap-2">
            {profile.featured && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/95 text-gray-900 text-xs font-semibold shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Featured Talent
              </span>
            )}
            {!isLegend && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold shadow-sm ${
                  profile.availableForWork
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-gray-100 text-gray-700 border border-gray-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    profile.availableForWork ? 'bg-emerald-500' : 'bg-gray-400'
                  }`}
                />
                {profile.availableForWork ? 'Available for work' : 'Currently unavailable'}
              </span>
            )}
          </div>
        </div>

        <div className="px-6 sm:px-8 pb-8 -mt-12 sm:-mt-14 relative">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-4 border-white shadow-lg bg-gray-100 flex items-center justify-center shrink-0">
                {avatarResolved && profile.spritePos ? (
                  <div
                    className="w-full h-full bg-no-repeat"
                    style={{
                      backgroundImage: `url(${avatarResolved})`,
                      backgroundSize: '420%',
                      backgroundPosition: profile.spritePos,
                    }}
                  />
                ) : avatarResolved && !avatarLoadFailed ? (
                  <img
                    src={avatarResolved}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold text-gray-700">{initials}</span>
                )}
              </div>

              <div className="pt-2 sm:pt-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--primary-soft)',
                      color: 'var(--primary-text)',
                    }}
                  >
                    {profile.primaryRole || profile.role || 'Creator'}
                  </span>
                  {secondaryRoles.map((role) => (
                    <span
                      key={role}
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700 border border-gray-200"
                    >
                      {role}
                    </span>
                  ))}
                  {profile.registered && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Verified Loopiaz Creator
                    </span>
                  )}
                  {isLegend && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      <Award className="w-3 h-3" />
                      {profile.statusText || 'Filmiaz Legend'}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
                  {profile.name}
                </h1>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-gray-600 mt-1.5">
                  {profile.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-gray-400" />
                      {profile.location}
                    </span>
                  )}
                  {profile.languages && (
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-gray-400" />
                      {profile.languages}
                    </span>
                  )}
                  {profile.rating && !isLegend && (
                    <span className="inline-flex items-center gap-1 font-semibold text-gray-800">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                      {Number(profile.rating).toFixed(1)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {toSafeHttpUrl(profile.showreelUrl) && (
              <a
                href={toSafeHttpUrl(profile.showreelUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="theme-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold shrink-0"
              >
                <PlayCircle className="w-4 h-4" />
                <span>Watch Showreel</span>
              </a>
            )}
          </div>

          {/* Quick Facts Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-gray-200">
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Department</p>
              <p className="text-sm font-bold text-gray-950 mt-0.5">{profile.department || profile.primaryRole || '—'}</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Experience</p>
              <p className="text-sm font-bold text-gray-950 mt-0.5">
                {profile.experienceLabel || (profile.experienceYears > 0 ? `${profile.experienceYears} years` : experiences.length > 0 ? `${experiences.length} ${experiences.length === 1 ? 'credit' : 'credits'}` : 'Not specified')}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Rate</p>
              <p className="text-sm font-bold text-gray-950 mt-0.5">{profile.ratePerDay || (isLegend ? 'Public Archive' : 'Flexible')}</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Page Slug</p>
              <p className="text-xs font-mono font-semibold text-gray-800 mt-1 truncate">
                {profile.pageLink || profile.name}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Full Profile Details */}
        <div className="lg:col-span-2 space-y-6">
          {/* About & Summary */}
          <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
            <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[var(--primary-text)]" />
              <span>About {profile.name}</span>
            </h2>
            <p className="text-sm sm:text-[15px] text-gray-700 leading-relaxed whitespace-pre-line">
              {profile.bio || 'No biography has been added to this profile yet.'}
            </p>

            {profile.credits && (
              <div className="pt-4 border-t border-gray-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                  {isLegend ? 'Notable Works' : 'Credits Summary'}
                </h3>
                <p className="text-sm text-gray-800 whitespace-pre-line leading-relaxed">
                  {profile.credits}
                </p>
              </div>
            )}

            {profile.awards && (
              <div className="pt-4 border-t border-gray-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                  Awards &amp; Recognition
                </h3>
                <p className="text-sm text-gray-800 leading-relaxed">{profile.awards}</p>
              </div>
            )}
          </section>

          {/* Experience Timeline */}
          {experiences.length > 0 && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
              <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[var(--primary-text)]" />
                <span>Production Experience</span>
              </h2>
              <div className="space-y-3">
                {experiences.map((exp, idx) => (
                  <div
                    key={exp.id || idx}
                    className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-gray-950">{exp.title || 'Untitled Project'}</h3>
                      <p className="text-xs text-gray-600 mt-0.5">
                        {[exp.role, exp.format, exp.year].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {toSafeHttpUrl(exp.watchLink) && (
                      <a
                        href={toSafeHttpUrl(exp.watchLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-text)] hover:underline"
                      >
                        <span>Watch</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Film Credits */}
          {filmCredits.length > 0 && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
              <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
                <Film className="w-5 h-5 text-[var(--primary-text)]" />
                <span>Filmography &amp; Credits</span>
              </h2>
              <div className="space-y-3">
                {filmCredits.map((credit) => (
                  <div
                    key={credit.id}
                    className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-bold text-gray-950">{credit.title}</span>
                        <span className="text-xs text-gray-600 ml-2">
                          {[credit.role, credit.format, credit.releaseYear].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                      {toSafeHttpUrl(credit.watchLink) && (
                        <a
                          href={toSafeHttpUrl(credit.watchLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-text)] hover:underline"
                        >
                          <span>Watch</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    {credit.notes && <p className="text-xs text-gray-600">{credit.notes}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Full Profile Details Overview (for Creator profiles) */}
          {!isLegend && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
              <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--primary-text)]" />
                <span>All Profile Details</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Full name</p>
                  <p className="font-semibold text-gray-950">{profile.name || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Primary role</p>
                  <p className="font-semibold text-gray-950">{profile.primaryRole || profile.role || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Secondary roles</p>
                  <p className="font-medium text-gray-950">{secondaryRoles.length > 0 ? secondaryRoles.join(', ') : '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Location</p>
                  <p className="font-medium text-gray-950">{profile.location || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Languages</p>
                  <p className="font-medium text-gray-950">{profile.languages || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Page link</p>
                  <p className="font-mono text-xs text-gray-800 break-all">{profile.pageLink || profile.name || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Availability</p>
                  <p className="font-medium text-gray-950">
                    {profile.availableForWork ? 'Available for work' : 'Currently unavailable'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Experience</p>
                  <p className="font-medium text-gray-950">
                    {profile.experienceLabel || (profile.experienceYears > 0 ? `${profile.experienceYears} years` : experiences.length > 0 ? `${experiences.length} ${experiences.length === 1 ? 'credit' : 'credits'}` : 'Not specified')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Day rate</p>
                  <p className="font-medium text-gray-950">{profile.ratePerDay || 'Flexible'}</p>
                </div>
              </div>
            </section>
          )}

          {/* Portfolio Work (Images, MP4/WebM/MOV Videos, PDFs, External URLs) */}
          {(!isLegend || portfolioItems.length > 0) && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-[var(--primary-text)]" />
                    <span>Portfolio Work ({portfolioItems.length})</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Images, MP4/WebM/MOV videos, PDFs, and external work links shared by {profile.name}.
                  </p>
                </div>
              </div>

              {portfolioItems.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500">
                  No portfolio work uploaded or linked yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {portfolioItems.map((item, idx) => {
                    const href = item.sourceType === 'UPLOAD'
                      ? resolveMediaUrl(item.fileUrl || item.externalUrl)
                      : resolveMediaUrl(item.externalUrl || item.fileUrl);
                    const normalizedType = (item.itemType || '').toUpperCase();
                    const isImage = normalizedType === 'IMAGE' || /\.(png|jpe?g|webp|gif)$/i.test(href);
                    const isVideo = normalizedType === 'VIDEO' || /\.(mp4|webm|mov)$/i.test(href);
                    const isPdf = normalizedType === 'DOCUMENT' || item.mimeType === 'application/pdf' || /\.pdf(\?.*)?$/i.test(href);
                    const ytEmbed = extractYoutubeEmbedUrl(href);
                    const sizeText = formatFileSize(item.fileSize);

                    return (
                      <div
                        key={item.id || idx}
                        className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden flex flex-col justify-between"
                      >
                        {/* Inline Rich Media Preview */}
                        {isImage && href && (
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto({ imgSrc: href, caption: item.description || item.title })}
                            className="block w-full h-44 bg-gray-100 overflow-hidden group"
                          >
                            <img
                              src={href}
                              alt={item.title || 'Portfolio image'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>
                        )}
                        {isVideo && href && !ytEmbed && (
                          <div className="w-full bg-black">
                            <video
                              src={href}
                              controls
                              preload="metadata"
                              className="w-full h-44 object-contain bg-black"
                            />
                          </div>
                        )}
                        {ytEmbed && (
                          <div className="aspect-video bg-black">
                            <iframe
                              src={ytEmbed}
                              title={item.title || 'Portfolio video'}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        )}
                        {isPdf && href && (
                          <div className="px-4 pt-4 pb-1 flex items-center gap-3">
                            <div
                              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary-text)' }}
                            >
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-gray-900 truncate">
                                {item.originalFilename || item.title || 'Document.pdf'}
                              </p>
                              <p className="text-[11px] text-gray-500">
                                PDF Document{sizeText ? ` · ${sizeText}` : ''}
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-sm font-bold text-gray-950 truncate">{item.title}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-gray-200 text-gray-700 shrink-0">
                                {normalizedType || 'WORK'}{item.sourceType ? ` · ${item.sourceType}` : ''}
                              </span>
                            </div>
                            {item.description && (
                              <p className="text-xs text-gray-600 leading-relaxed">{item.description}</p>
                            )}
                            {!isPdf && (item.originalFilename || sizeText) && (
                              <p className="text-[11px] text-gray-500 mt-1 truncate">
                                {[item.originalFilename, sizeText].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>

                          {href && (
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              {isPdf && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxPhoto({ pdfSrc: href, title: item.title || item.originalFilename || 'PDF Preview', caption: item.description })}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-text)] hover:underline"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Preview PDF</span>
                                </button>
                              )}
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-text)] hover:underline"
                              >
                                {normalizedType === 'URL' && <Link2 className="w-3.5 h-3.5" />}
                                <span>Open {isPdf ? 'PDF' : isVideo ? 'Video' : isImage ? 'Image' : 'Work'}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Showreel & Videos */}
          {allVideos.length > 0 && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
              <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
                <Video className="w-5 h-5 text-[var(--primary-text)]" />
                <span>Showreel &amp; Videos</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {allVideos.map((vid, idx) => {
                  const embedUrl = extractYoutubeEmbedUrl(vid.url);
                  return (
                    <div key={`${vid.url}-${idx}`} className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50">
                      {embedUrl ? (
                        <div className="aspect-video bg-black">
                          <iframe
                            src={embedUrl}
                            title={vid.label}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : (
                        <div className="p-4 flex items-center justify-between">
                          <span className="text-xs font-medium text-gray-700 truncate">{vid.url}</span>
                          {toSafeHttpUrl(vid.url) && (
                            <a
                              href={toSafeHttpUrl(vid.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-[var(--primary-text)] hover:underline shrink-0 ml-2"
                            >
                              Open ↗
                            </a>
                          )}
                        </div>
                      )}
                      <div className="px-3.5 py-2 flex items-center justify-between text-xs text-gray-700 border-t border-gray-200">
                        <span className="font-semibold">{vid.label}</span>
                        {toSafeHttpUrl(vid.url) && (
                          <a
                            href={toSafeHttpUrl(vid.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[var(--primary-text)] hover:underline"
                          >
                            Source ↗
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Photo Gallery */}
          {(!isLegend || galleryPhotos.length > 0) && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 space-y-4">
              <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-[var(--primary-text)]" />
                <span>Photo Gallery ({galleryPhotos.length})</span>
              </h2>
              {galleryPhotos.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500">
                  No gallery photos uploaded yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {galleryPhotos.map((photo, idx) => {
                    const imgSrc = resolveMediaUrl(photo.imageUrl);
                    return (
                      <button
                        key={photo.id || idx}
                        type="button"
                        onClick={() => setLightboxPhoto({ ...photo, imgSrc })}
                        className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-100 text-left"
                      >
                        <img
                          src={imgSrc}
                          alt={photo.caption || photo.originalFilename || `${profile.name} photo ${idx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {photo.caption && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2.5">
                            <p className="text-[11px] text-white line-clamp-1">{photo.caption}</p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Sidebar: Social Links & Project Brief */}
        <aside className="space-y-6">
          {/* Social Links Card */}
          {socialEntries.length > 0 && (
            <section className="bg-white rounded-2xl border border-gray-200 p-6 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900">
                External Profiles &amp; Socials
              </h2>
              <div className="space-y-2">
                {socialEntries.filter((item) => toSafeHttpUrl(item.url)).map((item) => (
                  <a
                    key={item.key}
                    href={toSafeHttpUrl(item.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:border-gray-300 text-sm font-medium text-gray-900 transition-colors"
                  >
                    <span>{item.label}</span>
                    <ExternalLink className="w-4 h-4 text-[var(--primary-text)]" />
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* Send Project Brief / Inquiry */}
          <section className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-950 flex items-center gap-2">
              <Send className="w-4 h-4 text-[var(--primary-text)]" />
              <span>Send Project Brief</span>
            </h2>

            {isLegend ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                This is a curated Filmiaz public tribute profile ({profile.name}) and does not accept direct inbox briefs on Loopiaz.
              </div>
            ) : briefSent ? (
              <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-emerald-900">Brief delivered to {profile.name}</p>
                <p className="text-xs text-emerald-800">
                  They will respond to you in the Studio Brief Inbox.
                </p>
                <button
                  type="button"
                  onClick={() => setBriefSent(false)}
                  className="text-xs font-semibold text-emerald-800 underline pt-1"
                >
                  Send another brief
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendBrief} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Project / Production Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g. Coastal Echoes (Feature Film)"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Shoot Dates
                    </span>
                  </label>
                  <input
                    type="text"
                    value={dates}
                    onChange={(e) => setDates(e.target.value)}
                    placeholder="e.g. Oct 12 – Oct 28, 2026"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={briefLocation}
                    onChange={(e) => setBriefLocation(e.target.value)}
                    placeholder="e.g. Chennai / Bengaluru"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Role / Brief Details
                  </label>
                  <textarea
                    rows="3"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share synopsis, schedule, or collaboration details..."
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                {briefError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {briefError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={sendingBrief}
                  className="theme-btn-primary w-full py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
                >
                  {sendingBrief
                    ? 'Sending...'
                    : currentUser
                      ? 'Send Project Brief'
                      : 'Sign In to Send Brief'}
                </button>
              </form>
            )}
          </section>
        </aside>
      </div>

      {/* Photo / PDF Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              aria-label="Close lightbox"
            >
              <X className="w-5 h-5" />
            </button>
            {lightboxPhoto.pdfSrc ? (
              <div className="bg-white rounded-xl overflow-hidden shadow-2xl">
                <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                  <span className="text-sm font-bold text-gray-900 truncate">{lightboxPhoto.title || 'PDF Preview'}</span>
                  <a
                    href={lightboxPhoto.pdfSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-[var(--primary-text)] hover:underline"
                  >
                    Open in new tab ↗
                  </a>
                </div>
                <iframe
                  src={lightboxPhoto.pdfSrc}
                  title={lightboxPhoto.title || 'PDF Preview'}
                  className="w-full h-[78vh] bg-gray-100"
                />
              </div>
            ) : (
              <img
                src={lightboxPhoto.imgSrc}
                alt={lightboxPhoto.caption || 'Gallery preview'}
                className="w-full max-h-[82vh] object-contain rounded-xl bg-black"
              />
            )}
            {lightboxPhoto.caption && (
              <p className="text-sm text-white/90 text-center mt-3">{lightboxPhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
