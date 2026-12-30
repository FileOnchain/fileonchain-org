/* Data only, no schema change. Removing someone from an organization used to
 * leave their project roles behind. Drop those rows, so an old role does not
 * come back when the person is added to the organization again. */
DELETE FROM "project_member" pm
USING "project" p
WHERE p."id" = pm."project_id"
  AND NOT EXISTS (
    SELECT 1 FROM "organization_member" om
    WHERE om."org_id" = p."org_id" AND om."user_id" = pm."user_id"
  );--> statement-breakpoint
/* A project left without a lead goes to the organization's owner, as
 * `removeOrganizationMember` does from now on. */
INSERT INTO "project_member" ("project_id", "user_id", "role")
SELECT p."id", o."owner_id", 'lead'
FROM "project" p
JOIN "organization" o ON o."id" = p."org_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "project_member" pm
  WHERE pm."project_id" = p."id" AND pm."role" = 'lead'
)
ON CONFLICT ("project_id", "user_id") DO UPDATE SET "role" = 'lead';
