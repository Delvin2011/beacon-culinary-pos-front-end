// @vitest-environment node
import { describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { middleware } from "@/middleware"
import { isPortalHost } from "@/lib/portal"

function at(host: string, path: string) {
  return middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }))
}

// NextResponse.next() marks the request as passed on; a 404 or a redirect is answered here.
const passedOn = (response: Response) => response.headers.get("x-middleware-next") === "1"

describe("the portal's address", () => {
  it("is the one whose first label is admin, whatever the case or port", () => {
    expect(isPortalHost("admin.pos.localhost")).toBe(true)
    expect(isPortalHost("ADMIN.pos.optimumscs.com")).toBe(true)
    expect(isPortalHost("admin.pos.localhost:3200")).toBe(true)
    expect(isPortalHost("demo.pos.localhost")).toBe(false)
    expect(isPortalHost("admins.pos.localhost")).toBe(false)
    expect(isPortalHost("demo.admin.pos.localhost")).toBe(false)
    expect(isPortalHost("127.0.0.1:3200")).toBe(false)
    expect(isPortalHost(null)).toBe(false)
  })

  it("sends / to /portal on the address the browser used, not the server's own", () => {
    const behindGateway = new NextRequest("http://localhost:3000/", {
      headers: { host: "admin.pos.localhost", "x-forwarded-proto": "https" },
    })
    const response = middleware(behindGateway)
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("https://admin.pos.localhost/portal")

    const direct = middleware(new NextRequest("http://localhost:3200/", { headers: { host: "admin.pos.localhost:3200" } }))
    expect(direct.headers.get("location")).toBe("http://admin.pos.localhost:3200/portal")
  })

  it.each([
    "/portal",
    "/portal/sign-in",
    "/portal/not-authorised",
    "/portal/customers/new",
    "/portal/customers/acme",
    "/portal/audit",
    "/_next/static/chunks/main.js",
    "/icon.svg",
    "/api/portal/me",
    "/api/portal/customers",
  ])(
    "serves %s",
    (path) => {
      expect(passedOn(at("admin.pos.localhost", path))).toBe(true)
    },
  )

  it.each(["/pos", "/pos/login", "/login", "/dashboard", "/board", "/invite", "/sw.js", "/portals", "/api"])(
    "answers %s with a plain 404",
    async (path) => {
      const response = at("admin.pos.localhost", path)
      expect(response.status).toBe(404)
      expect(await response.text()).toBe("")
    },
  )
})

describe("a customer's address", () => {
  it.each([
    "/portal",
    "/portal/",
    "/portal/sign-in",
    "/portal/not-authorised",
    "/portal/customers/new",
    "/portal/customers/acme",
    "/portal/audit",
  ])("answers %s with a plain 404", async (path) => {
    const response = at("demo.pos.localhost", path)
    expect(response.status).toBe(404)
    expect(await response.text()).toBe("")
  })

  it.each(["/", "/pos", "/login", "/board", "/sw.js", "/portals", "/api/health"])("serves %s as before", (path) => {
    expect(passedOn(at("demo.pos.localhost", path))).toBe(true)
  })
})
