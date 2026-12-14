/** Types of the search panel. Mirrors the backend app/Support/Search. */

export interface Localized {
  en: string
  ar: string
}

export type FieldType = 'char' | 'number' | 'date' | 'datetime' | 'boolean' | 'selection' | 'relation'

export type Operator =
  'ilike' | 'not_ilike' | '=' | '!=' | '>' | '>=' | '<' | '<=' | 'between' | 'in' | 'not_in' | 'set' | 'not_set' | 'is_true' | 'is_false'

export type Interval = 'year' | 'quarter' | 'month' | 'week' | 'day'

export interface FieldDefinition {
  key: string
  label: Localized
  type: FieldType
  operators: Operator[]
  options?: { value: string; label: Localized }[]
  groupable: boolean
}

export interface SearchFieldDefinition {
  key: string
  label: Localized
  relation: boolean
}

export interface FilterDefinition {
  key: string
  label: Localized
  type: 'filter' | 'date'
  /** Date filters: the field the periods apply to. */
  field?: string
}

export interface SearchDefinition {
  search_fields: SearchFieldDefinition[]
  /** Sections of the Filters menu. */
  filters: FilterDefinition[][]
  /** Group By menu entries: "gender", "created_at:month". */
  group_bys: string[]
  fields: FieldDefinition[]
  timezone: string
}

export interface FieldValue {
  /** Typed text, or the chosen record's name. */
  label: string
  /** Set when a specific related record was chosen. */
  id?: string
  /** The chosen record's name in both languages, so the facet follows the language switch. */
  names?: Localized
}

export interface CustomRule {
  field: string
  op: Operator
  value?: unknown
  /** Names of chosen records, kept only to describe the facet. */
  labels?: Localized[]
}

export interface CustomFilter {
  match: 'all' | 'any'
  rules: CustomRule[]
}

/** What is sent to the API as ?q=… and stored in favorites. */
export interface SearchQuery {
  fields?: { key: string; values: FieldValue[] }[]
  filters?: string[]
  dates?: Record<string, string[]>
  custom?: CustomFilter[]
  group_by?: string[]
}

export interface Favorite {
  id: string
  /** English and Arabic names; at least one is set. */
  name_en: string | null
  name_ar: string | null
  query: SearchQuery
  sort: string | null
  is_default: boolean
  is_shared: boolean
  is_mine: boolean
  owner?: string
}

/** Everything the user has selected in the panel. */
export interface SearchState {
  favorite: Pick<Favorite, 'id' | 'name_en' | 'name_ar' | 'query'> | null
  fields: { key: string; values: FieldValue[] }[]
  filters: string[]
  dates: Record<string, string[]>
  custom: CustomFilter[]
  groupBy: string[]
}

export type FacetKind = 'favorite' | 'field' | 'filter' | 'custom' | 'groupBy'

export interface Facet {
  /** Stable id used to remove the facet. */
  id: string
  kind: FacetKind
  /** Field label shown in the coloured part, for field facets. */
  title?: string
  values: string[]
  /** Word joining the values: "or" for filters and fields, ">" for group-bys. */
  separator: 'or' | '>'
}

export interface Group {
  value: string | number | boolean | null
  label: Localized | null
  count: number
}

export interface GroupsResponse {
  by: string
  field: string
  interval: Interval | null
  groups: Group[]
}
