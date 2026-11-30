// T3-1: the portal's pages: the home (the operator's name from GET /api/portal/me and sign-out as a form POST with
// _csrf), the sign-in with Microsoft, and the not-authorised page.
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import PortalHomePage from "@/app/portal/page"
import PortalNotAuthorisedPage from "@/app/portal/not-authorised/page"
import PortalSignInPage from "@/app/portal/sign-in/page"

const replace = vi.fn()
// One router for every render, as Next's.
const router = { push: vi.fn(), replace, prefetch: vi.fn() }
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/portal",
}))

const fetchMock = vi.fn<typeof fetch>()
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
const OPERATOR = { name: "Pat Operator", email: "pat@example.com" }
const TOKEN = "csrf-token-value"

beforeEach(() => {
  replace.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  document.cookie = `XSRF-TOKEN=${TOKEN}; path=/`
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = "XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/"
})

describe("the portal's home", () => {
  it("shows the operator's name and email, and signs out by a form POST with _csrf", async () => {
    fetchMock.mockResolvedValue(json(200, OPERATOR))
    render(<PortalHomePage />)
    expect(await screen.findByText("Pat Operator")).toBeInTheDocument()
    expect(screen.getByText("pat@example.com")).toBeInTheDocument()
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/portal/me")

    const form = screen.getByRole("button", { name: "Sign out" }).closest("form")!
    expect(form.getAttribute("method")).toBe("post")
    expect(form.getAttribute("action")).toBe("/api/portal/logout")
    expect((form.querySelector('input[name="_csrf"]') as HTMLInputElement).value).toBe(TOKEN)
    expect(replace).not.toHaveBeenCalled()
  })

  it("signed out (401): goes to the sign-in page", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
    render(<PortalHomePage />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal/sign-in"))
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument()
  })

  it("not an operator (403): goes to the not-authorised page", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }))
    render(<PortalHomePage />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal/not-authorised"))
  })

  it.each([
    ["the network fails", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the backend answers 502", () => Promise.resolve(new Response(null, { status: 502 }))],
  ])("%s: says so, and Retry asks again", async (_, failure) => {
    fetchMock.mockImplementationOnce(failure)
    render(<PortalHomePage />)
    const retry = await screen.findByRole("button", { name: "Retry" })
    expect(screen.getByText("Can't reach the portal right now.")).toBeInTheDocument()
    fetchMock.mockResolvedValueOnce(json(200, OPERATOR))
    fireEvent.click(retry)
    expect(await screen.findByText("Pat Operator")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe("the portal's sign-in", () => {
  it("links to the backend's sign-in with Microsoft", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
    render(<PortalSignInPage />)
    expect(screen.getByRole("link", { name: "Sign in with Microsoft" }).getAttribute("href")).toBe("/api/portal/oauth2/authorization/entra")
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(replace).not.toHaveBeenCalled()
  })

  it("still signed in: goes on to the portal", async () => {
    fetchMock.mockResolvedValue(json(200, OPERATOR))
    render(<PortalSignInPage />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal"))
  })

  it("the backend unreachable: the link stays", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    render(<PortalSignInPage />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.getByRole("link", { name: "Sign in with Microsoft" })).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe("the portal's not-authorised page", () => {
  it("offers a sign-in with another account, and calls nothing", () => {
    render(<PortalNotAuthorisedPage />)
    expect(screen.getByRole("heading", { name: "Not authorised" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Sign in with another account" }).getAttribute("href")).toBe(
      "/api/portal/oauth2/authorization/entra?fresh=true",
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
