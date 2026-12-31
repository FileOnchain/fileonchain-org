import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, lte, sql, type SQL } from "drizzle-orm";
import {
  db,
  evidenceEnvelopes,
  agentRuns,
  exportJobs,
  type ExportJobFilter,
} from "@/lib/db";
import { HttpError } from "@/lib/server/http-error";
import { logActivity } from "@/lib/server/activity";

/**
 * Bulk `.evidence.json` exports. User-facing flow:
 *
 *   POST /api/v1/exports { projectId?, filter?: ExportJobFilter,
 *                          includeAgentRunIndex?: boolean }
 *     returns { jobId, status: 'ready' }
 *
 * No archive is stored. The job row records what to export (scope,
 * filter, and its own `created_at` as the upper bound), and the download
 * route builds the TAR from the database while it streams. Serverless
 * instances share neither a disk nor a life after the response, so a
 * file written by one request may not exist for the next. An envelope
 * deleted between the request and the download is left out.
 *
 * The archive is a cursor-paginated read of `evidence_envelope` rows,
 * one `<envelopeId>.evidence.json` per envelope. The TAR format is
 * chosen over ZIP because it is byte-streamed without needing a
 * compression library; the full archive is never in memory.
 *
 * The row carries an opaque `download_token`, which
 * `GET /api/v1/exports/[id]` returns while the job is downloadable. The
 * download route at `/api/v1/exports/[id]/download?token=<token>`
 * checks it. The `/cloud/exports` page downloads through a session route
 * instead, where the organization role stands in for the token.
 *
 * Expiry: 24 hours after the request. Past expiry the download route
 * returns 410 Gone, and the daily `exports-sweep` cron route
 * (`vercel.json`: 03:37 UTC) deletes the row.
 */

type ExportJobRow = typeof exportJobs.$inferSelect;

const PAGE_SIZE = 200;
const DEFAULT_TTL_HOURS = 24;
const TAR_BLOCK_SIZE = 512;

/** Compute octal-permission-string + modification-time header. */
const buildTarHeader = (
  name: string,
  size: number,
  type: "REGULAR" | "DIRECTORY" = "REGULAR",
): Buffer => {
  const header = Buffer.alloc(TAR_BLOCK_SIZE);
  // POSIX ustar (ustar prefix + magic + version). Each numeric field is
  // padded with NULs to a fixed width and big-endian octal-checksummed.
  const writeAt = (offset: number, value: string | Buffer, length: number) => {
    const str = (typeof value === "string" ? value : value.toString("utf8"));
    const padded = str + "\0".repeat(length);
    header.write(padded.slice(0, length), offset, length, "utf8");
  };
  writeAt(0, name, 100);
  writeAt(100, "0000644\0", 8);
  writeAt(108, "0000000\0", 8);
  writeAt(116, "0000000\0", 8);
  writeAt(124, (size >>> 0).toString(8).padStart(11, "0") + "\0", 12);
  writeAt(136, (Math.floor(Date.now() / 1000) >>> 0).toString(8).padStart(11, "0") + "\0", 12);
  // The checksum is computed with its own field read as eight spaces.
  header.fill(0x20, 148, 156);
  writeAt(156, type === "REGULAR" ? "0" : "5\0", 1);
  writeAt(257, "ustar\0", 6);
  writeAt(263, "00", 2);
  // magic^W ustar signature in the same offsets the spec uses; some
  // readers want it at offset 257.
  writeAt(257, "ustar  \0", 8);

  let sum = 0;
  for (let i = 0; i < TAR_BLOCK_SIZE; i++) {
    sum += header[i];
  }
  header.write(
    sum.toString(8).padStart(6, "0") + "\0 ",
    148,
    8,
    "utf8",
  );
  return header;
};

/** One file of the archive: header, body, and NUL padding to a full block. */
const tarEntry = (name: string, body: Buffer): Buffer =>
  Buffer.concat([
    buildTarHeader(name, body.length),
    body,
    Buffer.alloc((TAR_BLOCK_SIZE - (body.length % TAR_BLOCK_SIZE)) % TAR_BLOCK_SIZE),
  ]);

/** The envelopes a job covers: the job's project, or with none the whole
 *  org, envelopes of every project included. `requestedAt` keeps envelopes submitted
 *  after the request out, so every download covers the same set. */
const exportScope = (
  orgId: string,
  projectId: string | null,
  filter: ExportJobFilter,
  requestedAt: SQL,
): SQL | undefined =>
  and(
    eq(evidenceEnvelopes.orgId, orgId),
    projectId ? eq(evidenceEnvelopes.projectId, projectId) : undefined,
    sql`${evidenceEnvelopes.createdAt} <= ${requestedAt}`,
    filter.from
      ? sql`${evidenceEnvelopes.createdAt} >= ${new Date(filter.from).toISOString()}::timestamptz`
      : undefined,
    filter.to
      ? sql`${evidenceEnvelopes.createdAt} <= ${new Date(filter.to).toISOString()}::timestamptz`
      : undefined,
    filter.profile ? eq(evidenceEnvelopes.profile, filter.profile) : undefined,
    // Signed by any of the listed ids, artifact or envelope signature.
    filter.signerIds?.length
      ? sql`${evidenceEnvelopes.claimSummary} -> 'signers' ?| ${sql.param(filter.signerIds)}::text[]`
      : undefined,
  );

