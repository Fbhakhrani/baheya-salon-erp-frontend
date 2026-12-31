import { brandOf } from './brands'

/**
 * The brand this build is for (VITE_BRAND in .env), shown before sign-in (login page, browser
 * tab) and for its logos. After sign-in the name comes from the company record.
 * VITE_BRAND_NAME_EN / VITE_BRAND_NAME_AR can still override the name.
 */
export const brand = brandOf(import.meta.env.VITE_BRAND as string | undefined, {
  en: import.meta.env.VITE_BRAND_NAME_EN as string | undefined,
  ar: import.meta.env.VITE_BRAND_NAME_AR as string | undefined,
})

export function brandName(locale: string): string {
  return locale === 'ar' ? brand.nameAr : brand.nameEn
}
