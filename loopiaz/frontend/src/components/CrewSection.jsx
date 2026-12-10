import React from 'react';
import { resolveMediaUrl } from '../services/api';

export default function CrewSection({ crew, selectedDepartment, onSelectMember, onBrowseAll }) {
  // If department filtered, filter crew; otherwise show featured/all
  const displayedCrew = selectedDepartment
    ? crew.filter(c => 
        c.department?.toLowerCase() === selectedDepartment.toLowerCase() ||
        c.role?.toLowerCase() === selectedDepartment.toLowerCase()
      )
    : crew;

  return (
    <section id="find-crew" className="w-full bg-white pb-16 sm:pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header matching Screenshot 2 */}
        <div className="flex items-center justify-between mb-8 sm:mb-10">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-950 tracking-tight">
            People behind the work.
          </h2>

          <button
            onClick={onBrowseAll}
            className="text-[var(--primary-text)] hover:text-[var(--primary-hover)] text-sm sm:text-base font-normal hover:underline flex items-center gap-1"
          >
            Browse all →
          </button>
        </div>

        {/* Crew Cards Grid */}
        {displayedCrew.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-300">
            <p className="text-gray-600 mb-2">
              {selectedDepartment
                ? `No registered crew found in "${selectedDepartment}" yet.`
                : 'No registered crew profiles published yet.'}
            </p>
            <p className="text-xs text-gray-500">Be the first to create your free page{selectedDepartment ? ' in this department' : ''}!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {displayedCrew.map((member) => (
              <div
                key={member.id}
                onClick={() => onSelectMember(member)}
                className="group cursor-pointer bg-white rounded-xl overflow-hidden border border-gray-200/90 hover:border-gray-300 transition-all duration-200 hover:shadow-md flex flex-col"
              >
                {/* Photo container */}
                <div className="relative w-full aspect-[4/4.8] bg-gray-100 overflow-hidden flex items-center justify-center">
                  {member.spritePos ? (
                    /* Exact cropped sprite */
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
                    {/* Role Tag */}
                    <span className="block text-[var(--primary-text)] font-bold text-[11px] sm:text-xs tracking-wider uppercase mb-1.5">
                      {member.role}
                    </span>

                    {/* Name + Arrow */}
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg sm:text-[19px] font-bold text-gray-950 group-hover:text-[var(--primary-text)] transition-colors">
                        {member.name}
                      </h3>
                      <span className="text-gray-900 group-hover:text-[var(--primary-text)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                        ↗
                      </span>
                    </div>
                  </div>

                  {/* Location & Languages */}
                  <p className="mt-3 text-xs sm:text-[13px] text-gray-600 leading-snug">
                    {member.location} · {member.languages}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </section>
  );
}
