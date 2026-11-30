"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { apiFetch, portalApiAddress, readXsrfToken } from "@/lib/api-fetch"
import { PORTAL_NAME, PORTAL_NOT_AUTHORISED, PORTAL_SIGN_IN } from "@/lib/portal"

interface Operator {
  name: string
  email: string
}

type View = { kind: "loading" } | { kind: "signed-in"; operator: Operator; csrf: string } | { kind: "unreachable" }

// T3-1: the portal's home: the operator from GET /api/portal/me (which also sets the XSRF-TOKEN cookie) and sign-out.
// Sign-out is a form POST with _csrf: the backend ends the session and redirects to Microsoft's sign-out, which a
// fetch can't follow. Signed out (401): the sign-in page; not an operator (403): the not-authorised page.
export default function PortalHomePage() {
  const router = useRouter()
  const [view, setView] = useState<View>({ kind: "loading" })

  const load = useCallback(async () => {
    setView({ kind: "loading" })
    try {
      const res = await apiFetch("/portal/me", { cache: "no-store" })
      if (res.status === 401) return router.replace(PORTAL_SIGN_IN)
      if (res.status === 403) return router.replace(PORTAL_NOT_AUTHORISED)
      if (!res.ok) throw new Error(`GET /portal/me: ${res.status}`)
      const operator = (await res.json()) as Operator
      setView({ kind: "signed-in", operator, csrf: readXsrfToken() ?? "" })
    } catch {
      setView({ kind: "unreachable" })
    }
  }, [router])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b bg-background px-6 py-3">
        <span className="font-semibold">{PORTAL_NAME}</span>
        {view.kind === "signed-in" && (
          <div className="flex items-center gap-4">
            <span className="text-right text-sm">
              <span className="block font-medium">{view.operator.name}</span>
              <span className="block text-muted-foreground">{view.operator.email}</span>
            </span>
            <form method="post" action={portalApiAddress("/portal/logout")}>
              <input type="hidden" name="_csrf" value={view.csrf} />
              <Button type="submit" variant="outline" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        )}
      </header>
      <main className="p-6">
        {view.kind === "loading" && <p className="text-sm text-muted-foreground">Loading…</p>}
        {view.kind === "signed-in" && <p className="text-sm text-muted-foreground">Signed in. The portal&apos;s tools come next.</p>}
        {view.kind === "unreachable" && (
          <div className="flex items-center gap-4">
            <p className="text-sm">Can&apos;t reach the portal right now.</p>
            <Button size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        )}
      </main>
    </>
  )
}
