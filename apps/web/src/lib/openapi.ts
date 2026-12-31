import { PROTOCOL_ID, PROTOCOL_VERSION } from "@fileonchain/protocol";
import { ACTIVE_CHAINS } from "@fileonchain/sdk";
import type {
  ExportJobStatus,
  OrgTier,
  UploadJobStatus,
  UploadPaymentMethod,
  WebhookEventType,
} from "@/lib/db/schema";
import { siteConfig } from "@/lib/site";

/**
 * The OpenAPI description of the FileOnChain Cloud HTTP API (`/api/v1/*`),
 * served at `/openapi.json`. It describes what the route handlers under
 * `app/api/v1/` do today, so write down behaviour, not intent.
 *
 * `test/openapi.test.ts` compares this with the route files: add a route, a
 * method, a query parameter, a header, or a status code and the test fails
 * until it is described here.
 */

export const OPENAPI_PATH = "/openapi.json";

/**
 * Handlers that exist but are deliberately not published, as
 * `"METHOD /path"`. The test reads this, so nothing drops out silently.
 */
export const UNPUBLISHED_OPERATIONS: ReadonlySet<string> = new Set();

type Json = Record<string, unknown>;

/* ------------------------------------------------------------------ */
/* Schema helpers                                                      */
/* ------------------------------------------------------------------ */

const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` });
const string: Json = { type: "string" };
const integer: Json = { type: "integer" };
const boolean: Json = { type: "boolean" };
const dateTime: Json = { type: "string", format: "date-time" };
const sha256: Json = { type: "string", pattern: "^[0-9a-f]{64}$" };
const nullable = (schema: Json): Json => ({ anyOf: [schema, { type: "null" }] });
const array = (items: Json): Json => ({ type: "array", items });
const enumOf = (values: readonly string[]): Json => ({ type: "string", enum: [...values] });

/** An object; every property is required unless `required` says otherwise. */
const object = (properties: Record<string, Json>, required = Object.keys(properties)): Json => ({
  type: "object",
  ...(required.length ? { required } : {}),
  properties,
});

/** Union members, listed once each and checked against the source type. */
const members = <T extends string>(record: Record<T, true>): T[] => Object.keys(record) as T[];

const JOB_STATUSES = members<UploadJobStatus>({ pending: true, anchoring: true, complete: true, failed: true });
const PAYMENT_METHODS = members<UploadPaymentMethod>({ credits: true, byok: true });
const EXPORT_STATUSES = members<ExportJobStatus>({
  pending: true,
  building: true,
  ready: true,
  expired: true,
  failed: true,
});
const ORG_TIERS = members<OrgTier>({ free: true, team: true, enterprise: true });
const WEBHOOK_EVENTS = members<WebhookEventType>({
  "evidence.sealed": true,
  "evidence.verified": true,
  "evidence.expired": true,
  "agent_run.sealed": true,
  "anchor.job.settled": true,
  "signer.rotated": true,
  "signer.revoked": true,
  "compliance_report.generated": true,
});

/* ------------------------------------------------------------------ */
/* Request and response helpers                                        */
/* ------------------------------------------------------------------ */

const json = (description: string, schema: Json): Json => ({
  description,
  content: { "application/json": { schema } },
});

const error = (description: string): Json => json(description, ref("Error"));

const body = (schema: Json): Json => ({ required: true, content: { "application/json": { schema } } });

const pathParam = (name: string, description: string): Json => ({
  name,
  in: "path",
  required: true,
  description,
  schema: string,
});

const queryParam = (name: string, description: string, schema: Json = string, required = false): Json => ({
  name,
  in: "query",
  required,
  description,
  schema,
});

const headerParam = (name: string, description: string): Json => ({
  name,
  in: "header",
  required: false,
  description,
  schema: enumOf(["1", "true"]),
});

const API_KEY = [{ apiKey: [] }];
const SESSION = [{ sessionCookie: [] }];
const API_KEY_OR_SESSION = [{ apiKey: [] }, { sessionCookie: [] }];
const PUBLIC: Json[] = [];

const BAD_KEY = error("Missing, invalid, or revoked API key.");
const ORG_KEY_REQUIRED = error("The key is personal; this endpoint needs an organization or project key (`org_scoped_key_required`).");
const BAD_ORG_KEY = error("Missing, invalid, or revoked API key, or a personal key where an organization or project key is needed.");
const RATE_LIMITED = error("Rate limit exceeded (`rate_limited`).");
const QUOTA_OR_RATE_LIMITED = error(
  "Rate limit exceeded (`rate_limited`), or the project's monthly envelope quota is used up (`project_quota_exceeded`).",
);
/** Org-wide data: a project key stops at its own project. */
const PROJECT_KEY_REFUSED = error("A project key.");
/** Org-wide settings: any member can create a key, so the owner's role is checked too. */
const ADMIN_KEY_REQUIRED = error(
  "A project key, or a key whose owner is not an organization owner or admin.",
);
const ORG_NOT_FOUND = error("Organization not found.");
const INTERNAL = error("Unexpected server error.");

const disabled = (surface: string): Json => error(`${surface} is not enabled on this deployment (\`not_implemented\`).`);
const EVIDENCE_OFF = disabled("The Cloud evidence surface");
const WEBHOOKS_OFF = disabled("Webhooks");
const EXPORTS_OFF = disabled("Bulk export");
const COMPLIANCE_OFF = disabled("Compliance reporting");

