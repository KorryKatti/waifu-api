-- Add Fluxer OAuth provider ID to Users.
--
-- This is a deliberate exception to the frozen schema (like Images.PerceptualHashLegacy
-- and InstanceIndex). The column is nullable because not every user logs in with
-- Fluxer, and existing Discord-only users have NULL here.
--
-- DiscordId stays NOT NULL. Fluxer-only users get an empty string '' for DiscordId
-- (there is no UNIQUE constraint on DiscordId, so multiple empty values are fine).
-- A full unique index on FluxerId (not partial) is required for the
-- ON CONFLICT ("FluxerId") upsert in UpsertUserByFluxerID.
ALTER TABLE "Users" ADD COLUMN "FluxerId" text NULL;

CREATE UNIQUE INDEX "IX_Users_FluxerId" ON "Users" ("FluxerId");