/** Public: create an export request. Returns the new job id; the job can
 *  be downloaded right away. */
export const createExportJob = async (
  orgId: string,
  userId: string,
  options: {
    projectId?: string | null;
    filter?: ExportJobFilter;
    includeAgentRunIndex?: boolean;
  },
): Promise<string> => {
  const id = crypto.randomUUID();
  const projectId = options.projectId ?? null;
  const filter = options.filter ?? {};
  // `now()` is also the row's `created_at` default, so the count and the
  // later downloads use the same upper bound.
  const covered = db
    .select({ count: sql`count(*)::int` })
    .from(evidenceEnvelopes)
    .where(exportScope(orgId, projectId, filter, sql`now()`));
  await db.insert(exportJobs).values({
    id,
    orgId,
    projectId,
    requestedByUserId: userId,
    filter,
    includeAgentRunIndex: options.includeAgentRunIndex ?? false,
    status: "ready",
    downloadToken: randomBytes(24).toString("base64url"),
    envelopeCount: sql`${covered}`,
    completedAt: new Date(),
    expiresAt: new Date(Date.now() + DEFAULT_TTL_HOURS * 3600 * 1000),
  });
  await logActivity(userId, "export_requested", { exportId: id, projectId });
  return id;
};

/** The job's TAR archive, read from the database as it is consumed. The
 *  archive's size is only known at the end, and is saved on the row then. */
async function* streamExportArchive(
  job: ExportJobRow,
): AsyncGenerator<Buffer, void, undefined> {
  // Read from the row, not `job.createdAt`: a Date drops the microseconds.
  const requestedAt = sql`(select ${exportJobs.createdAt} from ${exportJobs} where ${exportJobs.id} = ${job.id})`;
  const scope = exportScope(job.orgId, job.projectId, job.filter, requestedAt);
  let byteSize = 0;
  const emit = (chunk: Buffer): Buffer => {
    byteSize += chunk.length;
    return chunk;
  };

  // `at` is the timestamp as text, again for the microseconds: a truncated
  // cursor sorts before its own row and would return that row forever.
  let cursor: { at: string; id: string } | null = null;
  for (;;) {
    const page: Array<{ id: string; envelope: unknown; at: string }> = await db
      .select({
        id: evidenceEnvelopes.id,
        envelope: evidenceEnvelopes.envelope,
        at: sql<string>`${evidenceEnvelopes.createdAt}::text`,
      })
      .from(evidenceEnvelopes)
      .where(
        and(
          scope,
          cursor
            ? sql`(${evidenceEnvelopes.createdAt}, ${evidenceEnvelopes.id}) > (${cursor.at}::timestamptz, ${cursor.id})`
            : undefined,
        ),
      )
      .orderBy(evidenceEnvelopes.createdAt, evidenceEnvelopes.id)
      .limit(PAGE_SIZE);
    for (const row of page) {
      yield emit(
        tarEntry(
          `${row.id}.evidence.json`,
          Buffer.from(JSON.stringify(row.envelope, null, 2), "utf8"),
        ),
      );
    }
    const last = page.at(-1);
    if (!last || page.length < PAGE_SIZE) break;
    cursor = { at: last.at, id: last.id };
  }

  if (job.includeAgentRunIndex) {
    const runs = await db
      .select({
        runId: agentRuns.runId,
        agentId: agentRuns.agentId,
        envelopeId: agentRuns.envelopeId,
        createdAt: agentRuns.createdAt,
      })
      .from(agentRuns)
      .innerJoin(
        evidenceEnvelopes,
        eq(agentRuns.envelopeId, evidenceEnvelopes.id),
      )
      .where(
        and(
          eq(agentRuns.orgId, job.orgId),
          // A project's export must not list other projects' runs.
          job.projectId
            ? eq(evidenceEnvelopes.projectId, job.projectId)
            : undefined,
        ),
      )
      .orderBy(agentRuns.createdAt);
    yield emit(
      tarEntry("agent-runs.json", Buffer.from(JSON.stringify(runs, null, 2), "utf8")),
    );
  }

  // Two zero blocks terminate a tar archive.
  yield emit(Buffer.alloc(TAR_BLOCK_SIZE * 2));

  await db
    .update(exportJobs)
    .set({ byteSize })
    .where(eq(exportJobs.id, job.id));
}

