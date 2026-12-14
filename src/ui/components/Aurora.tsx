// Decorative light waves behind the landing page. Pure SVG, no images, so it
// stays sharp, works offline and passes the strict Content-Security-Policy.
export function Aurora() {
  return (
    <div className="aurora" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="au-band" x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0" stopColor="#7b1fa2" stopOpacity="0.15" />
            <stop offset="0.3" stopColor="#d62a8a" stopOpacity="0.85" />
            <stop offset="0.55" stopColor="#ff3a5c" />
            <stop offset="0.78" stopColor="#b026d9" stopOpacity="0.9" />
            <stop offset="1" stopColor="#5b21b6" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="au-arc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#c026d3" stopOpacity="0.9" />
            <stop offset="0.5" stopColor="#7c3aed" stopOpacity="0.5" />
            <stop offset="1" stopColor="#4c1d95" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="au-lower" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#3b0764" stopOpacity="0" />
            <stop offset="0.5" stopColor="#6d28d9" stopOpacity="0.55" />
            <stop offset="1" stopColor="#a21caf" stopOpacity="0.85" />
          </linearGradient>
          <radialGradient id="au-core" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ff4d5e" stopOpacity="0.95" />
            <stop offset="0.45" stopColor="#ff2d6f" stopOpacity="0.35" />
            <stop offset="1" stopColor="#ff2d6f" stopOpacity="0" />
          </radialGradient>
          <filter id="au-soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="18" />
          </filter>
          <filter id="au-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="40" />
          </filter>
        </defs>

        {/* outer arc sweeping round the top */}
        <path d="M-120 520 C 40 120, 520 -60, 1000 -20 S 1560 220, 1580 420" fill="none" stroke="url(#au-arc)" strokeWidth="70" filter="url(#au-soft)" opacity="0.75" />
        <path d="M-120 520 C 40 120, 520 -60, 1000 -20 S 1560 220, 1580 420" fill="none" stroke="#f0abfc" strokeOpacity="0.35" strokeWidth="1.2" />

        {/* the bright diagonal band */}
        <path d="M-80 300 C 300 260, 620 330, 900 360 S 1300 430, 1540 640 L 1540 760 C 1260 540, 980 450, 760 430 S 200 380, -80 420 Z" fill="url(#au-band)" filter="url(#au-soft)" />
        <ellipse cx="900" cy="360" rx="260" ry="70" fill="url(#au-core)" filter="url(#au-glow)" />

        {/* fine ribbons that follow the band */}
        <g fill="none" strokeLinecap="round">
          <path d="M-80 330 C 300 290, 640 350, 910 372 S 1310 450, 1540 670" stroke="#ffd1e0" strokeOpacity="0.45" strokeWidth="1" />
          <path d="M-80 360 C 300 330, 640 380, 900 400 S 1300 480, 1540 700" stroke="#f9a8d4" strokeOpacity="0.3" strokeWidth="1" />
          <path d="M-80 395 C 290 370, 620 410, 880 432 S 1280 515, 1540 735" stroke="#e879f9" strokeOpacity="0.22" strokeWidth="1" />
        </g>

        {/* lower purple swell */}
        <path d="M-60 900 C 300 760, 700 620, 1080 600 S 1500 700, 1540 520 L 1540 900 Z" fill="url(#au-lower)" filter="url(#au-soft)" opacity="0.8" />
        <g fill="none" strokeLinecap="round">
          <path d="M140 900 C 420 760, 760 650, 1100 640 S 1480 720, 1540 600" stroke="#c4b5fd" strokeOpacity="0.22" strokeWidth="1" />
          <path d="M260 900 C 520 790, 820 690, 1120 682 S 1470 760, 1540 660" stroke="#c4b5fd" strokeOpacity="0.16" strokeWidth="1" />
          <path d="M380 900 C 620 820, 880 735, 1140 728 S 1460 800, 1540 720" stroke="#c4b5fd" strokeOpacity="0.1" strokeWidth="1" />
        </g>

        {/* a few stars */}
        <g fill="#fff">
          <circle cx="760" cy="150" r="1" opacity="0.6" />
          <circle cx="840" cy="210" r="0.8" opacity="0.4" />
          <circle cx="1010" cy="180" r="1.1" opacity="0.5" />
          <circle cx="1180" cy="120" r="0.8" opacity="0.35" />
          <circle cx="620" cy="230" r="0.9" opacity="0.35" />
          <circle cx="1290" cy="260" r="1" opacity="0.4" />
          <circle cx="930" cy="250" r="0.7" opacity="0.5" />
        </g>
      </svg>
    </div>
  );
}
