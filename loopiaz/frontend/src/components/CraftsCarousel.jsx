import React, { useRef, useState, useEffect, useCallback } from 'react';
import craft01 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM.webp';
import craft02 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (1).webp';
import craft03 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (2).webp';
import craft05 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (3).webp';
import craft04 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (4).webp';
import craft06 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (5).webp';
import craft07 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (6).webp';
import craft08 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (7).webp';
import craft09 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (8).webp';
import craft10 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (9).webp';
import craft11 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (10).webp';
import craft12 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (11).webp';
import craft13 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.58 PM (12).webp';
import craft14 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM.webp';
import craft15 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (1).webp';
import craft16 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (2).webp';
import craft17 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (3).webp';
import craft18 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (4).webp';
import craft19 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (5).webp';
import craft20 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (6).webp';
import craft21 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (7).webp';
import craft22 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (8).webp';
import craft23 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (9).webp';
import craft24 from '../assets/24 craft images/WhatsApp Image 2026-12-05 at 12.41.59 PM (10).webp';

export const ALL_24_CRAFTS = [
  {
    number: "01",
    title: "Direction",
    tagline: "The singular vision guiding every department.",
    image: craft01,
    department: "Director"
  },
  {
    number: "02",
    title: "Screenwriting",
    tagline: "Words that build worlds.",
    image: craft02,
    department: "Writer"
  },
  {
    number: "03",
    title: "Sound",
    tagline: "The invisible emotion.",
    image: craft03,
    department: "Sound"
  },
  {
    number: "04",
    title: "Cinematography",
    tagline: "Painting with light and glass.",
    image: craft04,
    department: "Cinematographer"
  },
  {
    number: "05",
    title: "Editing",
    tagline: "The final rewrite.",
    image: craft05,
    department: "Editor"
  },
  {
    number: "06",
    title: "Production Design",
    tagline: "Building physical worlds.",
    image: craft06,
    department: "Art director"
  },
  {
    number: "07",
    title: "Art Direction",
    tagline: "Transforming sets into reality.",
    image: craft07,
    department: "Art director"
  },
  {
    number: "08",
    title: "Costume Design",
    tagline: "Dressing character and history.",
    image: craft08,
    department: "Costume designer"
  },
  {
    number: "09",
    title: "Makeup & Hair",
    tagline: "Crafting identity and prosthetics.",
    image: craft09,
    department: "Makeup artist"
  },
  {
    number: "10",
    title: "Casting",
    tagline: "Finding the faces of story.",
    image: craft10,
    department: "Casting director"
  },
  {
    number: "11",
    title: "Acting",
    tagline: "Channeling human truth on camera.",
    image: craft11,
    department: "Actor"
  },
  {
    number: "12",
    title: "Assistant Direction",
    tagline: "The operational rhythm of the set.",
    image: craft12,
    department: "Director"
  },
  {
    number: "13",
    title: "Production Management",
    tagline: "Logistics and machinery of production.",
    image: craft13,
    department: "Production manager"
  },
  {
    number: "14",
    title: "Camera Department",
    tagline: "Focus pullers, rigs, and optical rigor.",
    image: craft14,
    department: "Focus puller"
  },
  {
    number: "15",
    title: "Lighting / Gaffer",
    tagline: "Sculpting dramatic atmosphere with light.",
    image: craft15,
    department: "Gaffer"
  },
  {
    number: "16",
    title: "Grip Department",
    tagline: "Dollies, cranes, and stabilizing systems.",
    image: craft16,
    department: "Cinematographer"
  },
  {
    number: "17",
    title: "Location Management",
    tagline: "Securing authentic cinematic landscapes.",
    image: craft17,
    department: "Location scout"
  },
  {
    number: "18",
    title: "Photography / Unit Still Photography",
    tagline: "Capturing the soul behind the takes.",
    image: craft18,
    department: "Photographer"
  },
  {
    number: "19",
    title: "VFX",
    tagline: "Seamlessly integrating the impossible.",
    image: craft19,
    department: "VFX artist"
  },
  {
    number: "20",
    title: "SFX",
    tagline: "Practical in-camera physical effects.",
    image: craft20,
    department: "Practical effects artist"
  },
  {
    number: "21",
    title: "Music",
    tagline: "Original motifs that outlast the credits.",
    image: craft21,
    department: "Composer"
  },
  {
    number: "22",
    title: "Color Grading",
    tagline: "Harmonizing cinematic moods and print looks.",
    image: craft22,
    department: "Colorist"
  },
  {
    number: "23",
    title: "Post-Production",
    tagline: "Mastering workflows and delivery mixes.",
    image: craft23,
    department: "Editor"
  },
  {
    number: "24",
    title: "Distribution",
    tagline: "Bridging masterworks to global screens.",
    image: craft24,
    department: "Producer"
  }
];

