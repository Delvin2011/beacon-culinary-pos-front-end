// T3-3: the portal's customer helpers: paths, words for every refusal code, the slug's format, the address preview.
import { describe, expect, it } from "vitest"
import {
  checklistWords,
  customerAddressPreview,
  customerAddressUrl,
  customerApi,
  formatPortalTime,
  refusalField,
  refusalWords,
  slugFormatProblem,
  statusWords,
} from "@/lib/portal-customers"

// The backend's doc (section 1), its code (REFUSED, INVALID_PAGE) and the recent sign-in.
const CODES = [
  "CUSTOMER_NOT_FOUND",
  "INVALID_SLUG",
  "RESERVED_SLUG",
  "INVALID_NAME",
  "INVALID_FIRST_ADMIN_EMAIL",
  "INVALID_FIRST_ADMIN_NAME",
  "SLUG_TAKEN",
  "ADDRESS_TAKEN",
  "INVALID_REASON",
  "WRONG_STATUS",
  "REQUEST_OPEN",
  "NO_DATABASE",
  "NOTHING_TO_RETRY",
  "NO_FIRST_ADMIN",
  "FIRST_ADMIN_SET_UP",
  "RECENT_SIGN_IN_REQUIRED",
  "REFUSED",
  "INVALID_PAGE",
]

describe("the API's paths", () => {
  it("names a customer and its actions, the slug encoded", () => {
    expect(customerApi("acme")).toBe("/portal/customers/acme")
    expect(customerApi("acme", "first-admin-invite")).toBe("/portal/customers/acme/first-admin-invite")
    expect(customerApi("a/b")).toBe("/portal/customers/a%2Fb")
  })
})

describe("refusals in words", () => {
  it.each(CODES)("%s has its own words", (code) => {
    expect(refusalWords(code)).not.toBe(refusalWords(null))
  })

  it("an unknown or missing code: a generic sentence (the caller shows the code)", () => {
    expect(refusalWords("SOMETHING_NEW")).toBe("The portal refused this.")
    expect(refusalWords(null)).toBe("The portal refused this.")
  })

  it("puts each create refusal next to its field", () => {
    expect(["INVALID_SLUG", "RESERVED_SLUG", "SLUG_TAKEN", "ADDRESS_TAKEN"].map(refusalField)).toEqual(["slug", "slug", "slug", "slug"])
    expect(refusalField("INVALID_NAME")).toBe("name")
    expect(refusalField("INVALID_FIRST_ADMIN_NAME")).toBe("firstAdminName")
    expect(refusalField("INVALID_FIRST_ADMIN_EMAIL")).toBe("firstAdminEmail")
    expect(refusalField("WRONG_STATUS")).toBeNull()
    expect(refusalField(null)).toBeNull()
  })
})

describe("the slug's format (format only)", () => {
  it.each(["abc", "acme", "acme-foods", "a1-b2-c3", "123", "a".repeat(40)])("accepts %s", (slug) => {
    expect(slugFormatProblem(slug)).toBeNull()
  })

  it.each(["ab", "a".repeat(41), "", "Acme", "acme--foods", "-acme", "acme-", "acme_foods", "acme foods", "acmé"])("refuses %j", (slug) => {
    expect(slugFormatProblem(slug)).not.toBeNull()
  })

  it("leaves reserved names to the backend", () => {
    expect(slugFormatProblem("www")).toBeNull()
  })
})

describe("the address preview", () => {
  it("is the slug in place of the portal's first label, port kept", () => {
    expect(customerAddressPreview("acme", { protocol: "https:", host: "admin.pos.localhost" })).toBe("https://acme.pos.localhost")
    expect(customerAddressPreview("acme", { protocol: "https:", host: "admin.pos.optimumscs.com" })).toBe("https://acme.pos.optimumscs.com")
    expect(customerAddressPreview("acme", { protocol: "http:", host: "admin.pos.localhost:3200" })).toBe("http://acme.pos.localhost:3200")
  })

  it("a created customer's address links on the portal's scheme and port", () => {
    expect(customerAddressUrl("acme.pos.localhost", { protocol: "https:", port: "" })).toBe("https://acme.pos.localhost")
    expect(customerAddressUrl("acme.pos.localhost", { protocol: "http:", port: "3200" })).toBe("http://acme.pos.localhost:3200")
  })

  it("none away from a portal address", () => {
    expect(customerAddressPreview("acme", { protocol: "http:", host: "127.0.0.1:3200" })).toBeNull()
    expect(customerAddressPreview("acme", { protocol: "https:", host: "demo.pos.localhost" })).toBeNull()
  })
})

describe("words for statuses, checklist items and times", () => {
  it("known values in words, unknown as they came", () => {
    expect(statusWords("MIGRATION_FAILED")).toBe("Database update failed")
    expect(statusWords("NEW_STATUS")).toBe("NEW_STATUS")
    expect(checklistWords("TILL_REGISTERED")).toBe("A till registered")
    expect(checklistWords("NEW_ITEM")).toBe("NEW_ITEM")
  })

  it("a missing time is a dash, a bad one as it came", () => {
    expect(formatPortalTime(null)).toBe("—")
    expect(formatPortalTime("not a time")).toBe("not a time")
    expect(formatPortalTime("2026-12-01T10:00:00Z")).toMatch(/1 Dec 2026, \d\d:\d\d:00/)
  })
})
