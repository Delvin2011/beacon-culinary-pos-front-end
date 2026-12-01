"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Check, Circle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RefusalText } from "@/components/portal/refusal-text"
import { usePortalCall } from "@/components/portal/use-portal-call"
import { readApiError } from "@/lib/api-error"
import { PORTAL_HOME } from "@/lib/portal"
import {
  type CustomerDetail,
  POLL_LIMIT_MS,
  POLL_MS,
  checklistWords,
  customerAddressUrl,
  customerApi,
  failedProvision,
  formatPortalTime,
  isBeingProvisioned,
  statusWords,
} from "@/lib/portal-customers"

type View =
  | { kind: "loading" }
  | { kind: "loaded"; detail: CustomerDetail; checkedAt: number; refreshFailed: boolean }
  | { kind: "refused"; code: string | null }
  | { kind: "unreachable" }

const heading = "text-lg font-semibold leading-none tracking-tight"

// T3-3: one customer (GET /portal/customers/{slug}): status, address, schema version, the onboarding checklist, the
// provisioning requests and runs (newest first, as the backend sends them). While the worker provisions it
// (PROVISIONING with an open request) this customer alone is asked again every POLL_MS, each time after the last
// answer; it stops when the customer is ACTIVE (or any status but PROVISIONING), when its request has ended (FAILED),
// when the operator leaves the page, or after POLL_LIMIT_MS (Refresh starts it again).
export default function CustomerPage() {
  const call = usePortalCall()
  const { slug } = useParams<{ slug: string }>()
  const [view, setView] = useState<View>({ kind: "loading" })
  const [stalled, setStalled] = useState(false)
  const [where, setWhere] = useState<{ protocol: string; port: string } | null>(null)
  const pollingSince = useRef<number | null>(null)

  // quiet: a poll, which keeps the page as it is when it fails.
  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setView({ kind: "loading" })
      try {
        const res = await call(customerApi(slug))
        if (!res) return
        if (res.ok) {
          const detail = (await res.json()) as CustomerDetail
          return setView({ kind: "loaded", detail, checkedAt: Date.now(), refreshFailed: false })
        }
        if (res.status >= 500) throw new Error(`GET customer: ${res.status}`)
        const { code } = await readApiError(res)
        setView({ kind: "refused", code })
      } catch {
        setView((current) =>
          quiet && current.kind === "loaded" ? { ...current, checkedAt: Date.now(), refreshFailed: true } : { kind: "unreachable" },
        )
      }
    },
    [call, slug],
  )

  const refresh = useCallback(() => {
    pollingSince.current = null
    setStalled(false)
    void load(false)
  }, [load])

  useEffect(() => {
    setWhere({ protocol: window.location.protocol, port: window.location.port })
    void load(false)
  }, [load])

  const polling = view.kind === "loaded" && isBeingProvisioned(view.detail.customer) && !stalled
  const checkedAt = view.kind === "loaded" ? view.checkedAt : 0

  useEffect(() => {
    if (!polling) {
      pollingSince.current = null
      return
    }
    pollingSince.current ??= checkedAt
    if (checkedAt - pollingSince.current >= POLL_LIMIT_MS) {
      setStalled(true)
      return
    }
    const timer = setTimeout(() => void load(true), POLL_MS)
    return () => clearTimeout(timer)
  }, [polling, checkedAt, load])

  if (view.kind === "loading") return <p className="text-sm text-muted-foreground">Loading…</p>
  if (view.kind === "refused")
    return (
      <div className="space-y-4">
        <RefusalText code={view.code} />
        <Link href={PORTAL_HOME} className="text-sm underline-offset-4 hover:underline">
          Back to the customers
        </Link>
      </div>
    )
  if (view.kind === "unreachable")
    return (
      <div className="flex items-center gap-4">
        <p className="text-sm">Can&apos;t load this customer right now.</p>
        <Button size="sm" onClick={refresh}>
          Retry
        </Button>
      </div>
    )

  const { customer, checklist, requests, runs } = view.detail
  const open = customer.openRequest
  const failed = failedProvision(view.detail)

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link href={PORTAL_HOME} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Customers
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{customer.name}</h1>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Status</dt>
            <dd data-testid="customer-status">{statusWords(customer.status)}</dd>
            <dt className="text-muted-foreground">Address</dt>
            <dd className="font-mono text-xs">
              {where ? (
                <a href={customerAddressUrl(customer.address, where)} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                  {customer.address}
                </a>
              ) : (
                customer.address
              )}
            </dd>
            <dt className="text-muted-foreground">Schema version</dt>
            <dd className="font-mono text-xs">
              {customer.schemaVersion ?? "—"}
              {customer.appSchemaVersion && customer.appSchemaVersion !== customer.schemaVersion && ` (app: ${customer.appSchemaVersion})`}
            </dd>
          </dl>
        </div>
        <Button variant="outline" onClick={refresh}>
          Refresh
        </Button>
      </div>

      {polling && open && (
        <p role="status" className="rounded-md border bg-background p-3 text-sm">
          Being set up: {open.kind} {open.state}
          {open.stage && ` (${open.stage})`}. This page checks again every {POLL_MS / 1000} seconds.
        </p>
      )}
      {stalled && (
        <p role="status" className="rounded-md border bg-background p-3 text-sm">
          Still provisioning after {POLL_LIMIT_MS / 60_000} minutes, so this page has stopped checking. The provisioning worker may be stopped. Refresh to check again.
        </p>
      )}
      {failed && (
        <p role="alert" className="rounded-md border border-destructive bg-background p-3 text-sm text-destructive">
          Provisioning failed{failed.stage && ` at ${failed.stage}`}: {failed.message ?? "no message"}. Fix the cause, then retry.
        </p>
      )}
      {view.refreshFailed && <p className="text-sm text-muted-foreground">Couldn&apos;t check again just now; showing the last answer.</p>}

      <Card>
        <CardHeader>
          <h2 className={heading}>Onboarding checklist</h2>
          <CardDescription>
            {checklist.done} of {checklist.total} done. Counts can be up to a minute old.
            {!checklist.countsRead && " The counts couldn't be read just now."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">
            {checklist.items.map((item) => (
              <li key={item.key} className="flex items-center gap-2" data-done={item.done}>
                {item.done ? <Check className="h-4 w-4 text-emerald-600" aria-label="Done" /> : <Circle className="h-4 w-4 text-muted-foreground" aria-label="Not done" />}
                <span>{checklistWords(item.key)}</span>
                {item.count !== null && <span className="text-muted-foreground">({item.count})</span>}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className={heading}>Provisioning requests</h2>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">None.</p>
          ) : (
            <Table aria-label="Provisioning requests">
              <TableHeader>
                <TableRow>
                  <TableHead>Request</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Finished</TableHead>
                  <TableHead>Attempts</TableHead>
                  <TableHead>Message</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-mono text-xs">
                      {request.kind} #{request.id}
                    </TableCell>
                    <TableCell>{request.state}</TableCell>
                    <TableCell>{request.stage ?? "—"}</TableCell>
                    <TableCell>{request.requestedBy ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatPortalTime(request.requestedAt)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatPortalTime(request.finishedAt)}</TableCell>
                    <TableCell>{request.attempts}</TableCell>
                    <TableCell className="text-xs">{request.message ?? ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className={heading}>Runs</h2>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">None.</p>
          ) : (
            <Table aria-label="Runs">
              <TableHeader>
                <TableRow>
                  <TableHead>Stage</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Finished</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead>Message</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="font-mono text-xs">{run.action}</TableCell>
                    <TableCell>{run.outcome}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatPortalTime(run.startedAt)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatPortalTime(run.finishedAt)}</TableCell>
                    <TableCell>{run.operator ?? "—"}</TableCell>
                    <TableCell className="text-xs">{run.message ?? ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
