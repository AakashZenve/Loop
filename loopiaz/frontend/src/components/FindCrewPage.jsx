import React, { useState, useMemo } from 'react';
import { resolveMediaUrl } from '../services/api';

const DEPARTMENT_ROLES = {
  Cinematography: ['Cinematographer', 'Director of Photography', 'DOP', 'Camera Operator', '1st AC', 'Gaffer'],
  Direction: ['Director', 'Assistant Director', '1st AD', '2nd AD'],
  Acting: ['Actor', 'Actress', 'Lead Actor', 'Voice Actor'],
  'Editing & Post': ['Editor', 'Colorist', 'VFX Artist'],
  'Sound & Music': ['Sound', 'Sound Designer', 'Sound Mixer', 'Music Composer'],
  Writing: ['Writer', 'Screenwriter', 'Script Supervisor'],
  Production: ['Producer', 'Executive Producer', 'Line Producer', 'Production Manager'],
  'Art & Design': ['Art director', 'Production Designer', 'Costume designer', 'Makeup Artist'],
  'Stunts & Action': ['Stunt coordinator', 'Action Director'],
};

const ROLE_ALIASES = {
  cinematographer: ['cinematographer', 'cinematography', 'director of photography', 'dop'],
  'director of photography': ['director of photography', 'cinematographer', 'cinematography', 'dop'],
  dop: ['dop', 'cinematographer', 'director of photography', 'cinematography'],
  actor: ['actor', 'actress', 'acting'],
  sound: ['sound', 'sound designer', 'sound mixer', 'audio'],
  editor: ['editor', 'film editor', 'editing'],
  writer: ['writer', 'screenwriter', 'writing'],
  director: ['director', 'direction'],
};

function matchesRoleFilter(member, selectedRole) {
  const r = (selectedRole || '').toLowerCase().trim();
  if (!r || r === 'all roles') return true;
  const memberRole = (member.role || '').toLowerCase().trim();
  const memberDept = (member.department || '').toLowerCase().trim();
  const aliases = ROLE_ALIASES[r] || [r];
  return aliases.some((alias) => memberRole.includes(alias) || memberDept.includes(alias));
}