interface Operation {
  tags: string[];
  operationId: string;
  summary: string;
  description?: string;
  security: Json[];
  parameters?: Json[];
  requestBody?: Json;
  responses: Record<string, Json>;
}

/**
 * Every handler can fail unexpectedly, and every API key check is rate
 * limited first, so 500 and 429 are added here once.
 */
const op = (operation: Operation): Operation => ({
  ...operation,
  responses: {
    "500": INTERNAL,
    ...(operation.security.some((scheme) => "apiKey" in scheme) && { "429": RATE_LIMITED }),
    ...operation.responses,
  },
});

const SERVER_SIGN_PARAMS: Json[] = [
  queryParam(
    "server_sign",
    "Add an envelope signature with the organization's Cloud service signer before storing.",
    enumOf(["1", "true"]),
  ),
  headerParam("x-fileonchain-server-sign", "Same as `server_sign`."),
];

const ORG_ID_PARAM = queryParam(
  "orgId",
  "Organization to read. Required with a dashboard session, ignored with an organization key.",
);

/* ------------------------------------------------------------------ */
/* Paths                                                               */
/* ------------------------------------------------------------------ */

const paths: Record<string, Record<string, Operation>> = {
  "/api/v1/anchor": {
    post: op({
      tags: ["Anchoring"],
      operationId: "anchorCid",
      summary: "Anchor a CID on one or more chains",
      description:
        "FileOnChain's workers sign and send the transactions, paid with account credits or your own provider key. The work happens inside the request, so a 200 returns a job that is already `complete`. If sending fails, the job is marked failed and any credits are refunded.",
      security: API_KEY,
      requestBody: body(ref("AnchorRequest")),
      responses: {
        "200": json("The finished job.", object({ job: ref("AnchorJob") })),
        "400": error("Invalid body, unknown chain, or a chain that is not open for anchoring."),
        "401": BAD_KEY,
        "402": error("Insufficient credits."),
        "404": error("BYOK key not found."),
        "409": error("The BYOK key failed validation."),
        "502": error("The on-chain send failed."),
        "503": error("The hosted signer is not configured for a requested chain."),
      },
    }),
  },
  "/api/v1/anchor/{id}": {
    get: op({
      tags: ["Anchoring"],
      operationId: "getAnchorJob",
      summary: "Read one anchor job",
      security: API_KEY,
      parameters: [pathParam("id", "Job id.")],
      responses: {
        "200": json("The job.", object({ job: ref("AnchorJob") })),
        "401": BAD_KEY,
        "404": error("No such job on this account."),
      },
    }),
  },
  "/api/v1/credits": {
    get: op({
      tags: ["Credits"],
      operationId: "getCredits",
      summary: "Read the credit balance",
      security: API_KEY,
      responses: {
        "200": json(
          "The balance.",
          object({
            balanceMicroUsdc: { type: "string", description: "Integer amount of micro-USDC." },
            balanceUsdc: { type: "number" },
          }),
        ),
        "401": BAD_KEY,
      },
    }),
  },
  "/api/v1/evidence": {
    post: op({
      tags: ["Evidence"],
      operationId: "submitEvidence",
      summary: "Store a sealed evidence envelope",
      description:
        "The body is the envelope itself, never the artifact bytes. The server recomputes the envelope digest. A project key stores the envelope under its project.",
      security: API_KEY,
      parameters: [
        ...SERVER_SIGN_PARAMS,
        queryParam(
          "server_sign_project",
          "Sign with the project's Cloud service signer instead of the organization's. Needs a project key.",
          enumOf(["1", "true"]),
        ),
        headerParam("x-fileonchain-server-sign-project", "Same as `server_sign_project`."),
      ],
      requestBody: body({
        allOf: [
          ref("EvidenceEnvelope"),
          object(
            { project: { type: "string", description: "Project id; must match the project key." } },
            [],
          ),
        ],
      }),
      responses: {
        "200": json(
          "The stored envelope, including any signature the server added.",
          object({ envelopeId: string, envelope: ref("EvidenceEnvelope"), envelopeDigest: sha256 }),
        ),
        "400": error("Not a valid envelope, or `project` does not match the key."),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "404": error("Project not found."),
        "409": error("Server signing was requested but there is no active Cloud signer."),
        "429": QUOTA_OR_RATE_LIMITED,
        "503": EVIDENCE_OFF,
      },
    }),
    get: op({
      tags: ["Evidence"],
      operationId: "searchEvidence",
      summary: "Search the organization's envelopes",
      description: "Searches claim keys, signer ids, profiles, and subject digests. An empty query lists the most recent envelopes. A project key searches its own project only.",
      security: API_KEY,
      parameters: [
        queryParam("query", "Web-search syntax: quoted phrases, OR, and -negation."),
        queryParam("limit", "Maximum number of hits.", { type: "integer", minimum: 1, maximum: 100, default: 20 }),
      ],
      responses: {
        "200": json("Matching envelopes.", object({ hits: array(ref("EvidenceSearchHit")) })),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "503": EVIDENCE_OFF,
      },
    }),
  },
  "/api/v1/evidence/{id}": {
    get: op({
      tags: ["Evidence"],
      operationId: "getEvidence",
      summary: "Read one stored envelope",
      description: "A project key reads its own project's envelopes only.",
      security: API_KEY,
      parameters: [pathParam("id", "Envelope id returned when it was stored.")],
      responses: {
        "200": json(
          "The envelope and the metadata Cloud keeps beside it.",
          object({
            envelopeId: string,
            envelope: ref("EvidenceEnvelope"),
            envelopeDigest: sha256,
            profile: nullable(string),
            subjectSha256: nullable(sha256),
            createdAt: dateTime,
            expiresAt: nullable(dateTime),
            verificationCount: integer,
          }),
        ),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "404": error("No such envelope in the key's organization or project."),
        "503": EVIDENCE_OFF,
      },
    }),
  },
  "/api/v1/verify": {
    post: op({
      tags: ["Verification"],
      operationId: "verifyEvidence",
      summary: "Run the open verifier on an envelope",
      description:
        "Send a stored envelope's id or a whole envelope. The report is the one `@fileonchain/verify` produces, so you can also run the same checks locally without an account. Looking up an id needs an organization or project key, and a project key reaches its own project's envelopes only.",
      security: API_KEY,
      requestBody: body({
        anyOf: [ref("VerifyByEnvelopeId"), ref("VerifyByEnvelope")],
      }),
      responses: {
        "200": json("The verification report. A failed verification is still a 200.", ref("VerificationReport")),
        "400": error("The body is not JSON, or has neither `envelopeId` nor `envelope`."),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "404": error("No such envelope in the key's organization or project."),
        "503": EVIDENCE_OFF,
      },
    }),
  },
  "/api/v1/agent-runs": {
    post: op({
      tags: ["Agent runs"],
      operationId: "submitAgentRun",
      summary: "Store an Agent Evidence envelope for a run",
      description:
        "The envelope must use the `org.fileonchain.agent/v1` profile and carry `runId` and `agentId` claims.",
      security: API_KEY,
      parameters: SERVER_SIGN_PARAMS,
      requestBody: body(ref("EvidenceEnvelope")),
      responses: {
        "200": json("The recorded run.", object({ runId: string, agentId: string, envelopeId: string })),
        "400": error("Not a valid envelope, wrong profile, or missing `runId` or `agentId`."),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "409": error("Already recorded, or server signing was requested with no active Cloud signer."),
        "429": QUOTA_OR_RATE_LIMITED,
        "503": EVIDENCE_OFF,
      },
    }),
  },
  "/api/v1/agent-runs/{runId}": {
    get: op({
      tags: ["Agent runs"],
      operationId: "getAgentRun",
      summary: "Read a run and its envelopes",
      description: "Envelopes are listed newest first. A project key gets its own project's envelopes only.",
      security: API_KEY,
      parameters: [pathParam("runId", "The `runId` claim of the run.")],
      responses: {
        "200": json(
          "The run.",
          object({
            runId: string,
            agentId: string,
            envelopes: array(
              object({
                envelopeId: string,
                envelopeDigest: sha256,
                profile: nullable(string),
                subjectSha256: nullable(sha256),
                createdAt: dateTime,
              }),
            ),
          }),
        ),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "404": error("No such run in the key's organization or project."),
        "503": EVIDENCE_OFF,
      },
    }),
  },
  "/api/v1/retention": {
    get: op({
      tags: ["Retention"],
      operationId: "getRetention",
      summary: "Read how long envelopes are kept",
      security: API_KEY,
      responses: {
        "200": json("The window in force.", ref("RetentionPolicy")),
        "401": BAD_KEY,
        "403": ORG_KEY_REQUIRED,
        "503": EVIDENCE_OFF,
      },
    }),
    patch: op({
      tags: ["Retention"],
      operationId: "setRetention",
      summary: "Set how long new envelopes are kept",
      description: "The key's owner must be an organization owner or admin. Project keys are refused.",
      security: API_KEY,
      requestBody: body(object({ windowDays: { type: "integer", minimum: 1 } })),
      responses: {
        "200": json("The saved window.", ref("RetentionPolicy")),
        "400": error("`windowDays` is not a positive integer."),
        "401": BAD_KEY,
        "403": error(
          "A personal key (`org_scoped_key_required`), a project key, or a key whose owner is not an organization owner or admin.",
        ),
        "404": ORG_NOT_FOUND,
        "503": EVIDENCE_OFF,
      },
    }),
  },
  "/api/v1/exports": {
    post: op({
      tags: ["Exports"],
      operationId: "createExport",
      summary: "Create a bulk export of envelopes",
      description:
        "The export is ready at once and covers the envelopes that exist at the time of the request: the named project's, or with no project every envelope of the organization, those of its projects included. A project key exports its own project, whether or not the body names it.",
      security: API_KEY,
      requestBody: body(
        object(
          {
            project: { type: "string", description: "Limit the export to one project." },
            projectId: { type: "string", description: "Alias of `project`." },
            filter: ref("ExportFilter"),
            includeAgentRunIndex: boolean,
          },
          [],
        ),
      ),
      responses: {
        "200": json("The job was created.", object({ jobId: string, status: { const: "ready" } })),
        "400": error("The filter is not valid, or a project key named another project."),
        "401": BAD_ORG_KEY,
        "404": error("Project not found."),
        "503": EXPORTS_OFF,
      },
    }),
    get: op({
      tags: ["Exports"],
      operationId: "listExports",
      summary: "List recent export jobs",
      description: "A project key lists its own project's jobs only.",
      security: API_KEY,
      parameters: [queryParam("limit", "Maximum number of jobs.", { type: "integer", minimum: 1, maximum: 100, default: 20 })],
      responses: {
        "200": json("Recent jobs.", object({ jobs: array(ref("ExportJob")) })),
        "401": BAD_ORG_KEY,
        "503": EXPORTS_OFF,
      },
    }),
  },
  "/api/v1/exports/{id}": {
    get: op({
      tags: ["Exports"],
      operationId: "getExport",
      summary: "Read one export job",
      description:
        "While the job is ready and unexpired, `downloadToken` holds the token for the download call. A project key reads its own project's jobs only.",
      security: API_KEY,
      parameters: [pathParam("id", "Export job id.")],
      responses: {
        "200": json(
          "The job.",
          object({
            job: {
              allOf: [ref("ExportJob"), object({ downloadToken: nullable(string) })],
            },
          }),
        ),
        "401": BAD_ORG_KEY,
        "404": error("Export not found."),
        "503": EXPORTS_OFF,
      },
    }),
    delete: op({
      tags: ["Exports"],
      operationId: "deleteExport",
      summary: "Delete an export",
      security: API_KEY,
      parameters: [pathParam("id", "Export job id.")],
      responses: {
        "200": json("Done.", ref("Ok")),
        "401": BAD_ORG_KEY,
        "404": error("Export not found."),
        "503": EXPORTS_OFF,
      },
    }),
  },
  "/api/v1/exports/{id}/download": {
    get: op({
      tags: ["Exports"],
      operationId: "downloadExport",
      summary: "Download a finished export as a TAR archive",
      description:
        "Needs the job's download token as well as the key: read `downloadToken` from `GET /api/v1/exports/{id}`. The archive is built during the download, and leaves out envelopes deleted since the request.",
      security: API_KEY,
      parameters: [
        pathParam("id", "Export job id."),
        queryParam("token", "The job's `downloadToken`.", string, true),
      ],
      responses: {
        "200": {
          description: "One `.evidence.json` file per envelope.",
          content: { "application/x-tar": { schema: { type: "string", format: "binary" } } },
        },
        "400": error("Missing `token`."),
        "401": BAD_ORG_KEY,
        "403": error("Wrong token."),
        "404": error("Export not found."),
        "409": error("The export is not ready."),
        "410": error("The export has expired."),
        "503": EXPORTS_OFF,
      },
    }),
  },
  "/api/v1/webhooks": {
    get: op({
      tags: ["Webhooks"],
      operationId: "listWebhooks",
      summary: "List active webhook endpoints",
      description: "Needs an organization key: project keys are refused.",
      security: API_KEY,
      responses: {
        "200": json(
          "The endpoints.",
          object({ endpoints: array(ref("WebhookEndpoint")) }),
        ),
        "401": BAD_ORG_KEY,
        "403": PROJECT_KEY_REFUSED,
        "503": WEBHOOKS_OFF,
      },
    }),
    post: op({
      tags: ["Webhooks"],
      operationId: "createWebhook",
      summary: "Create a webhook endpoint",
      description:
        "The key's owner must be an organization owner or admin; project keys are refused. Deliveries go to public HTTPS hosts only, and follow 307 and 308 redirects.",
      security: API_KEY,
      requestBody: body(
        object(
          {
            url: { type: "string", format: "uri", description: "An https:// URL on a public host." },
            description: { type: "string", description: "Cut to 200 characters." },
            events: { type: "array", minItems: 1, items: ref("WebhookEventType") },
          },
          ["url", "events"],
        ),
      ),
      responses: {
        "200": json(
          "The endpoint and its signing secret, which is not shown again.",
          object({ endpoint: ref("WebhookEndpoint"), secret: string }),
        ),
        "400": error("Invalid `url` or no known event in `events`."),
        "401": BAD_ORG_KEY,
        "403": ADMIN_KEY_REQUIRED,
        "404": ORG_NOT_FOUND,
        "503": WEBHOOKS_OFF,
      },
    }),
  },
  "/api/v1/webhooks/{id}": {
    get: op({
      tags: ["Webhooks"],
      operationId: "getWebhook",
      summary: "Read a webhook endpoint",
      description: "Needs an organization key: project keys are refused.",
      security: API_KEY,
      parameters: [pathParam("id", "Webhook endpoint id.")],
      responses: {
        "200": json("The endpoint.", object({ endpoint: ref("WebhookEndpoint") })),
        "401": BAD_ORG_KEY,
        "403": PROJECT_KEY_REFUSED,
        "404": error("Webhook not found."),
        "503": WEBHOOKS_OFF,
      },
    }),
    patch: op({
      tags: ["Webhooks"],
      operationId: "updateWebhook",
      summary: "Change a webhook's URL, description, or events",
      description: "Fields you leave out keep their value. `events` replaces the whole subscription list. The key's owner must be an organization owner or admin; project keys are refused.",
      security: API_KEY,
      parameters: [pathParam("id", "Webhook endpoint id.")],
      requestBody: body(
        object(
          {
            url: { type: "string", format: "uri", description: "An https:// URL on a public host." },
            description: string,
            events: array(ref("WebhookEventType")),
          },
          [],
        ),
      ),
      responses: {
        "200": json("The updated endpoint.", object({ endpoint: ref("WebhookEndpoint") })),
        "400": error("Invalid `url`."),
        "401": BAD_ORG_KEY,
        "403": ADMIN_KEY_REQUIRED,
        "404": error("Webhook or organization not found."),
        "503": WEBHOOKS_OFF,
      },
    }),
    delete: op({
      tags: ["Webhooks"],
      operationId: "disableWebhook",
      summary: "Disable a webhook endpoint",
      description: "The key's owner must be an organization owner or admin. Project keys are refused.",
      security: API_KEY,
      parameters: [pathParam("id", "Webhook endpoint id.")],
      responses: {
        "200": json("Done.", ref("Ok")),
        "401": BAD_ORG_KEY,
        "403": ADMIN_KEY_REQUIRED,
        "404": error("Webhook or organization not found."),
        "503": WEBHOOKS_OFF,
      },
    }),
  },
  "/api/v1/webhooks/{id}/rotate_secret": {
    post: op({
      tags: ["Webhooks"],
      operationId: "rotateWebhookSecret",
      summary: "Replace a webhook's signing secret",
      description: "The key's owner must be an organization owner or admin. Project keys are refused.",
      security: API_KEY,
      parameters: [pathParam("id", "Webhook endpoint id.")],
      responses: {
        "200": json("The new secret, which is not shown again.", object({ secret: string, secretPreview: string })),
        "401": BAD_ORG_KEY,
        "403": ADMIN_KEY_REQUIRED,
        "404": error("Webhook or organization not found."),
        "503": WEBHOOKS_OFF,
      },
    }),
  },
  "/api/v1/webhooks/{id}/deliveries": {
    get: op({
      tags: ["Webhooks"],
      operationId: "listWebhookDeliveries",
      summary: "List recent deliveries to an endpoint",
      description: "Needs an organization key: project keys are refused.",
      security: API_KEY,
      parameters: [
        pathParam("id", "Webhook endpoint id."),
        queryParam("limit", "Maximum number of deliveries.", { type: "integer", minimum: 1, maximum: 200, default: 50 }),
      ],
      responses: {
        "200": json("Deliveries, newest first.", object({ deliveries: array(ref("WebhookDelivery")) })),
        "401": BAD_ORG_KEY,
        "403": PROJECT_KEY_REFUSED,
        "404": error("Webhook not found."),
        "503": WEBHOOKS_OFF,
      },
    }),
  },
  "/api/v1/webhooks/deliveries/{id}/redeliver": {
    post: op({
      tags: ["Webhooks"],
      operationId: "redeliverWebhook",
      summary: "Send a delivery again",
      description: "Needs an organization key: project keys are refused.",
      security: API_KEY,
      parameters: [pathParam("id", "Delivery id.")],
      responses: {
        "200": json("The attempt was made; `ok` says whether the receiver accepted it.", object({ ok: boolean, deliveryId: string })),
        "401": BAD_ORG_KEY,
        "403": PROJECT_KEY_REFUSED,
        "404": error("Delivery not found."),
        "409": error("The delivery was not dispatched."),
        "503": WEBHOOKS_OFF,
      },
    }),
  },
  "/api/v1/compliance-reports": {
    get: op({
      tags: ["Compliance"],
      operationId: "listComplianceReports",
      summary: "List recent compliance reports",
      description: "A report covers the whole organization, so project keys are refused.",
      security: API_KEY_OR_SESSION,
      parameters: [ORG_ID_PARAM, queryParam("limit", "Maximum number of reports.", { type: "integer", default: 20 })],
      responses: {
        "200": json("Recent reports.", object({ reports: array(ref("ComplianceReportSummary")) })),
        "400": error("Missing `orgId`."),
        "401": error("No valid API key or session."),
        "403": error("A project key, or your role in the organization does not allow this."),
        "404": error("Organization not found."),
        "503": COMPLIANCE_OFF,
      },
    }),
    post: op({
      tags: ["Compliance"],
      operationId: "generateComplianceReport",
      summary: "Generate a signed compliance report",
      description: "Dashboard sessions only: an API key is not accepted. The caller must be an organization owner or admin.",
      security: SESSION,
      requestBody: body(object({ orgId: string, periodStart: dateTime, periodEnd: dateTime })),
      responses: {
        "200": json("The new report.", object({ report: ref("ComplianceReportSummary") })),
        "400": error("Missing `orgId`, or an invalid period."),
        "401": error("No session."),
        "403": error("Not an owner or admin of the organization."),
        "404": error("Organization not found."),
        "409": error("The organization has no active Cloud signer."),
        "503": COMPLIANCE_OFF,
      },
    }),
  },
  "/api/v1/compliance-reports/{id}": {
    get: op({
      tags: ["Compliance"],
      operationId: "getComplianceReport",
      summary: "Read one report with its signed envelope",
      description: "A report covers the whole organization, so project keys are refused.",
      security: API_KEY_OR_SESSION,
      parameters: [pathParam("id", "Report id."), ORG_ID_PARAM],
      responses: {
        "200": json(
          "The report.",
          object({
            report: {
              allOf: [ref("ComplianceReportSummary"), object({ envelope: ref("EvidenceEnvelope") })],
            },
          }),
        ),
        "400": error("Missing `orgId`."),
        "401": error("No valid API key or session."),
        "403": error("A project key, or your role in the organization does not allow this."),
        "404": error("Report or organization not found."),
        "503": COMPLIANCE_OFF,
      },
    }),
  },
  "/api/v1/sla": {
    get: op({
      tags: ["Compliance"],
      operationId: "getSla",
      summary: "Read the organization's service levels",
      security: API_KEY_OR_SESSION,
      parameters: [ORG_ID_PARAM],
      responses: {
        "200": json("The current terms.", object({ sla: ref("Sla") })),
        "400": error("Missing `orgId`."),
        "401": error("No valid API key or session."),
        "403": error("Your role in the organization does not allow this."),
        "404": error("Organization not found."),
        "503": COMPLIANCE_OFF,
      },
    }),
    patch: op({
      tags: ["Compliance"],
      operationId: "updateSla",
      summary: "Change the organization's service levels",
      description:
        "Organization owners and admins only, by their organization key or a dashboard session. Project keys are refused. Fields you leave out keep their value, and so does an unrecognized `tier`.",
      security: API_KEY_OR_SESSION,
      requestBody: body(
        object(
          {
            orgId: { type: "string", description: "Required with a dashboard session, ignored with an organization key." },
            tier: enumOf(ORG_TIERS),
            monthlyEnvelopesLimit: integer,
            monthlyAnchorsLimit: integer,
            monthlyUptimePct: {
              type: "integer",
              minimum: 0,
              maximum: 10000,
              description: "Hundredths of a percent: 9900 is 99%.",
            },
            settlementLatencyP95Ms: { type: "integer", minimum: 0 },
          },
          [],
        ),
      ),
      responses: {
        "200": json("The saved terms.", object({ sla: ref("Sla") })),
        "400": error("Missing `orgId`, or a value out of range."),
        "401": error("No valid API key or session."),
        "403": error("A project key, or not an owner or admin of the organization."),
        "404": ORG_NOT_FOUND,
        "503": COMPLIANCE_OFF,
      },
    }),
  },
  "/api/v1/explorer/chunk/{cid}": {
    get: op({
      tags: ["Explorer"],
      operationId: "getIndexedChunk",
      summary: "Read an indexed chunk by CID",
      description:
        "No key needed. When the anchor carried the bytes, they are returned in base64 and `verified` says whether they hash back to the CID.",
      security: PUBLIC,
      parameters: [
        pathParam("cid", "Chunk CID."),
        queryParam("file", "Prefer the record belonging to this file CID."),
      ],
      responses: {
        "200": json("The chunk.", ref("IndexedChunk")),
        "400": error("`invalid-cid` or `invalid-file-cid`."),
        "404": error("`chunk-not-found`."),
      },
    }),
  },
  "/api/v1/explorer/tx/{chainId}/{txHash}": {
    get: op({
      tags: ["Explorer"],
      operationId: "decodeAnchorTransaction",
      summary: "Decode the anchor payloads in a transaction",
      description:
        "No key needed. `source` is `receipt` when the answer was read from the chain and `indexer` when it comes from FileOnChain's index because the chain could not be read.",
      security: PUBLIC,
      parameters: [
        pathParam("chainId", "Chain id such as `evm:11155111`."),
        pathParam("txHash", "Transaction hash or signature."),
      ],
      responses: {
        "200": json("The decoded transaction.", ref("DecodedTransaction")),
        "404": error("Unknown chain, malformed hash, or transaction not found."),
        "502": error("The chain could not be read and the transaction is not indexed."),
      },
    }),
  },
};

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */

