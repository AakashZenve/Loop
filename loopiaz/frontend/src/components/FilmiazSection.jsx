import React, { useState, useMemo, useEffect } from 'react';
import { api, resolveMediaUrl } from '../services/api';

export const DEPARTMENTS = [
  "All departments",
  "Director",
  "Cinematographer",
  "Editor",
  "Composer",
  "Sound",
  "Actor",
  "Writer",
  "Art director",
  "Colorist",
  "Producer",
  "Costume designer",
  "Gaffer",
  "Stunt coordinator"
];

export default function FilmiazSection({
  onSelectLegend,
  onNavigateDiscover,
  onNavigateFilmiaz,
  registeredMembers = [],
  isHome = false,
}) {
  const [selectedLegend, setSelectedLegend] = useState(null);
  const [filmiazProfiles, setFilmiazProfiles] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All departments');
  const [showRegisteredOnly, setShowRegisteredOnly] = useState(false);

  useEffect(() => {
    let active = true;
    api.getFilmiazProfiles().then((list) => {
      if (active && Array.isArray(list)) {
        setFilmiazProfiles(list);
      }
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const allProfiles = useMemo(() => {
    const merged = [];
    const seen = new Set();
    for (const m of registeredMembers || []) {
      if (!m) continue;
      const key = m.userId ? `u:${m.userId}` : `c:${m.id || m.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({
        ...m,
        avatar: resolveMediaUrl(m.avatar || m.avatarUrl || ''),
        statusText: m.statusText || 'Registered Loopiaz member',
        isRegistered: true,
      });
    }
    for (const p of filmiazProfiles || []) {
      if (!p) continue;
      const key = `f:${p.id || p.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({
        ...p,
        avatar: resolveMediaUrl(p.avatar || p.imageUrl || p.avatarUrl || ''),
        statusText: p.statusText || 'Public profile',
        isRegistered: false,
      });
    }
    return merged;
  }, [registeredMembers, filmiazProfiles]);

  // Filter profiles based on user inputs
  const filteredProfiles = useMemo(() => {
    let list = showRegisteredOnly
      ? allProfiles.filter((item) => item.isRegistered)
      : allProfiles;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(item => 
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.role && item.role.toLowerCase().includes(q)) ||
        (item.department && item.department.toLowerCase().includes(q)) ||
        (item.bio && item.bio.toLowerCase().includes(q)) ||
        (item.cinema && item.cinema.toLowerCase().includes(q)) ||
        (item.notableWorks && item.notableWorks.toLowerCase().includes(q))
      );
    }

    if (selectedDepartment && selectedDepartment !== 'All departments') {
      const dept = selectedDepartment.toLowerCase();
      list = list.filter(item => 
        (item.department && item.department.toLowerCase() === dept) ||
        (item.role && item.role.toLowerCase() === dept)
      );
    }

    return list;
  }, [allProfiles, searchQuery, selectedDepartment, showRegisteredOnly]);

  // On Home page, display up to 4 people; on dedicated Filmiaz page, display all matching profiles
  const displayedProfiles = useMemo(() => {
    if (isHome) {
      return allProfiles.slice(0, 4);
    }
    return filteredProfiles;
  }, [isHome, allProfiles, filteredProfiles]);

  const handleOpenLegend = (legend) => {
    if (onSelectLegend) {
      onSelectLegend(legend);
    } else {
      setSelectedLegend(legend);
    }
  };

  const handleToggleRegistered = () => {
    if (onNavigateDiscover) {
      onNavigateDiscover();
    } else {
      setShowRegisteredOnly(prev => !prev);
    }
  };

  const profileCountText = useMemo(() => {
    const count = filteredProfiles.length;
    return `${count} ${count === 1 ? 'public profile' : 'public profiles'}`;
  }, [filteredProfiles.length]);

  return (
    <section id="filmiaz" className="w-full bg-white py-12 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Exact Header matching User Reference Screenshot */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
              ONE FILM FAMILY. EVERY CRAFT.
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold text-gray-950 tracking-tight mb-3">
              Filmiaz.
            </h1>
            <p className="text-gray-600 text-base sm:text-lg font-normal max-w-3xl leading-relaxed">
              The faces on screen. The hands behind it. A celebration of the people who make cinema.
            </p>
          </div>

          {isHome && (
            <button
              type="button"
              onClick={onNavigateFilmiaz}
              className="self-start sm:self-auto bg-white hover:bg-gray-50 text-gray-900 border border-gray-300 font-medium px-4 py-2 rounded-lg text-xs sm:text-sm transition-all shadow-xs inline-flex items-center gap-1.5 shrink-0"
            >
              <span>Meet the full Filmiaz family</span>
              <span>→</span>
            </button>
          )}
        </div>

        {/* Filter Controls Row & Count: Hidden on Home page, visible on Filmiaz page */}
        {!isHome && (
          <>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 mb-4">
          
          {/* 1. Search Input with 🔍 */}
          <div className="relative flex-1 min-w-[260px] sm:min-w-[340px] max-w-md">
            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, departments or cinema"
              className="w-full pl-10 pr-9 py-2.5 sm:py-3 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white transition-all shadow-xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* 2. Sliders Icon ⇄ */}
          <div className="hidden sm:flex items-center text-gray-500 px-0.5">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h10M18 8h2M14 5v6M4 16h2M10 16h10M6 13v6" />
            </svg>
          </div>

          {/* 3. All departments Select */}
          <div className="relative min-w-[170px] sm:min-w-[190px]">
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent appearance-none pr-9 cursor-pointer transition-all shadow-xs"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ▼
            </div>
          </div>

          {/* 4. Registered members Button */}
          <button
            onClick={handleToggleRegistered}
            className={`border rounded-xl px-4 sm:px-5 py-2.5 sm:py-3 text-sm font-medium transition-all shadow-xs shrink-0 ${
              showRegisteredOnly
                ? 'bg-gray-900 text-white border-gray-900'
                : 'bg-white hover:bg-gray-50 text-gray-800 border-gray-300'
            }`}
          >
            Registered members
          </button>
        </div>

            {/* 5. Count text matching Screenshot: 74 public profiles */}
            <p className="text-xs sm:text-sm text-gray-500 font-normal mt-3 mb-6">
              {profileCountText}
            </p>
          </>
        )}

        {/* 6. Profiles Grid: up to 4 on Home, all matching on Filmiaz */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {displayedProfiles.length === 0 ? (
            <div className="col-span-full py-16 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-300">
              <p className="text-base text-gray-600 font-medium mb-2">
                {searchQuery.trim() || (selectedDepartment && selectedDepartment !== 'All departments') || showRegisteredOnly
                  ? 'No matching public profiles found'
                  : 'No public profiles published yet'}
              </p>
              <p className="text-sm text-gray-400">
                {searchQuery.trim() || (selectedDepartment && selectedDepartment !== 'All departments') || showRegisteredOnly
                  ? 'Try adjusting your search query or department filter.'
                  : 'Registered creators who publish their portfolios will appear here.'}
              </p>
              {(searchQuery.trim() || (selectedDepartment && selectedDepartment !== 'All departments') || showRegisteredOnly) && (
                <button
                  onClick={() => { setSearchQuery(''); setSelectedDepartment('All departments'); setShowRegisteredOnly(false); }}
                  className="mt-4 px-4 py-2 text-sm font-medium text-[var(--primary-text)] hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            displayedProfiles.map((legend) => (
              <div
                key={legend.id}
                onClick={() => handleOpenLegend(legend)}
                className="group cursor-pointer bg-white rounded-xl overflow-hidden border border-gray-200/90 hover:border-gray-300 transition-all duration-200 hover:shadow-md flex flex-col justify-between"
              >
                {/* Photo */}
                <div className="relative w-full aspect-[4/4.2] bg-gray-100 overflow-hidden flex items-center justify-center">
                  {legend.avatar ? (
                    <div
                      className="w-full h-full bg-cover transition-transform duration-300 group-hover:scale-105"
                      style={{
                        backgroundImage: `url('${legend.avatar}')`,
                        backgroundPosition: legend.spritePos || 'center',
                        backgroundSize: legend.spritePos ? '400%' : 'cover',
                      }}
                    />
                  ) : (
                    <svg className="w-14 h-14 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  )}
                </div>

                {/* Card info */}
                <div className="p-4 sm:p-5 flex flex-col justify-between flex-1">
                  <div>
                    <span className="block text-[var(--primary-text)] font-bold text-[11px] sm:text-xs tracking-wider uppercase mb-1.5">
                      {legend.role}
                    </span>

                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-lg sm:text-[19px] font-bold text-gray-950 group-hover:text-[var(--primary-text)] transition-colors">
                        {legend.name}
                      </h3>
                      <span className="text-gray-900 group-hover:text-[var(--primary-text)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                        ↗
                      </span>
                    </div>

                    <p className="text-xs sm:text-[13px] text-gray-600 line-clamp-3 leading-relaxed mb-4">
                      {legend.bio}
                    </p>
                  </div>

                  {/* Footer status text */}
                  <div className="pt-3 border-t border-gray-100">
                    <p className="text-[11px] sm:text-xs text-gray-500 font-normal">
                      {legend.statusText}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

      </div>

      {/* Internal Legend Modal */}
      {selectedLegend && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="relative aspect-[16/10] bg-gray-900">
              <div
                className="w-full h-full bg-cover"
                style={{
                  backgroundImage: `url('${selectedLegend.avatar}')`,
                  backgroundPosition: selectedLegend.spritePos,
                  backgroundSize: '360%',
                }}
              />
              <button
                onClick={() => setSelectedLegend(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center font-bold text-sm"
              >
                ✕
              </button>
            </div>
            
            <div className="p-6">
              <span className="inline-block text-[var(--primary-text)] font-bold text-xs tracking-wider uppercase mb-1">
                {selectedLegend.role}
              </span>
              <h3 className="text-2xl font-bold text-gray-950 mb-3">
                {selectedLegend.name}
              </h3>
              <p className="text-gray-700 text-sm leading-relaxed mb-4">
                {selectedLegend.bio}
              </p>
              
              <div className="bg-gray-50 rounded-lg p-3.5 mb-4 text-xs space-y-2 border border-gray-100">
                <div>
                  <span className="font-semibold text-gray-800">Notable Works: </span>
                  <span className="text-gray-600">{selectedLegend.notableWorks}</span>
                </div>
                <div>
                  <span className="font-semibold text-gray-800">Accolades: </span>
                  <span className="text-gray-600">{selectedLegend.awards}</span>
                </div>
              </div>

              <p className="text-xs text-gray-500 italic mb-5">
                {selectedLegend.statusText}
              </p>

              <button
                onClick={() => setSelectedLegend(null)}
                className="w-full bg-gray-900 hover:bg-black text-white font-medium py-2.5 rounded-lg text-sm"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
