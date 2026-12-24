// Parts of the site that are switched off until their pages are ready.
// Turn one back on here; every menu and page that shows it follows.
export const siteAvailability = {
  // "피부 고민" menu (PC and mobile) and the home concern items link to their pages.
  concernPages: false,
  // English / 中文 / 日本語 flags in the header (no translated pages yet).
  localeFlags: false,
} as const;
