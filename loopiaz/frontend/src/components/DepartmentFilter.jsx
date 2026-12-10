import React from 'react';

const DEPARTMENTS_LIST = [
  { name: "Actor", highlighted: true },
  { name: "Director", highlighted: false },
  { name: "Cinematographer", highlighted: false },
  { name: "Editor", highlighted: false },
  { name: "Sound", highlighted: false },
  { name: "Writer", highlighted: true },
  { name: "Producer", highlighted: false },
  { name: "Art director", highlighted: false },
  { name: "Costume designer", highlighted: false },
  { name: "Makeup artist", highlighted: false },
  { name: "VFX artist", highlighted: true },
  { name: "Animator", highlighted: false },
  { name: "Composer", highlighted: false },
  { name: "Choreographer", highlighted: false },
  { name: "Casting director", highlighted: false },
  { name: "Production manager", highlighted: true },
  { name: "Gaffer", highlighted: false },
  { name: "Photographer", highlighted: false },
  { name: "Stunt coordinator", highlighted: false },
  { name: "Colorist", highlighted: false },
  { name: "Location scout", highlighted: true },
  { name: "Focus puller", highlighted: false },
  { name: "Script supervisor", highlighted: false },
  { name: "Practical effects artist", highlighted: false },
];

export default function DepartmentFilter({ selectedDepartment, onSelectDepartment }) {
  return (
    <section id="departments" className="w-full bg-white pt-14 pb-12 sm:pt-16 sm:pb-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="mb-7">
          <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
            BEHIND EVERY FRAME
          </p>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-950 tracking-tight">
              Find your department.
            </h2>
            {selectedDepartment && (
              <button
                onClick={() => onSelectDepartment(null)}
                className="text-xs sm:text-sm font-medium text-[var(--primary-text)] hover:underline"
              >
                Clear filter (showing {selectedDepartment})
              </button>
            )}
          </div>
        </div>

        {/* 24 Department Pills */}
        <div className="flex flex-wrap gap-2.5 sm:gap-3">
          {DEPARTMENTS_LIST.map((dept) => {
            const isSelected = selectedDepartment?.toLowerCase() === dept.name.toLowerCase();
            const isDefaultActive = !selectedDepartment && dept.highlighted;

            return (
              <button
                key={dept.name}
                onClick={() => {
                  if (isSelected) {
                    onSelectDepartment(null);
                  } else {
                    onSelectDepartment(dept.name);
                  }
                }}
                className={`px-4 sm:px-5 py-2.5 rounded-lg text-sm sm:text-[14.5px] transition-all border font-normal ${
                  isSelected
                    ? 'theme-btn-primary border-[var(--primary-color)] shadow-sm font-medium scale-[1.02]'
                    : isDefaultActive
                    ? 'bg-[var(--primary-soft)] text-[var(--primary-text)] border-[var(--primary-border)] hover:bg-[var(--primary-soft-hover)]'
                    : 'bg-[var(--surface-elevated)] text-gray-800 border-gray-200 hover:border-[var(--primary-border)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                {dept.name}
              </button>
            );
          })}
        </div>

      </div>
    </section>
  );
}