/** Verify a download token + ownership; return the row. 404 on miss. */
export const authorizeDownload = async (
  jobId: string,
  token: string,
  orgId: string,
  keyProjectId: string | null,
): Promise<ExportJobRow> => {
  const row = await getExportJob(orgId, jobId, keyProjectId);
  if (row.downloadToken !== token) {
    throw new HttpError(403, "Invalid download token", "forbidden");
  }
  await requireDownloadable(row);
  return row;
};

/** Refuse a job that cannot be downloaded (any more). */
const requireDownloadable = async (row: ExportJobRow): Promise<void> => {
  if (row.status === "expired") {
    throw new HttpError(410, "Export expired", "not_found");
  }
  if (row.status !== "ready") {
    throw new HttpError(409, "Export not ready", "conflict");
  }
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
    // Lazy expire on read — also swept by the cron.
    await db
      .update(exportJobs)
      .set({ status: "expired" })
      .where(eq(exportJobs.id, row.id));
    throw new HttpError(410, "Export expired", "not_found");
  }
};

/** The job for a signed-in download from the dashboard. The caller checks
 *  the organization role, which stands in for the download token. */
export const getDownloadableExport = async (
  orgId: string,
  jobId: string,
): Promise<ExportJobRow> => {
  const row = await getExportJob(orgId, jobId, null);
  await requireDownloadable(row);
  return row;
};

/** Response headers for a job's archive. There is no `content-length`: the
 *  size is only known once the archive has been built. */
export const archiveHeaders = (row: ExportJobRow): Record<string, string> => ({
  "content-type": "application/x-tar",
  "content-disposition": `attachment; filename="evidence-export-${row.id}.tar"`,
});

/** Record the download and answer with the job's archive, built as the
 *  client reads it: `pull` asks for the next envelope only when there is
 *  room. If the build fails midway the connection breaks, so a cut archive
 *  is not a finished one. */
export const streamArchive = async (
  row: ExportJobRow,
  userId: string,
): Promise<Response> => {
  await logActivity(userId, "export_downloaded", { exportId: row.id });
  const archive = streamExportArchive(row);
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await archive.next();
      if (done) controller.close();
      else controller.enqueue(new Uint8Array(value));
    },
    async cancel() {
      await archive.return();
    },
  });
  return new Response(body, { headers: archiveHeaders(row) });
};

/** Delete a job, in any status. Its download token stops working with it. */
export const deleteExportJob = async (
  orgId: string,
  jobId: string,
  keyProjectId: string | null,
): Promise<void> => {
  const job = await getExportJob(orgId, jobId, keyProjectId);
  await db.delete(exportJobs).where(eq(exportJobs.id, job.id));
};

/** Daily sweep. Deletes expired rows in batches, the same way
 *  `sweepExpiredEnvelopes` does. */
export const sweepExpiredExportJobs = async (
  { batchSize = 200 }: { batchSize?: number } = {},
): Promise<{ deleted: number }> => {
  let total = 0;
  for (;;) {
    const due = await db
      .select({ id: exportJobs.id })
      .from(exportJobs)
      .where(
        and(
          isNotNull(exportJobs.expiresAt),
          lte(exportJobs.expiresAt, sql`now()`),
        ),
      )
      .limit(batchSize);
    if (due.length === 0) break;
    const ids = due.map((r) => r.id);
    await db.delete(exportJobs).where(inArray(exportJobs.id, ids));
    total += ids.length;
    if (due.length < batchSize) break;
  }
  return { deleted: total };
};

/** The token to hand to a caller who may read the job: only while the
 *  archive can actually be downloaded with it. */
export const downloadTokenFor = (
  row: ExportJobRow,
): string | null =>
  row.status === "ready" &&
  (!row.expiresAt || row.expiresAt.getTime() > Date.now())
    ? row.downloadToken
    : null;

/** List recent exports for an org. The dashboard surfaces the most
 *  recent 20 by default; the API caps the limit at 100. A project key
 *  passes its project and sees only that project's jobs. */
export const listExportJobs = async (
  orgId: string,
  { limit = 20, projectId }: { limit?: number; projectId?: string | null } = {},
) => {
  const capped = Math.min(Math.max(limit, 1), 100);
  return db
    .select()
    .from(exportJobs)
    .where(
      and(
        eq(exportJobs.orgId, orgId),
        projectId ? eq(exportJobs.projectId, projectId) : undefined,
      ),
    )
    .orderBy(desc(exportJobs.createdAt))
    .limit(capped);
};

/** Resolve a single export job, scoped to org and, for a project key,
 *  to its project. */
export const getExportJob = async (
  orgId: string,
  jobId: string,
  keyProjectId: string | null,
) => {
  const [row] = await db
    .select()
    .from(exportJobs)
    .where(
      and(eq(exportJobs.id, jobId), eq(exportJobs.orgId, orgId)),
    )
    .limit(1);
  // A job outside a project key's project answers like a missing one.
  if (!row || (keyProjectId && row.projectId !== keyProjectId)) {
    throw new HttpError(404, "Export not found", "not_found");
  }
  return row;
};
