import { Worker } from 'bullmq';
import { logger } from '../../../shared/logger/index.js';
import { getQueue, getQueueConnection, QueueName } from '../../../shared/queue/index.js';
import type {
  ExpireTemporaryRolesInput,
  ExpireTemporaryRolesResult,
} from '../application/index.js';

const log = logger.child({ module: 'admin-temporary-role-expiry-queue' });

const EXPIRY_JOB_ID = 'temporary-role-expiry';
/** Expiry is minute-granular from the admin's point of view; a one-minute
 * scan keeps the revert close to `expiresAt` without polling hard. */
const EXPIRY_INTERVAL_MS = 60 * 1000;

/**
 * Registers the repeatable expiry job. Safe on every worker-process start —
 * BullMQ upserts repeatable jobs by `(name, repeat options, jobId)`.
 */
export async function scheduleTemporaryRoleExpiry(): Promise<void> {
  const queue = getQueue(QueueName.TemporaryRoleExpiry);
  await queue.add('expire', {}, { jobId: EXPIRY_JOB_ID, repeat: { every: EXPIRY_INTERVAL_MS } });
  log.info('Scheduled temporary role expiry');
}

/**
 * BullMQ Worker that runs the expiry use case in the worker process
 * (src/workers/index.ts). Overdue grants left behind by a worker outage are
 * picked up on the next run, since the scan is by `expiresAt`, not by job
 * timing.
 */
export function createTemporaryRoleExpiryWorker(
  expireTemporaryRoles: (input?: ExpireTemporaryRolesInput) => Promise<ExpireTemporaryRolesResult>,
): Worker {
  return new Worker(
    QueueName.TemporaryRoleExpiry,
    async () => {
      const { expiredCount } = await expireTemporaryRoles();
      if (expiredCount > 0) {
        log.info({ expiredCount }, 'Reverted expired temporary roles');
      }
      return { expiredCount };
    },
    { connection: getQueueConnection() },
  );
}
