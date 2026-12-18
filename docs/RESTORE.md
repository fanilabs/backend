# Coordinated PostgreSQL and evidence restore

Use this procedure in a disposable environment first. Identify the exact `DATABASE_URL`, `EVIDENCE_STORAGE_DIR`, deployment version, and backup destination before running commands. See [database migrations](DATABASE.md), [deployment and evidence storage](DEPLOYMENT.md), and evidence retention guidance there.

## Capture a matching backup

1. Pause API writes, workers, and indexers, and wait for in-flight uploads and database transactions to finish. Keep traffic paused until both snapshots are complete.
2. Record the application version, migration state (`npx prisma migrate status`), UTC capture time, `DATABASE_URL` database name, and the absolute `EVIDENCE_STORAGE_DIR` path and volume identity. Do not put credentials in the manifest.
3. Set `BACKUP_DIR` to an operator-chosen private directory and `EVIDENCE_STORAGE_DIR` to the configured mounted path. Run `pg_dump --format=custom --file="$BACKUP_DIR/database.dump" "$DATABASE_URL"`. Archive the matching evidence tree with `tar -C "$EVIDENCE_STORAGE_DIR" -czf "$BACKUP_DIR/evidence.tar.gz" .`. Preserve file ownership and permissions. Hash both archives and store them with the manifest.
4. Resume traffic only after both files and their hashes are safely stored together.

Independent live snapshots may not be application-consistent: database rows can refer to files absent from the archive, or files can lack rows. Quiescing writes across both stores is required for a consistent pair. The recovery point is the end of the quiesced capture, and later changes will be lost.

## Restore into an isolated target

1. Provision a fresh, disposable PostgreSQL database and an empty evidence volume. Set `DATABASE_URL` and `EVIDENCE_STORAGE_DIR` explicitly to these targets. Verify their identities before running restore commands. Keep API, workers, indexers, and external traffic stopped.
2. Verify both archive hashes against the manifest. Restore the database with `pg_restore --no-owner --no-acl --dbname="$DATABASE_URL" "$BACKUP_DIR/database.dump"`. Extract evidence with `tar -C "$EVIDENCE_STORAGE_DIR" -xzf "$BACKUP_DIR/evidence.tar.gz"`; preserve the service user's access to the mounted directory.
3. Deploy the recorded application version. Run `npx prisma migrate status`; apply `npx prisma migrate deploy` only if the intended version has expected pending migrations. Do not reset or seed the restored database.
4. Check the migration table and sample `Evidence` metadata rows, including their stored paths. Confirm each sampled path resolves inside `EVIDENCE_STORAGE_DIR`, the files exist and can be read through the evidence download API with authorized synthetic accounts. Check for missing files and unexpected orphan files, then inspect API and worker logs and health checks.
5. Route traffic only after database, evidence, migration, and application checks pass. If checks fail, keep the target isolated and restore the matching pair again after investigating.
