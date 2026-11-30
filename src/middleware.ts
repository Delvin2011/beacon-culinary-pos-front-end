import { NextResponse, type NextRequest } from "next/server"
import { API_PREFIX } from "@/lib/api-url"
import { isPortalHost, isPortalPath } from "@/lib/portal"

// T3-1: which app answers at this address (src/lib/portal.ts).
// - The portal's address: its pages (/ goes to /portal), the built files and the icon; under `npm run dev` also /api
//   (Caddy and Front Door send /api/* to the backend before it reaches this app). Everything else, the customer
//   screens and the service worker (/sw.js) included, is a plain 404.
// - A customer's address: everything as before, except the portal's pages, which are a plain 404.
// Front Door (production) and Caddy (the local stack) must pass the original Host header on.

const PORTAL_ALSO_SERVES = ["/_next/", `${API_PREFIX}/`]

// A path on the address the browser used. The standalone server's request URL names its own host (localhost), not
// that address, and Next needs an absolute redirect: so the Host header, and the scheme the gateway saw.
function onAddressUsed(request: NextRequest, path: string): URL {
  const scheme = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() || request.nextUrl.protocol.replace(":", "")
  return new URL(path, `${scheme}://${request.headers.get("host")}`)
}

function notFound() {
  return new NextResponse(null, { status: 404 })
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (!isPortalHost(request.headers.get("host"))) {
    return isPortalPath(pathname) ? notFound() : NextResponse.next()
  }
  if (pathname === "/") return NextResponse.redirect(onAddressUsed(request, "/portal"))
  if (isPortalPath(pathname) || pathname === "/icon.svg" || PORTAL_ALSO_SERVES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next()
  }
  return notFound()
}
