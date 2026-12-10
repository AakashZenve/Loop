export const THEME_ROTATION_INTERVAL_MS = 30000;

function hexToRgb(hex) {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA, hexB, weightB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

const RAW_THEMES = [
  {
    id: '01',
    name: 'Premium Ocean Blue',
    uiStyle: 'Clean glassmorphism',
    uiKey: 'glass',
    primary: '#0066FF',
    secondary: '#00B8D9',
    background: '#F4F8FF',
    accent: '#173B75',
  },
  {
    id: '02',
    name: 'Sunset Orange',
    uiStyle: 'Warm gradient design',
    uiKey: 'gradient',
    primary: '#FF6B35',
    secondary: '#FFB347',
    background: '#FFF7F0',
    accent: '#E94E1B',
  },
  {
    id: '03',
    name: 'Royal Purple',
    uiStyle: 'Premium luxury design',
    uiKey: 'luxury',
    primary: '#7138D8',
    secondary: '#B56BFF',
    background: '#F8F3FF',
    accent: '#421B85',
  },
  {
    id: '04',
    name: 'Emerald Green',
    uiStyle: 'Fresh modern design',
    uiKey: 'fresh',
    primary: '#079669',
    secondary: '#42D6A4',
    background: '#F1FBF6',
    accent: '#075E48',
  },
  {
    id: '05',
    name: 'Rose Pink',
    uiStyle: 'Elegant soft design',
    uiKey: 'soft',
    primary: '#EC4899',
    secondary: '#FB7185',
    background: '#FFF4F8',
    accent: '#A61B5B',
  },
  {
    id: '06',
    name: 'Royal Gold',
    uiStyle: 'Premium golden design',
    uiKey: 'gold',
    primary: '#C58B19',
    secondary: '#F5C451',
    background: '#FFFAED',
    accent: '#75500A',
  },
  {
    id: '07',
    name: 'Sky Blue',
    uiStyle: 'Minimal clean design',
    uiKey: 'minimal',
    primary: '#168BDF',
    secondary: '#63C8FF',
    background: '#F0F9FF',
    accent: '#155A91',
  },
  {
    id: '08',
    name: 'Coral Red',
    uiStyle: 'Bold modern design',
    uiKey: 'bold',
    primary: '#EF4444',
    secondary: '#FF8066',
    background: '#FFF5F3',
    accent: '#991B1B',
  },
  {
    id: '09',
    name: 'Teal Ocean',
    uiStyle: 'Sophisticated design',
    uiKey: 'teal',
    primary: '#0D9488',
    secondary: '#5EEAD4',
    background: '#F0FDFA',
    accent: '#115E59',
  },
  {
    id: '10',
    name: 'Lavender Dream',
    uiStyle: 'Soft gradient design',
    uiKey: 'lavender',
    primary: '#8B5CF6',
    secondary: '#C4B5FD',
    background: '#F7F5FF',
    accent: '#5B21B6',
  },
  {
    id: '11',
    name: 'Midnight Navy',
    uiStyle: 'Professional corporate design',
    uiKey: 'corporate',
    primary: '#2563EB',
    secondary: '#38BDF8',
    background: '#EAF1FF',
    accent: '#142B55',
  },
  {
    id: '12',
    name: 'Mint Fresh',
    uiStyle: 'Fresh minimal design',
    uiKey: 'mint',
    primary: '#10B981',
    secondary: '#A3E635',
    background: '#F5FFF7',
    accent: '#047857',
  },
  {
    id: '13',
    name: 'Cherry Blossom',
    uiStyle: 'Elegant creative design',
    uiKey: 'creative',
    primary: '#DB2777',
    secondary: '#F9A8D4',
    background: '#FFF1F7',
    accent: '#9D174D',
  },
  {
    id: '14',
    name: 'Aqua Glass',
    uiStyle: 'Glassmorphism and transparent surfaces',
    uiKey: 'aqua',
    primary: '#0891B2',
    secondary: '#67E8F9',
    background: '#ECFEFF',
    accent: '#155E75',
  },
  {
    id: '15',
    name: 'Peach Cream',
    uiStyle: 'Soft premium design',
    uiKey: 'peach',
    primary: '#F97316',
    secondary: '#FDBA74',
    background: '#FFFAF2',
    accent: '#9A3412',
  },
  {
    id: '16',
    name: 'Indigo Professional',
    uiStyle: 'Modern SaaS design',
    uiKey: 'saas',
    primary: '#4F46E5',
    secondary: '#818CF8',
    background: '#F5F5FF',
    accent: '#312E81',
  },
  {
    id: '17',
    name: 'Spring Green',
    uiStyle: 'Natural fresh design',
    uiKey: 'natural',
    primary: '#65A30D',
    secondary: '#BEF264',
    background: '#FAFEEB',
    accent: '#3F6212',
  },
  {
    id: '18',
    name: 'Ruby Luxury',
    uiStyle: 'Premium luxury design',
    uiKey: 'ruby',
    primary: '#BE123C',
    secondary: '#FB7185',
    background: '#FFF1F2',
    accent: '#881337',
  },
  {
    id: '19',
    name: 'Electric Blue',
    uiStyle: 'Futuristic modern design',
    uiKey: 'futuristic',
    primary: '#1D4ED8',
    secondary: '#60A5FA',
    background: '#EFF6FF',
    accent: '#1E3A8A',
  },
  {
    id: '20',
    name: 'Cinematic Loopiaz',
    uiStyle: 'Cinematic gradients inspired by the Loopiaz brand',
    uiKey: 'cinematic',
    primary: '#FF6A00',
    secondary: '#A855F7',
    background: '#F5F3FF',
    accent: '#172554',
  },
];

function buildThemeTokens(raw) {
  const isGlass = raw.uiKey === 'glass' || raw.uiKey === 'aqua';
  const isGradient =
    raw.uiKey === 'gradient' ||
    raw.uiKey === 'lavender' ||
    raw.uiKey === 'cinematic' ||
    raw.uiKey === 'soft' ||
    raw.uiKey === 'peach';
  const isLuxury =
    raw.uiKey === 'luxury' || raw.uiKey === 'gold' || raw.uiKey === 'ruby';
  const isMinimal =
    raw.uiKey === 'minimal' ||
    raw.uiKey === 'corporate' ||
    raw.uiKey === 'mint' ||
    raw.uiKey === 'saas';

  const isBrightPrimary = relativeLuminance(raw.primary) > 0.24;
  // Ensure accessible text & primary button fills while keeping --primary-color exact
  const primaryText = isBrightPrimary
    ? mixHex(raw.primary, raw.accent, 0.3)
    : raw.primary;
  const primaryButtonStart = isBrightPrimary
    ? mixHex(raw.primary, raw.accent, 0.26)
    : raw.primary;
  const primaryHover = mixHex(primaryButtonStart, raw.accent, 0.35);
  const buttonEnd =
    raw.uiKey === 'cinematic'
      ? mixHex(raw.primary, raw.secondary, 0.35)
      : isGradient || isLuxury || raw.uiKey === 'bold' || raw.uiKey === 'futuristic'
      ? mixHex(primaryButtonStart, raw.accent, 0.34)
      : mixHex(primaryButtonStart, raw.accent, 0.2);

  // Readable foreground on secondary highlights
  const onSecondary = relativeLuminance(raw.secondary) > 0.34 ? '#0F172A' : '#FFFFFF';
  const secondaryHover = mixHex(raw.secondary, raw.primary, 0.16);

  const primarySoft = mixHex('#FFFFFF', raw.primary, 0.11);
  const primarySoftHover = mixHex('#FFFFFF', raw.primary, 0.18);
  const primaryBorder = mixHex('#FFFFFF', raw.primary, 0.28);
  const accentSoft = mixHex('#FFFFFF', raw.accent, 0.1);
  const surfaceMuted = mixHex(raw.background, raw.primary, 0.06);
  const borderColor = isGlass
    ? rgba(mixHex('#CBD5E1', raw.primary, 0.3), 0.72)
    : mixHex('#E2E8F0', raw.primary, 0.18);
  const borderStrong = mixHex('#CBD5E1', raw.primary, 0.34);

  const headingColor = mixHex('#0B1220', raw.accent, 0.35);
  const textColor = mixHex('#1E293B', raw.accent, 0.18);
  const textMuted = mixHex('#475569', raw.accent, 0.15);

  const surfaceColor = isGlass
    ? 'rgba(255, 255, 255, 0.78)'
    : isGradient
    ? mixHex('#FFFFFF', raw.background, 0.35)
    : '#FFFFFF';

  const cardBackground = isGlass
    ? 'linear-gradient(145deg, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.68) 100%)'
    : isGradient
    ? `linear-gradient(160deg, #FFFFFF 0%, ${mixHex('#FFFFFF', raw.background, 0.72)} 100%)`
    : isLuxury
    ? `linear-gradient(165deg, #FFFFFF 0%, ${mixHex('#FFFFFF', raw.background, 0.55)} 100%)`
    : '#FFFFFF';

  const inputBackground = isGlass
    ? 'rgba(255, 255, 255, 0.88)'
    : mixHex('#FFFFFF', raw.background, 0.25);

  const buttonGradient =
    raw.uiKey === 'cinematic'
      ? `linear-gradient(135deg, ${primaryButtonStart} 0%, ${mixHex(raw.primary, raw.secondary, 0.45)} 100%)`
      : isMinimal
      ? `linear-gradient(135deg, ${primaryButtonStart} 0%, ${mixHex(primaryButtonStart, raw.accent, 0.16)} 100%)`
      : `linear-gradient(135deg, ${primaryButtonStart} 0%, ${buttonEnd} 100%)`;

  const bannerBackground = `linear-gradient(135deg, ${mixHex(raw.background, raw.primary, 0.12)} 0%, ${mixHex(raw.background, raw.secondary, 0.16)} 100%)`;

  const navBackground = isGlass
    ? rgba(raw.background, 0.78)
    : rgba(mixHex('#FFFFFF', raw.background, 0.5), 0.92);

  const footerBackground = `linear-gradient(180deg, ${mixHex('#FFFFFF', raw.background, 0.5)} 0%, ${raw.background} 100%)`;

  const shadowColor = rgba(raw.primary, isLuxury || raw.uiKey === 'futuristic' ? 0.18 : 0.13);
  const cardShadow = isGlass
    ? `0 10px 30px -10px ${shadowColor}, 0 2px 10px rgba(15, 23, 42, 0.04)`
    : isLuxury
    ? `0 12px 28px -10px ${shadowColor}, 0 2px 8px rgba(15, 23, 42, 0.06)`
    : `0 6px 20px -8px ${shadowColor}, 0 1px 4px rgba(15, 23, 42, 0.05)`;

  const glassBlur = isGlass ? 'blur(14px)' : isGradient || isLuxury ? 'blur(8px)' : 'blur(6px)';

  return {
    ...raw,
    cssVars: {
      '--primary-color': raw.primary,
      '--primary-text': primaryText,
      '--primary-hover': primaryHover,
      '--primary-soft': primarySoft,
      '--primary-soft-hover': primarySoftHover,
      '--primary-border': primaryBorder,
      '--secondary-color': raw.secondary,
      '--secondary-hover': secondaryHover,
      '--on-secondary': onSecondary,
      '--background-color': raw.background,
      '--surface-color': surfaceColor,
      '--surface-elevated': '#FFFFFF',
      '--surface-muted': surfaceMuted,
      '--text-color': textColor,
      '--text-muted': textMuted,
      '--heading-color': headingColor,
      '--border-color': borderColor,
      '--border-strong': borderStrong,
      '--button-gradient': buttonGradient,
      '--card-background': cardBackground,
      '--card-border': isGlass ? rgba('#FFFFFF', 0.85) : borderColor,
      '--input-background': inputBackground,
      '--accent-color': raw.accent,
      '--accent-soft': accentSoft,
      '--shadow-color': shadowColor,
      '--card-shadow': cardShadow,
      '--nav-background': navBackground,
      '--footer-background': footerBackground,
      '--banner-background': bannerBackground,
      '--glass-blur': glassBlur,
    },
  };
}

export const THEMES = RAW_THEMES.map(buildThemeTokens);
