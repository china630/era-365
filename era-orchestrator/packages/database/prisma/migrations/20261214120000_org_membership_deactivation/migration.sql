-- Soft org-access deactivation source + append-only membership trail.
-- Additive. Does not delete memberships, employments, or audit rows.

CREATE TYPE "OrganizationMembershipEventType" AS ENUM (
    'INVITED',
    'JOINED',
    'ROLE_CHANGED',
    'ROLE_BINDING_GRANTED',
    'ROLE_BINDING_REVOKED',
    'DEACTIVATED',
    'RESTORED',
    'OWNERSHIP_TRANSFERRED'
);

CREATE TYPE "MembershipDeactivationSource" AS ENUM (
    'MANUAL',
    'WORKFORCE_TERMINATION'
);

ALTER TABLE "organization_memberships"
    ADD COLUMN "deactivation_source" "MembershipDeactivationSource";

CREATE TABLE "organization_membership_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID,
    "event_type" "OrganizationMembershipEventType" NOT NULL,
    "actor_user_id" UUID,
    "role" "UserRole",
    "previous_role" "UserRole",
    "organization_role_id" UUID,
    "source" "MembershipDeactivationSource",
    "reason" TEXT,
    "invite_email" TEXT,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_membership_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "organization_membership_events_org_user_created_idx"
    ON "organization_membership_events"("organization_id", "user_id", "created_at");

CREATE INDEX "organization_membership_events_org_created_idx"
    ON "organization_membership_events"("organization_id", "created_at");

CREATE INDEX "organization_membership_events_org_invite_email_idx"
    ON "organization_membership_events"("organization_id", "invite_email");

ALTER TABLE "organization_membership_events"
    ADD CONSTRAINT "organization_membership_events_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "organization_membership_events"
    ADD CONSTRAINT "organization_membership_events_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Current role + joinedAt. Older role changes are not stored anywhere else.
INSERT INTO "organization_membership_events" (
    "organization_id",
    "user_id",
    "event_type",
    "role",
    "organization_role_id",
    "payload",
    "created_at"
)
SELECT
    m."organization_id",
    m."user_id",
    'JOINED'::"OrganizationMembershipEventType",
    m."role",
    m."organization_role_id",
    jsonb_build_object('backfill', true),
    m."joined_at"
FROM "organization_memberships" m;

-- Rows already soft-removed before this column existed. Source is unknown.
INSERT INTO "organization_membership_events" (
    "organization_id",
    "user_id",
    "event_type",
    "actor_user_id",
    "role",
    "reason",
    "payload",
    "created_at"
)
SELECT
    m."organization_id",
    m."user_id",
    'DEACTIVATED'::"OrganizationMembershipEventType",
    m."deleted_by_user_id",
    m."role",
    m."deleted_reason",
    jsonb_build_object('backfill', true),
    m."deleted_at"
FROM "organization_memberships" m
WHERE m."deleted_at" IS NOT NULL;

-- Role bindings. workforce_role_bindings has no revoked_at; REVOKED uses updated_at.
INSERT INTO "organization_membership_events" (
    "organization_id",
    "user_id",
    "event_type",
    "role",
    "payload",
    "created_at"
)
SELECT
    e."organization_id",
    e."platform_user_id",
    'ROLE_BINDING_GRANTED'::"OrganizationMembershipEventType",
    NULL,
    jsonb_build_object(
        'backfill', true,
        'employmentId', b."employment_id",
        'roleBindingId', b."id",
        'satelliteKey', b."satellite_key",
        'satelliteRole', b."satellite_role",
        'source', b."source"::text
    ),
    b."created_at"
FROM "workforce_role_bindings" b
JOIN "workforce_employments" e ON e."id" = b."employment_id";

INSERT INTO "organization_membership_events" (
    "organization_id",
    "user_id",
    "event_type",
    "payload",
    "created_at"
)
SELECT
    e."organization_id",
    e."platform_user_id",
    'ROLE_BINDING_REVOKED'::"OrganizationMembershipEventType",
    jsonb_build_object(
        'backfill', true,
        'employmentId', b."employment_id",
        'roleBindingId', b."id",
        'satelliteKey', b."satellite_key",
        'satelliteRole', b."satellite_role"
    ),
    b."updated_at"
FROM "workforce_role_bindings" b
JOIN "workforce_employments" e ON e."id" = b."employment_id"
WHERE b."status" = 'REVOKED';
