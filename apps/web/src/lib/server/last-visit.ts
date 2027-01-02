import "server-only";
import { after } from "next/server";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, users } from "@/lib/db";

/** Visits closer together than this count as one. */
const VISIT_INTERVAL_MS = 60 * 60 * 1000;
const MAX_REMEMBERED_USERS = 10_000;

/**
 * When this server instance last wrote each user's visit. Sessions are read
 * several times per page, so this keeps most reads off the database; the
 * condition in the UPDATE covers the other instances.
 */
const recordedAt = new Map<string, number>();

const writeVisit = async (userId: string, now: number): Promise<void> => {
  try {
    await db
      .update(users)
      // A visit is not a profile change: keep `updatedAt` as it is.
      .set({ lastVisitAt: new Date(now), updatedAt: sql`${users.updatedAt}` })
      .where(
        and(
          eq(users.id, userId),
          or(
            isNull(users.lastVisitAt),
            lt(users.lastVisitAt, new Date(now - VISIT_INTERVAL_MS)),
          ),
        ),
      );
  } catch (error) {
    recordedAt.delete(userId);
    console.error("Failed to record last visit", error);
  }
};

/**
 * Record that a signed-in user is on the site. Runs after the response is
 * sent and never throws, so it cannot slow down or break the session read.
 */
export const recordVisit = (userId: string): void => {
  const now = Date.now();
  const previous = recordedAt.get(userId);
  if (previous !== undefined && now - previous < VISIT_INTERVAL_MS) return;
  if (recordedAt.size >= MAX_REMEMBERED_USERS) recordedAt.clear();
  recordedAt.set(userId, now);
  try {
    after(() => writeVisit(userId, now));
  } catch (error) {
    recordedAt.delete(userId);
    console.error("Failed to schedule the last visit write", error);
  }
};
