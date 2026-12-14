# Baheya Salon ERP — Web App

The web app of Baheya Salon ERP: one company with several branches, in Arabic and English. It talks
to the API in the `baheya-salon-erp-backend` repository; see that repository's README for
installing both on a server.

The company name shown before sign-in is set in `.env` (`VITE_BRAND_NAME_EN`, `VITE_BRAND_NAME_AR`;
default Baheya / بهية) and the logo is `public/favicon.svg`. After sign-in the name comes from the
company record.

**Author:** Faizan Yousuf

---

## Stack

|           |                                                                   |
| --------- | ----------------------------------------------------------------- |
| Framework | Vue 3.5 (`<script setup>`, Composition API) + TypeScript (strict) |
| Build     | Vite 8                                                            |
| State     | Pinia                                                             |
| Routing   | Vue Router, every page lazy-loaded                                |
| Styling   | Tailwind CSS 4 with design tokens in `src/styles/main.css`        |
| i18n      | vue-i18n, Arabic (RTL, default) and English                       |
| Icons     | lucide                                                            |
| Tests     | Vitest + Vue Test Utils                                           |
| Quality   | ESLint (type-aware) + Prettier, both enforced in CI               |

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
```

The dev server proxies `/api` and `/sanctum` to the API at `http://127.0.0.1:8000`
(change it with `VITE_API_PROXY` in `.env.local`). Same-origin requests keep sign-in in an
httpOnly cookie; no token is ever stored in the browser.

## Scripts

| Command          | What it does                                     |
| ---------------- | ------------------------------------------------ |
| `npm run dev`    | Development server                               |
| `npm run build`  | Type-check and build for production into `dist/` |
| `npm run lint`   | ESLint                                           |
| `npm run format` | Prettier                                         |
| `npm test`       | Unit tests                                       |

## Project layout

```
src/
  app/            http client, i18n, router (guards for sign-in and permissions), brand name
  components/ui/      the design system: buttons, inputs, cards, dialogs, list table, pager, toasts
  components/search/  the Odoo-style search panel (facets, filters, group-by, favorites, custom filters)
  composables/        useListView (search, groups, sort and page kept in the URL), useFormat, useToast
  layouts/        auth layout, app shell (side nav, top bar)
  locales/        ar.json, en.json
  modules/        one folder per business area, each with its api.ts and views/
    auth/         sign-in, session store
    dashboard/
    clients/
    services/     service menu, categories, branches offering each service, commission
    staff/        staff, their branches, skills (services) and commission
    bookings/     day calendar by staff, booking form, walk-in queue, all bookings
    pos/          the till: one cart, split payments, receipts with the ZATCA QR, invoices, refunds,
                  cashier shifts
    inventory/    products, receipts, stock counts, transfers, warehouses, categories
    settings/     company settings: default commission, VAT, costing, tills
    branches/
    offers/       packages, memberships and deals
    reports/      sales, payments, staff, services and products, VAT
    zatca/        e-invoicing: seller details, branch onboarding, invoice status
  types/          API response types
```

## Search panel

Every list uses the same panel, which works like Odoo's:

- **Typing** suggests "Search _Name_ for: …" for each searchable field. Relation fields (e.g. branch)
  expand with ▸ / → to pick an exact record. Enter adds the facet; more values for the same field
  become "Name: sara **or** noura". Backspace in an empty box removes the last facet.
- **Filters**: predefined filters, grouped in sections (same section = OR, different sections = AND);
  date filters with the last three months, quarters and years; **Add Custom Filter** builds rules on
  any field, matched all or any.
- **Group By**: nested groups with counts; date fields by year, quarter, month, week or day;
  **Add Custom Group** for any other field. Groups open into sub-groups or records (80 per page).
- **Favorites**: save the current search (with its sort) under an English name, an Arabic name or
  both; the menu shows the name in the current language. Optionally the default and/or shared
  with the team. The ✎ icon on your own favorites renames them or changes default / shared. The default favorite opens with the list.
- The pager shows "1-20 / 240"; click the range to type another, such as 1-80.

The panel is driven by the definition the API returns, so adding search to a new list only needs a
`SearchView` on the backend and `useListView` + `<SearchPanel>` on the page (see `ClientListView.vue`).

## Conventions

- One component per job; shared UI lives in `components/ui` and is reused, never copied.
- Pages read and write through their module's `api.ts`; components never call `axios` directly.
- The server decides permissions. The session store only hides what a user cannot use.
- Every user-facing string is in both locale files; a test fails if a key is missing in either.
- Layout uses logical properties (`ms-`, `pe-`, `start-`) so Arabic and English mirror correctly.

## Licence

Proprietary. © Faizan Yousuf. All rights reserved.
