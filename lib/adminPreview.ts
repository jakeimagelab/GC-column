export function isAdminPreview() {
  if (process.env.NODE_ENV !== "development") return false;
  return process.env.ADMIN_PREVIEW === "1";
}