export default function CraftsCarousel({ onSelectCraft }) {
  const scrollRef = useRef(null);
  const floatScrollLeftRef = useRef(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  // Mouse drag state
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);

  const updateScrollProgressAndActive = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    const maxScroll = scrollWidth - clientWidth;
    if (maxScroll > 0) {
      setScrollProgress((scrollLeft / maxScroll) * 100);
    }
  }, []);

  // Smooth continuous autoplay when playing and not hovered/dragging
  useEffect(() => {
    if (!isPlaying || isHovered || isDragging) return;

    let animationFrameId;
    let lastTime = performance.now();
    const speedPxPerSec = 50;

    if (scrollRef.current) {
      floatScrollLeftRef.current = scrollRef.current.scrollLeft;
    }

    const step = (now) => {
      const delta = Math.min(now - lastTime, 100);
      lastTime = now;

      if (scrollRef.current) {
        const { scrollWidth, clientWidth } = scrollRef.current;
        const halfWidth = scrollWidth / 2;
        if (halfWidth > clientWidth) {
          floatScrollLeftRef.current += (speedPxPerSec * delta) / 1000;
          if (floatScrollLeftRef.current >= halfWidth) {
            floatScrollLeftRef.current -= halfWidth;
          }
          scrollRef.current.scrollLeft = floatScrollLeftRef.current;
          updateScrollProgressAndActive();
        }
      }
      animationFrameId = requestAnimationFrame(step);
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, isHovered, isDragging, updateScrollProgressAndActive]);

  const scrollPrev = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: -390, behavior: 'smooth' });
    }
  };

  const scrollNext = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: 390, behavior: 'smooth' });
    }
  };

  const handleCraftClick = (craft) => {
    if (onSelectCraft) {
      onSelectCraft(craft);
    }
  };

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      scrollPrev();
    } else if (e.key === 'ArrowRight') {
      scrollNext();
    }
  };

  // Mouse Drag Handlers
  const handleMouseDown = (e) => {
    if (!scrollRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setScrollLeftState(scrollRef.current.scrollLeft);
  };

  const handleMouseMove = (e) => {
    if (!isDragging || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    scrollRef.current.scrollLeft = scrollLeftState - walk;
    updateScrollProgressAndActive();
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
  };

  return (
    <section
      id="crafts"
      className="w-full bg-white text-gray-900 pt-12 sm:pt-16 pb-12 sm:pb-14 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => { setIsHovered(false); handleMouseUpOrLeave(); }}
      onKeyDown={handleKeyDown}
      tabIndex="0"
      aria-label="24 Crafts of Cinema Production Showcase"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header: IN THE LIMELIGHT / 24 crafts. One story. and Controls on right */}
        <div className="flex items-end justify-between mb-8 sm:mb-10">
          <div>
            <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
              IN THE LIMELIGHT
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-gray-950">
              24 crafts. One story.
            </h2>
          </div>

          {/* Carousel Controls: [ || ] [ ← ] [ → ] matching user screenshot */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              title={isPlaying ? "Pause carousel" : "Start autoplay"}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-all text-xs active:scale-95 shadow-sm"
              aria-label={isPlaying ? "Pause carousel" : "Play carousel"}
            >
              {isPlaying ? (
                <span className="font-bold tracking-tighter text-xs">||</span>
              ) : (
                <span className="text-xs pl-0.5">▶</span>
              )}
            </button>

            <button
              type="button"
              onClick={scrollPrev}
              title="Previous craft"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-all text-sm active:scale-95 shadow-sm"
              aria-label="Previous craft"
            >
              ←
            </button>

            <button
              type="button"
              onClick={scrollNext}
              title="Next craft"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-all text-sm active:scale-95 shadow-sm"
              aria-label="Next craft"
            >
              →
            </button>
          </div>
        </div>

        {/* Horizontal Carousel Track: matching screenshot */}
        <div
          ref={scrollRef}
          onScroll={updateScrollProgressAndActive}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          className={`flex gap-5 sm:gap-6 overflow-x-auto pb-4 pt-1 no-scrollbar ${isDragging ? 'cursor-grabbing' : 'cursor-grab'
            } ${!isPlaying ? 'scroll-smooth' : ''}`}
          style={{ scrollSnapType: isDragging || (isPlaying && !isHovered) ? 'none' : 'x mandatory' }}
        >
          {[...ALL_24_CRAFTS, ...ALL_24_CRAFTS].map((craft, idx) => {
            return (
              <div
                key={`${craft.number}-${idx}`}
                onClick={() => handleCraftClick(craft)}
                style={{ scrollSnapAlign: 'start' }}
                className="group shrink-0 w-[82vw] sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)] xl:w-[380px] rounded-2xl overflow-hidden bg-white border border-gray-200/90 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between cursor-pointer"
              >
                {/* 16:9 Cinematic Image Area */}
                <div className="relative w-full aspect-[16/9] bg-gray-100 overflow-hidden">
                  <img
                    src={craft.image}
                    alt={craft.title}
                    width={960}
                    height={540}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>

                {/* Card Content Area matching user screenshot */}
                <div className="p-5 sm:p-6 flex flex-col justify-between flex-1">
                  <div>
                    {/* Number: e.g. 02 */}
                    <span className="block font-mono text-xs text-gray-400 font-medium mb-1">
                      {craft.number}
                    </span>

                    {/* Bold Black Title: e.g. Screenwriting */}
                    <h3 className="text-xl sm:text-[22px] font-bold text-gray-950 tracking-tight mb-1 group-hover:text-[var(--primary-text)] transition-colors">
                      {craft.title}
                    </h3>

                    {/* Short Tagline: e.g. Words that build worlds. */}
                    <p className="text-gray-500 text-xs sm:text-sm leading-relaxed">
                      {craft.tagline}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Horizontal Scroll Progress Bar matching screenshot */}
        <div className="mt-8 w-full bg-gray-200/80 h-[3px] rounded-full overflow-hidden relative">
          <div
            className="bg-gray-800 h-full rounded-full transition-all duration-150"
            style={{
              width: '18%',
              marginLeft: `${(scrollProgress * 0.82).toFixed(1)}%`,
            }}
          />
        </div>

      </div>
    </section>
  );
}