const envelopeSignature = object(
  {
    signer: object(
      {
        kind: string,
        id: string,
        publicKey: string,
        scheme: enumOf(["eip191", "ed25519"]),
      },
      ["publicKey", "scheme"],
    ),
    payloadDigest: sha256,
    signature: string,
    signedAt: dateTime,
  },
  ["signer", "payloadDigest", "signature"],
);

const receipts = object({
  storage: array(ref("Receipt")),
  settlement: array(ref("Receipt")),
  inclusion: array(ref("Receipt")),
});

const verifyOptions: Record<string, Json> = {
  subjectBytesB64: { type: "string", contentEncoding: "base64", description: "The artifact, to recheck its digest." },
  checkReceiptsOnline: boolean,
};

const schemas: Record<string, Json> = {
  Error: object(
    { error: string, code: { type: "string", description: "Machine-readable reason, when there is one." } },
    ["error"],
  ),
  Ok: object({ ok: { const: true } }),
  AnchorRequest: object(
    {
      cid: { type: "string", description: "CIDv1, base32, of the file or folder root." },
      fileName: { type: "string", minLength: 1 },
      fileSizeBytes: { type: "integer", minimum: 1 },
      chunkCount: { type: "integer", minimum: 1, maximum: 100000 },
      chainIds: { type: "array", minItems: 1, items: enumOf(ACTIVE_CHAINS.map((chain) => chain.id)) },
      paymentMethod: enumOf(PAYMENT_METHODS),
      byokKeyId: { type: "string", description: "Required when `paymentMethod` is `byok`." },
      platformId: { type: "string", pattern: "^[0-9]+$", description: "Attribution id written into the anchor payload." },
    },
    ["cid", "fileName", "fileSizeBytes", "chunkCount", "chainIds", "paymentMethod"],
  ),
  AnchorJob: object({
    id: string,
    cid: string,
    fileName: string,
    fileSizeBytes: integer,
    chunkCount: integer,
    chainIds: array(string),
    paymentMethod: enumOf(PAYMENT_METHODS),
    status: enumOf(JOB_STATUSES),
    costMicroUsdc: { type: "string", description: "Integer amount of micro-USDC." },
    txHashes: array(object({ chainId: string, txHash: string, blockNumber: integer })),
    createdAt: dateTime,
    completedAt: nullable(dateTime),
  }),
  EvidenceEnvelope: {
    description: `An envelope of the FileOnChain Evidence Protocol. Specification: ${siteConfig.repo}/blob/main/docs/protocol/evidence-protocol.md`,
    ...object(
      {
        protocol: { const: PROTOCOL_ID },
        version: { const: PROTOCOL_VERSION },
        id: string,
        profile: string,
        subject: ref("Subject"),
        claims: { type: "object", description: "Claims keyed by reverse-DNS namespace." },
        signatures: { ...array(envelopeSignature), description: "Artifact signatures: who signed the subject." },
        receipts,
        extensions: { type: "object" },
        createdAt: dateTime,
        envelope: {
          ...object({
            digest: object({ sha256 }),
            signatures: { ...array(envelopeSignature), description: "Envelope signatures: who assembled it." },
          }),
        },
      },
      ["protocol", "version", "subject", "signatures", "receipts"],
    ),
  },
  Subject: {
    description: "Needs at least one digest or a `uri`.",
    ...object(
      {
        type: enumOf(["artifact", "manifest", "collection", "event", "resource", "abstract"]),
        digests: object({ sha256 }, []),
        uri: string,
        cid: string,
        mediaType: string,
        size: integer,
        name: string,
      },
      ["type"],
    ),
  },
  Receipt: object(
    {
      type: enumOf(["storage", "settlement", "inclusion"]),
      adapter: { type: "string", description: "Receipt format, as `name/v1`." },
      system: { type: "string", description: "External system; required on settlement receipts." },
      payload: { type: "object" },
    },
    ["type", "adapter", "payload"],
  ),
  EvidenceSearchHit: object({
    envelopeId: string,
    profile: nullable(string),
    subjectSha256: nullable(sha256),
    createdAt: dateTime,
    snippet: string,
    envelopeDigest: sha256,
  }),
  VerifyByEnvelopeId: object({ envelopeId: string, ...verifyOptions }, ["envelopeId"]),
  VerifyByEnvelope: object({ envelope: ref("EvidenceEnvelope"), ...verifyOptions }, ["envelope"]),
  VerificationReport: object(
    {
      status: enumOf(["valid", "valid-with-warnings", "incomplete", "invalid"]),
      ok: { type: "boolean", description: "False only when `status` is `invalid`." },
      attested: { type: "boolean", description: "True when at least one signature verified." },
      checks: array(
        object({
          name: string,
          group: string,
          status: enumOf(["pass", "fail", "warning", "unknown", "skipped"]),
          detail: string,
        }),
      ),
      summary: { type: "object", description: "What was verified, copied from the document." },
    },
    ["status", "ok", "attested", "checks"],
  ),
  RetentionPolicy: object({ windowDays: integer, source: enumOf(["policy", "default"]) }),
  ExportFilter: object(
    {
      from: string,
      to: string,
      profile: string,
      signerIds: { ...array(string), description: "Keep envelopes signed by any of these signer ids. An empty list keeps all." },
    },
    [],
  ),
  ExportJob: object({
    id: string,
    status: enumOf(EXPORT_STATUSES),
    envelopeCount: nullable(integer),
    byteSize: { ...nullable(integer), description: "Size of the archive, null until it was downloaded once." },
    projectId: nullable(string),
    includeAgentRunIndex: boolean,
    filter: ref("ExportFilter"),
    expiresAt: nullable(dateTime),
    completedAt: nullable(dateTime),
    error: nullable(string),
    createdAt: dateTime,
  }),
  WebhookEventType: enumOf(WEBHOOK_EVENTS),
  WebhookEndpoint: object(
    {
      id: string,
      url: string,
      description: string,
      events: { ...array(ref("WebhookEventType")), description: "Not included when listing." },
      secretPreview: string,
      createdAt: dateTime,
      disabledAt: { ...nullable(dateTime), description: "Not included in the create response." },
    },
    ["id", "url", "description", "secretPreview", "createdAt"],
  ),
  WebhookDelivery: object({
    id: string,
    eventId: string,
    eventType: ref("WebhookEventType"),
    attempts: integer,
    deliveredAt: nullable(dateTime),
    lastError: nullable(string),
    nextAttemptAt: dateTime,
    createdAt: dateTime,
  }),
  ComplianceReportSummary: object({
    id: string,
    periodStart: dateTime,
    periodEnd: dateTime,
    generatedAt: dateTime,
    envelopeDigest: sha256,
  }),
  Sla: object({
    orgId: string,
    tier: enumOf(ORG_TIERS),
    monthlyEnvelopesLimit: nullable(integer),
    monthlyAnchorsLimit: nullable(integer),
    monthlyUptimePct: { type: "integer", description: "Hundredths of a percent: 9900 is 99%." },
    settlementLatencyP95Ms: integer,
    updatedAt: dateTime,
  }),
  IndexedChunk: object({
    chunkCid: string,
    fileCid: string,
    index: integer,
    total: integer,
    nextCid: nullable(string),
    chainId: string,
    txHash: string,
    blockNumber: integer,
    timestamp: { type: "integer", description: "Unix seconds." },
    submitter: string,
    dataBase64: nullable(string),
    hasData: boolean,
    sizeBytes: integer,
    verified: boolean,
  }),
  DecodedTransaction: object(
    {
      chainId: string,
      family: string,
      txHash: string,
      status: enumOf(["confirmed", "failed"]),
      blockHash: string,
      blockNumber: integer,
      timestamp: { type: "integer", description: "Unix seconds." },
      submitter: nullable(string),
      anchors: array(ref("AnchorPayload")),
      source: enumOf(["receipt", "indexer"]),
      rpcReason: { type: "string", description: "Why the chain read failed, on `indexer` answers." },
    },
    ["chainId", "txHash", "status", "blockNumber", "timestamp", "submitter", "anchors", "source"],
  ),
  AnchorPayload: object(
    {
      p: { const: "fileonchain" },
      v: { const: 1 },
      op: enumOf(["anchor", "chunk"]),
      cid: string,
      sha256,
      uri: string,
      pid: string,
      fileCid: string,
      idx: integer,
      total: integer,
      next: string,
      d: { type: "string", contentEncoding: "base64" },
    },
    ["p", "v", "op", "cid"],
  ),
};