export default function FindCrewPage({ crew = [], currentUser = null, onSelectMember, onOpenJoin }) {
  const [projectTitle, setProjectTitle] = useState('');
  const [briefText, setBriefText] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All departments');
  const [selectedRole, setSelectedRole] = useState('All roles');
  const [location, setLocation] = useState('');
  const [workingLanguage, setWorkingLanguage] = useState('');
  const [openToWorkOnly, setOpenToWorkOnly] = useState(false);
  const [hasMatched, setHasMatched] = useState(false);

  // Filter crew based on brief inputs - only populated once user clicks match portfolio button
  const matchedCrew = useMemo(() => {
    if (!hasMatched) {
      return [];
    }

    return crew.filter((member) => {
      // Exclude the currently logged-in user's own profile
      if (currentUser?.id && member.userId && String(member.userId) === String(currentUser.id)) {
        return false;
      }
      if (currentUser?.email && member.email && member.email.toLowerCase() === currentUser.email.toLowerCase()) {
        return false;
      }

      // Department filter
      if (selectedDepartment && selectedDepartment !== 'All departments') {
        const deptLower = selectedDepartment.toLowerCase();
        const memberDept = (member.department || '').toLowerCase();
        const memberRole = (member.role || '').toLowerCase();
        const deptRoles = DEPARTMENT_ROLES[selectedDepartment] || [];
        const matchesDept =
          memberDept.includes(deptLower) ||
          memberRole.includes(deptLower) ||
          deptRoles.some((roleName) => matchesRoleFilter(member, roleName));
        if (!matchesDept) return false;
      }

      // Role filter
      if (!matchesRoleFilter(member, selectedRole)) {
        return false;
      }

      // Location filter
      if (location.trim()) {
        const loc = location.toLowerCase().trim();
        const memberLoc = (member.location || '').toLowerCase();
        if (loc === 'bengaluru' || loc === 'banglore') {
          if (!memberLoc.includes('bengaluru') && !memberLoc.includes('banglore')) return false;
        } else if (!memberLoc.includes(loc)) {
          return false;
        }
      }

      // Working language filter
      if (workingLanguage.trim()) {
        const lang = workingLanguage.toLowerCase().trim();
        const memberLang = (member.languages || '').toLowerCase();
        if (lang === 'kannada' || lang === 'kanada') {
          if (!memberLang.includes('kannada') && !memberLang.includes('kanada')) return false;
        } else if (!memberLang.includes(lang)) {
          return false;
        }
      }

      // Open to work filter
      if (openToWorkOnly && member.status && member.status.toLowerCase().includes('busy')) {
        return false;
      }

      return true;
    });
  }, [crew, currentUser, selectedDepartment, selectedRole, location, workingLanguage, openToWorkOnly, hasMatched, briefText]);

  const availableRoles = useMemo(() => {
    if (selectedDepartment && selectedDepartment !== 'All departments') {
      return DEPARTMENT_ROLES[selectedDepartment] || [];
    }
    return Object.values(DEPARTMENT_ROLES).flat();
  }, [selectedDepartment]);

  const handleMatchPortfolios = (e) => {
    e.preventDefault();
    setHasMatched(true);
    const el = document.getElementById('portfolio-matches-results');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleReset = () => {
    setProjectTitle('');
    setBriefText('');
    setSelectedDepartment('All departments');
    setSelectedRole('All roles');
    setLocation('');
    setWorkingLanguage('');
    setOpenToWorkOnly(false);
    setHasMatched(false);
  };

  return (
    <div className="w-full bg-white text-gray-900 selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)] min-h-[calc(100vh-80px)]">
      
      {/* 1. TOP HERO SECTION - Matching Screenshot 1 (media_1795418799747_af7e1596.jpg) */}
      <section className="w-full pt-10 sm:pt-14 pb-12 sm:pb-16 border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            
            {/* Left Headline Column */}
            <div className="lg:col-span-6 xl:col-span-7">
              {/* Overline with Sparkle Icon */}
              <div className="flex items-center gap-2 mb-3">
                <svg
                  className="w-4 h-4 text-[var(--primary-text)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
                  <path d="M19 3v4M21 5h-4M5 19v2M6 20H4" />
                </svg>
                <span className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase">
                  PRODUCTION CASTING &amp; CREW
                </span>
              </div>

              {/* Main Headline */}
              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-gray-950 leading-[1.08] mb-1">
                Your next crew.
              </h1>
              <h2 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[var(--primary-text)] leading-[1.08]">
                Starts with a brief.
              </h2>
            </div>

            {/* Right Photo Column: Cinema Production */}
            <div className="lg:col-span-6 xl:col-span-5">
              <div className="relative w-full aspect-[16/10] sm:aspect-[4/3] lg:aspect-[16/11] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xs bg-gray-100 border border-gray-100">
                <img
                  src="/assets/find-crew-banner.jpg"
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fallback) {
                      e.currentTarget.dataset.fallback = 'true';
                      e.currentTarget.src = './assets/find-crew-banner.jpg';
                    }
                  }}
                  alt="Cinema production crew equipment, clapperboard, and director chair"
                  className="w-full h-full object-cover object-center transition-transform duration-500 hover:scale-105"
                />
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 2. MAIN TWO-COLUMN SPLIT - Matching Screenshot 2 (media_1795418814075_75b80197.png) */}
      <section className="w-full py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
            
            {/* Left Column: Project brief Form */}
            <div className="lg:col-span-5 xl:col-span-5">
              <h3 className="text-2xl sm:text-[26px] font-bold text-gray-950 mb-6">
                Project brief
              </h3>

              <form onSubmit={handleMatchPortfolios} className="space-y-5">
                
                {/* 1. Project title */}
                <div>
                  <label className="block text-sm font-medium text-gray-800 mb-1.5">
                    Project title
                  </label>
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="Project name"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white shadow-xs"
                  />
                </div>

                {/* 2. The brief */}
                <div>
                  <label className="block text-sm font-medium text-gray-800 mb-1.5">
                    The brief
                  </label>
                  <textarea
                    rows="5"
                    value={briefText}
                    onChange={(e) => setBriefText(e.target.value)}
                    placeholder="What are you making? Include roles, creative style, skills, dates and budget."
                    className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white shadow-xs leading-relaxed"
                  ></textarea>
                </div>

                {/* 3. Department & Role */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-800 mb-1.5">
                      Department
                    </label>
                    <div className="relative">
                      <select
                        value={selectedDepartment}
                        onChange={(e) => {
                          const nextDept = e.target.value;
                          setSelectedDepartment(nextDept);
                          setSelectedRole('All roles');
                        }}
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent appearance-none pr-9 cursor-pointer shadow-xs"
                      >
                        <option value="All departments">All departments</option>
                        {Object.keys(DEPARTMENT_ROLES).map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                      <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
                        ↕
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-800 mb-1.5">
                      Role
                    </label>
                    <div className="relative">
                      <select
                        value={selectedRole}
                        onChange={(e) => setSelectedRole(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent appearance-none pr-9 cursor-pointer shadow-xs"
                      >
                        <option value="All roles">All roles</option>
                        {availableRoles.map((roleName) => (
                          <option key={roleName} value={roleName}>
                            {roleName}
                          </option>
                        ))}
                      </select>
                      <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
                        ↕
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Location & Working language */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-800 mb-1.5">
                      Location
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City or remote"
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white shadow-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-800 mb-1.5">
                      Working language
                    </label>
                    <input
                      type="text"
                      value={workingLanguage}
                      onChange={(e) => setWorkingLanguage(e.target.value)}
                      placeholder="Language"
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white shadow-xs"
                    />
                  </div>
                </div>

                {/* 5. Open to work only */}
                <div>
                  <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={openToWorkOnly}
                      onChange={(e) => setOpenToWorkOnly(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300 text-[var(--primary-text)] focus:ring-[var(--primary-color)] cursor-pointer"
                    />
                    <span>Open to work only</span>
                  </label>
                </div>

                {/* 6. Match portfolios button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full sm:w-auto theme-btn-primary text-white font-medium px-6 py-3 rounded-xl text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
                  >
                    <span>Match portfolios</span>
                    <span className="text-xs">↗</span>
                  </button>
                </div>

              </form>
            </div>

            {/* Right Column: Portfolio matches */}
            <div id="portfolio-matches-results" className="lg:col-span-7 xl:col-span-7">
              <div className="border-b border-gray-100 pb-3 mb-6">
                <h3 className="text-2xl sm:text-[26px] font-bold text-gray-950">
                  Portfolio matches
                </h3>
              </div>

              {/* State 1: Default Empty / Initial Prompt - Shown before clicking Match Portfolios */}
              {!hasMatched ? (
                <div className="py-12 sm:py-16">
                  {/* Sparkle Icon */}
                  <div className="mb-4">
                    <svg
                      className="w-9 h-9 text-[var(--primary-text)]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
                      <path d="M19 3v4M21 5h-4M5 19v2M6 20H4" />
                    </svg>
                  </div>

                  <h4 className="text-xl sm:text-2xl font-bold text-gray-950 mb-2">
                    The right people for your story.
                  </h4>
                  <p className="text-sm text-gray-500 max-w-md leading-relaxed mb-6">
                    Fill in your project brief on the left to see instant portfolio matches from verified Loopiaz members across 24 film departments.
                  </p>

                  <button
                    onClick={() => setHasMatched(true)}
                    className="border border-gray-300 hover:border-gray-400 bg-white hover:bg-gray-50 text-gray-800 text-xs sm:text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-xs"
                  >
                    Preview candidate talent pool
                  </button>
                </div>
              ) : matchedCrew.length === 0 ? (
                <div className="py-12 text-center bg-gray-50 rounded-2xl border border-gray-200 p-8">
                  <p className="text-base text-gray-700 font-semibold mb-1">
                    No matching members found
                  </p>
                  <p className="text-xs text-gray-500 mb-4">
                    Try broadening your role, city, or language filter.
                  </p>
                  <button
                    onClick={handleReset}
                    className="text-sm font-medium text-[var(--primary-text)] hover:underline"
                  >
                    Reset brief filters
                  </button>
                </div>
              ) : (
                /* Matched Members List */
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs sm:text-sm text-gray-500 mb-2">
                    <span>{matchedCrew.length} matching {matchedCrew.length === 1 ? 'portfolio' : 'portfolios'} found</span>
                    <button onClick={handleReset} className="text-[var(--primary-text)] hover:underline text-xs">
                      Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {matchedCrew.map((member) => (
                      <div
                        key={member.id}
                        onClick={() => onSelectMember && onSelectMember(member)}
                        className="group cursor-pointer bg-white rounded-xl border border-gray-200/90 hover:border-gray-300 p-4 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                      >
                        <div className="flex items-start gap-3.5 mb-3">
                          <div className="w-14 h-14 rounded-xl overflow-hidden bg-gray-100 shrink-0 flex items-center justify-center">
                            {member.spritePos ? (
                              <div
                                className="w-full h-full bg-cover group-hover:scale-105 transition-transform"
                                style={{
                                  backgroundImage: `url('${member.avatar}')`,
                                  backgroundPosition: member.spritePos,
                                  backgroundSize: '320%',
                                }}
                              />
                            ) : (member.avatar || member.avatarUrl) ? (
                              <img src={resolveMediaUrl(member.avatar || member.avatarUrl)} alt={member.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                            ) : (
                              <svg className="w-7 h-7 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <span className="block text-[var(--primary-text)] font-bold text-[11px] uppercase tracking-wider mb-0.5">
                              {member.role}
                            </span>
                            <div className="flex items-center justify-between">
                              <h4 className="text-base font-bold text-gray-950 truncate group-hover:text-[var(--primary-text)]">
                                {member.name}
                              </h4>
                              <span className="text-gray-900 group-hover:text-[var(--primary-text)] text-xs">↗</span>
                            </div>
                            <p className="text-xs text-gray-500 truncate">
                              {member.location} · {member.languages}
                            </p>
                          </div>
                        </div>

                        {member.bio && (
                          <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed mb-3">
                            {member.bio}
                          </p>
                        )}

                        <div className="pt-2.5 border-t border-gray-100 flex items-center justify-between text-xs">
                          <span className="text-emerald-600 font-medium flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Available for brief
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectMember) onSelectMember(member);
                            }}
                            className="text-[var(--primary-text)] font-medium hover:underline"
                          >
                            Send brief →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>

          </div>
        </div>
      </section>

    </div>
  );
}
