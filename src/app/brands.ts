/**
 * The brands this app is built for: each one's name, logos and colour set. The build picks one
 * with VITE_BRAND in .env (baheya when unset); its colours are in styles/main.css under
 * html[data-brand]. Plain data, so the build config (index.html) reads it too.
 */
export interface BrandDefinition {
  key: string
  nameEn: string
  nameAr: string
  /** A moving 3D picture of the system on the sign-in page, in place of a plain panel. */
  animatedSignIn: boolean
  /** Logos and icons, served from /public. */
  assets: {
    /** Square icon: menu, loading screens. */
    appIcon: string
    /** For a dark or coloured background (sign-in page). */
    logoOnDark: string
    /** Black, for printed receipts. */
    logoForPrint: string
    /** In colour, on white (gift cards). */
    wordmark: string
    favicon: string
    /** Phone home-screen icon, 180×180. */
    touchIcon: string
  }
}

const BAHEYA: BrandDefinition = {
  key: 'baheya',
  nameEn: 'Baheya',
  nameAr: 'بهية',
  animatedSignIn: false,
  assets: {
    appIcon: '/brand/baheya-app-icon.svg',
    logoOnDark: '/brand/baheya-logo-white.svg',
    logoForPrint: '/brand/baheya-monogram-black.svg',
    wordmark: '/brand/baheya-wordmark.svg',
    favicon: '/favicon.svg',
    touchIcon: '/brand/baheya-icon-180.png',
  },
}

const BRANDS: Record<string, BrandDefinition> = {
  baheya: BAHEYA,
  macros: {
    key: 'macros',
    nameEn: 'Macros',
    nameAr: 'ماكروس',
    animatedSignIn: true,
    assets: {
      appIcon: '/brand/macros-app-icon.png',
      logoOnDark: '/brand/macros-logo-white.png',
      logoForPrint: '/brand/macros-logo-black.png',
      wordmark: '/brand/macros-wordmark.png',
      favicon: '/brand/macros-favicon.png',
      touchIcon: '/brand/macros-icon-180.png',
    },
  },
}

/** The brand for a key (unknown or empty: Baheya), with the names optionally overridden. */
export function brandOf(key?: string, names: { en?: string; ar?: string } = {}): BrandDefinition {
  const base = BRANDS[key ?? ''] ?? BAHEYA
  return { ...base, nameEn: names.en || base.nameEn, nameAr: names.ar || base.nameAr }
}
