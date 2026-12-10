import React, { useState, useMemo } from 'react';
import { resolveMediaUrl } from '../services/api';

const DEPARTMENTS = [
  "Actor", "Director", "Cinematographer", "Editor", "Sound", 
  "Writer", "Producer", "Art director", "Costume designer", "Makeup artist", 
  "VFX artist", "Animator", "Composer", "Choreographer", "Casting director", 
  "Production manager", "Gaffer", "Photographer", "Stunt coordinator", "Colorist", 
  "Location scout", "Focus puller", "Script supervisor", "Practical effects artist"
];

const ROLES = [
  "ACTOR", "PRODUCER", "DIRECTOR", "CINEMATOGRAPHER", "SOUND", 
  "EDITOR", "COLORIST", "WRITER", "ART DIRECTOR", "GAFFER", "VFX ARTIST"
];

const CITIES = [
  "Bengaluru", "banglore", "Mumbai", "Chennai", "Hyderabad", "Pune", "Kochi", "Delhi", "Kolkata"
];

const LANGUAGES = [
  "Tamil", "English", "Hindi", "Malayalam", "Kannada", "Kanada", "Telugu", "Marathi"
];

export default function DiscoverPage({ crew, onSelectMember, onMeetFilmiaz }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedLang, setSelectedLang] = useState('');

  const handleReset = () => {
    setSearchTerm('');
    setSelectedDept('');
    setSelectedRole('');
    setSelectedCity('');
    setSelectedLang('');
  };

  const filteredCrew = useMemo(() => {
    return crew.filter((member) => {
      // Search text filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesName = member.name?.toLowerCase().includes(q);
        const matchesRole = member.role?.toLowerCase().includes(q);
        const matchesDept = member.department?.toLowerCase().includes(q);
        const matchesBio = member.bio?.toLowerCase().includes(q);
        if (!matchesName && !matchesRole && !matchesDept && !matchesBio) return false;
      }

      // Department filter
      if (selectedDept) {
        const matchesDept = member.department?.toLowerCase() === selectedDept.toLowerCase();
        const matchesRole = member.role?.toLowerCase() === selectedDept.toLowerCase();
        if (!matchesDept && !matchesRole) return false;
      }

      // Role filter
      if (selectedRole) {
        if (member.role?.toUpperCase() !== selectedRole.toUpperCase()) return false;
      }

      // City filter
      if (selectedCity) {
        const memberLoc = member.location?.toLowerCase() || '';
        const targetCity = selectedCity.toLowerCase();
        if (targetCity === 'bengaluru' || targetCity === 'banglore') {
          if (!memberLoc.includes('bengaluru') && !memberLoc.includes('banglore')) return false;
        } else if (!memberLoc.includes(targetCity)) {
          return false;
        }
      }

      // Language filter
      if (selectedLang) {
        const memberLangs = member.languages?.toLowerCase() || '';
        const targetLang = selectedLang.toLowerCase();
        if (targetLang === 'kannada' || targetLang === 'kanada') {
          if (!memberLangs.includes('kannada') && !memberLangs.includes('kanada')) return false;
        } else if (!memberLangs.includes(targetLang)) {
          return false;
        }
      }

      return true;
    });
  }, [crew, searchTerm, selectedDept, selectedRole, selectedCity, selectedLang]);

  return (
    <div className="w-full bg-white pt-10 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header Matching Screenshot 1: DISCOVER / Find the right people. */}
        <div className="mb-8">
          <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
            DISCOVER
          </p>
          <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-gray-950 mb-4">
            Find the <span className="text-[var(--primary-text)]">right people.</span>
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-sm sm:text-base text-gray-600">
            <span>Published Loopiaz member portfolios.</span>
            <button
              onClick={onMeetFilmiaz}
              className="bg-white hover:bg-gray-50 text-gray-900 border border-gray-300 font-medium px-4 py-1.5 rounded-lg text-xs sm:text-sm transition-all shadow-xs"
            >
              Meet the Filmiaz family
            </button>
          </div>
        </div>

        {/* 6-Field Filter Controls Grid Matching Screenshot 1 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 mb-6">
          
          {/* 1. Search name or role */}
          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name or role"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent transition-all bg-white"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* 2. All departments */}
          <div className="relative">
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] appearance-none cursor-pointer pr-10"
            >
              <option value="">All departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ▼
            </div>
          </div>

          {/* 3. All roles */}
          <div className="relative">
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] appearance-none cursor-pointer pr-10"
            >
              <option value="">All roles</option>
              {ROLES.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ⇅
            </div>
          </div>

          {/* 4. All cities */}
          <div className="relative">
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] appearance-none cursor-pointer pr-10"
            >
              <option value="">All cities</option>
              {CITIES.map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ▼
            </div>
          </div>

          {/* 5. All languages */}
          <div className="relative">
            <select
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] appearance-none cursor-pointer pr-10"
            >
              <option value="">All languages</option>
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ▼
            </div>
          </div>

          {/* 6. Reset */}
          <div>
            <button
              onClick={handleReset}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white hover:bg-gray-50 font-medium transition-all shadow-2xs"
            >
              Reset
            </button>
          </div>

        </div>

        {/* Results Counter Matching Screenshot 1: "1 person" / "{n} people" */}
        <p className="text-sm text-gray-600 mb-6 font-normal">
          {filteredCrew.length} {filteredCrew.length === 1 ? 'person' : 'people'}
        </p>

        {/* Results Grid Matching Screenshot 1 & 2 */}
        {filteredCrew.length === 0 ? (
          <div className="text-center py-16 bg-gray-50/80 rounded-2xl border border-dashed border-gray-300">
            <p className="text-gray-600 font-medium mb-1">No matching profiles found.</p>
            <p className="text-xs text-gray-500 mb-4">Try clearing one or more filters above.</p>
            <button
              onClick={handleReset}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-800 hover:bg-gray-50"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredCrew.map((member) => (
              <div
                key={member.id}
                onClick={() => onSelectMember && onSelectMember(member)}
                className="group cursor-pointer bg-white rounded-2xl overflow-hidden border border-gray-200 hover:border-gray-300 transition-all duration-200 hover:shadow-md flex flex-col"
              >
                {/* Photo container */}
                <div className="relative w-full aspect-[4/4.8] bg-gray-100 overflow-hidden flex items-center justify-center">
                  {member.spritePos ? (
                    <div
                      className="w-full h-full bg-cover transition-transform duration-300 group-hover:scale-105"
                      style={{
                        backgroundImage: `url('${member.avatar}')`,
                        backgroundPosition: member.spritePos,
                        backgroundSize: '320%',
                      }}
                    />
                  ) : (member.avatar || member.avatarUrl) ? (
                    <img
                      src={resolveMediaUrl(member.avatar || member.avatarUrl)}
                      alt={member.name}
                      className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <svg className="w-16 h-16 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  )}
                </div>

                {/* Card Content matching Screenshot 2 */}
                <div className="p-4 sm:p-5 flex flex-col justify-between flex-1">
                  <div>
                    <span className="block text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider mb-1.5">
                      {member.role}
                    </span>

                    <div className="flex items-center justify-between">
                      <h3 className="text-lg sm:text-[19px] font-bold text-gray-950 group-hover:text-[var(--primary-text)] transition-colors">
                        {member.name}
                      </h3>
                      <span className="text-gray-900 group-hover:text-[var(--primary-text)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                        ↗
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs sm:text-[13px] text-gray-600 leading-snug">
                    {member.location} · {member.languages}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