/* ------------------------------------------------------------------ */
/* Document                                                            */
/* ------------------------------------------------------------------ */

const DESCRIPTION = [
  "The hosted HTTP API of FileOnChain Cloud: anchoring, evidence storage and search, agent runs, hosted verification, and the organization features around them.",
  "You do not need this API to create or verify evidence: the open protocol, SDK, and verifier work without FileOnChain.",
  "",
  `Authenticate with \`Authorization: Bearer fok_…\`; create keys at ${siteConfig.url}/dashboard/keys. Organization and project keys are needed for the evidence surface, and stop working when their owner leaves the organization.`,
  "",
  "Changing what applies to a whole organization (retention, webhooks, service levels) is reserved to its owners and admins, and refused to project keys. Project keys cannot read webhooks or compliance reports either: both cover every project.",
  "",
  "Each Cloud feature can be switched off on a deployment, and then answers 503 with `code: not_implemented`.",
  "",
  "Requests are rate limited per key and per IP address. Limits are counted per minute, and a request over a limit answers 429 with `code: rate_limited`.",
].join("\n");

export const buildOpenApiDocument = () => ({
  openapi: "3.1.0",
  info: {
    title: "FileOnChain Cloud API",
    version: "1.0.0",
    summary: "Anchor CIDs, store evidence envelopes, and verify them over HTTP.",
    description: DESCRIPTION,
    contact: { name: "FileOnChain", url: `${siteConfig.url}/contact` },
  },
  externalDocs: { description: "SDK and API client guide", url: `${siteConfig.url}/docs#api` },
  servers: [{ url: siteConfig.url }],
  tags: [
    { name: "Anchoring" },
    { name: "Credits" },
    { name: "Evidence" },
    { name: "Agent runs" },
    { name: "Verification" },
    { name: "Retention" },
    { name: "Exports" },
    { name: "Webhooks" },
    { name: "Compliance" },
    { name: "Explorer", description: "Public reads of indexed anchors." },
  ],
  paths,
  components: {
    securitySchemes: {
      apiKey: { type: "http", scheme: "bearer", description: "A dashboard API key, `fok_…`." },
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "__Secure-authjs.session-token",
        description: "A signed-in dashboard session.",
      },
    },
    schemas,
  },
});
