import { redirect } from "next/navigation";
import { FiBell } from "react-icons/fi";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { CloudShell } from "@/components/cloud/CloudShell";
import { PlannedBadge } from "@/components/cloud/PlannedBadge";
import { OrgSelect } from "@/components/cloud/OrgSelect";
import { auth } from "@/lib/auth";
import { listOrganizations } from "@/lib/server/organizations";
import { isCloudWebhooksEnabled } from "@/lib/server/cloud-feature";
import { getWebhookOverview } from "@/lib/server/webhook-endpoints";
import { WebhookEditor } from "@/components/cloud/WebhookEditor";

/**
 * /cloud/webhooks — endpoint list + delivery audit. Server component
 * reads the endpoints and the org's last 25 deliveries; the editor writes
 * through the session-authed `/api/organizations/[id]/webhooks` routes
 * (owner/admin only).
 */

interface PageProps {
  searchParams: Promise<{ orgId?: string }>;
}

export default async function CloudWebhooksPage({ searchParams }: PageProps) {
  const enabled = isCloudWebhooksEnabled();
  const session = await auth();
  if (!session?.user) redirect("/login?next=/cloud/webhooks");
  const params = await searchParams;
  const orgs = await listOrganizations(session.user.id);
  const effectiveOrgId =
    (typeof params.orgId === "string" &&
    orgs.some((o) => o.id === params.orgId)
      ? params.orgId
      : orgs[0]?.id) ?? null;
  const activeOrg = orgs.find((o) => o.id === effectiveOrgId) ?? null;
  const canManage = activeOrg?.role === "owner" || activeOrg?.role === "admin";

  const { endpoints, deliveries } =
    enabled && effectiveOrgId
      ? await getWebhookOverview(effectiveOrgId)
      : { endpoints: [], deliveries: [] };

  return (
    <CloudShell enabled={enabled} surfaceLabel="Webhooks">
      <PageHeader
        className="mb-8"
        index="03.6"
        kicker="Cloud · Webhooks"
        title="Outbound webhooks"
        lede="Subscribe URLs to envelope and anchor events. Each delivery is signed with HMAC-SHA-256 over `${unix}.${body}` — receivers verify via the X-FileOnChain-Signature header."
        actions={<PlannedBadge />}
      />

      {!enabled ? (
        <EmptyState
          icon={<FiBell size={20} />}
          title="Webhooks are in development"
          description="The backend, routes, and drain ship in this build. Open by setting FILEONCHAIN_CLOUD_WEBHOOKS_ENABLED=1."
        />
      ) : orgs.length === 0 ? (
        <EmptyState
          icon={<FiBell size={20} />}
          title="No organizations yet"
          description="Webhooks are org-scoped. Create or join an organization first."
        />
      ) : (
        <div className="space-y-6">
          {orgs.length > 1 && (
            <Card className="p-5">
              <OrgSelect
                orgs={orgs.map((o) => ({ id: o.id, name: o.name }))}
                selectedOrgId={effectiveOrgId}
              />
            </Card>
          )}
          <Card className="p-5">
            <h3 className="text-sm font-semibold">Endpoints</h3>
            <p className="mt-2 text-sm text-muted">
              Receivers and the events they subscribe to. The signing
              secret is shown once at creation; rotating it creates a
              new one.
            </p>
            {effectiveOrgId ? (
              <WebhookEditor
                key={effectiveOrgId}
                orgId={effectiveOrgId}
                endpoints={endpoints}
                canManage={canManage}
              />
            ) : null}
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-semibold">Recent deliveries</h3>
            {deliveries.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No deliveries yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border rounded-md border border-border">
                {deliveries.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
                    <code className="w-full break-all font-mono text-muted">
                      {d.endpointUrl}
                    </code>
                    <span>
                      <code className="font-mono">{d.eventType}</code>
                      {" · "}
                      <code className="font-mono text-muted">{d.eventId.slice(0, 12)}…</code>
                    </span>
                    <span>
                      attempts {d.attempts}
                      {d.deliveredAt
                        ? ` · delivered ${d.deliveredAt}`
                        : d.lastError
                          ? ` · failed: ${d.lastError.slice(0, 60)}`
                          : " · pending"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </CloudShell>
  );
}
