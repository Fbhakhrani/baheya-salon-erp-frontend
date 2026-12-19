import { useI18n } from 'vue-i18n'

/** A record's name in the language on screen: Arabic when there is one, else English. */
export function useLocalName() {
  const { locale } = useI18n()

  return (item?: { name_en: string | null; name_ar: string | null } | null): string =>
    item ? (locale.value === 'ar' && item.name_ar) || item.name_en || '' : ''
}
