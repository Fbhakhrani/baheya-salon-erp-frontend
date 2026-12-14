/**
 * The company's name, shown before sign-in (login page, browser tab). After sign-in the name
 * comes from the company record. Change it in .env (VITE_BRAND_NAME_EN / VITE_BRAND_NAME_AR).
 */
export const brand = {
  nameEn: (import.meta.env.VITE_BRAND_NAME_EN as string | undefined) || 'Baheya',
  nameAr: (import.meta.env.VITE_BRAND_NAME_AR as string | undefined) || 'بهية',
}

export function brandName(locale: string): string {
  return locale === 'ar' ? brand.nameAr : brand.nameEn
}
