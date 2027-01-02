/* The defaults are set after the backfill: adding the columns with
 * DEFAULT now() would date every existing account to the day this runs. */
ALTER TABLE "user" ADD COLUMN "created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "last_visit_at" timestamp with time zone;--> statement-breakpoint
/* Existing accounts: a wallet sign-up links its wallet in the same
 * transaction, and every sign-in is logged, so the earliest of those is the
 * sign-up time. Accounts with neither keep NULL rather than a made-up date.
 * Nothing has updated user rows so far, so `updated_at` starts out equal. */
UPDATE "user" u
SET "created_at" = f."first_at", "updated_at" = f."first_at", "last_visit_at" = f."last_sign_in"
FROM (
  SELECT "user_id", min("at") AS "first_at", max("at") FILTER (WHERE "sign_in") AS "last_sign_in"
  FROM (
    SELECT "user_id", "verified_at" AS "at", false AS "sign_in" FROM "wallet"
    UNION ALL
    SELECT "user_id", "created_at", "type" = 'sign_in' FROM "activity_log"
  ) e
  GROUP BY "user_id"
) f
WHERE f."user_id" = u."id";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "updated_at" SET DEFAULT now();
