// T3-1: the vendor portal (the OptimumSCS operators' pages) and the customer app are one app; the address decides
// which one answers (src/middleware.ts). The portal's address is the one whose first label is "admin"
// (admin.pos.localhost, admin.pos.optimumscs.com): the backend reserves "admin" as a customer name, so no customer
// address can have it. This only decides what is shown; the backend refuses /api/portal/* without an operator session.

export const PORTAL_HOST_LABEL = "admin"

/** The Host header (name, optional port) names the portal's address. */
export function isPortalHost(host: string | null | undefined): boolean {
  if (!host) return false
  return host.split(":")[0].split(".")[0].toLowerCase() === PORTAL_HOST_LABEL
}

/** One of the portal's pages: /portal and below. */
export function isPortalPath(pathname: string): boolean {
  return pathname === "/portal" || pathname.startsWith("/portal/")
}
