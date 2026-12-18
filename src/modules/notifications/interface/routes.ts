import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authenticate, ok, requireUser } from '../../../shared/http/index.js';
import type { Notification, NotificationPreference } from '../domain/index.js';
import type {
  createGetNotificationUseCase,
  createGetNotificationPreferencesUseCase,
  createListNotificationsUseCase,
  createMarkNotificationsReadUseCase,
  createUpdateNotificationPreferencesUseCase,
} from '../application/index.js';
import {
  getNotificationResponseSchema,
  listNotificationsQuerySchema,
  listNotificationsResponseSchema,
  markNotificationsReadResponseSchema,
  notificationIdParamsSchema,
  notificationPreferencesResponseSchema,
  updateNotificationPreferencesBodySchema,
} from './schemas.js';

export interface NotificationsUseCases {
  listNotifications: ReturnType<typeof createListNotificationsUseCase>;
  getNotification: ReturnType<typeof createGetNotificationUseCase>;
  markNotificationsRead: ReturnType<typeof createMarkNotificationsReadUseCase>;
  getNotificationPreferences: ReturnType<typeof createGetNotificationPreferencesUseCase>;
  updateNotificationPreferences: ReturnType<typeof createUpdateNotificationPreferencesUseCase>;
}

const notificationChannelSchema = z.enum(['EMAIL', 'SMS', 'PUSH']);

const notificationDeliveryLatencyQuerySchema = z.object({
  channel: notificationChannelSchema.optional(),
});

const notificationDeliveryLatencyResponseSchema = z.object({
  channels: z.array(
    z.object({
      channel: notificationChannelSchema,
      sampleSize: z.number().int().nonnegative(),
      averageLatencyMs: z.number().nonnegative(),
      minLatencyMs: z.number().nonnegative(),
      maxLatencyMs: z.number().nonnegative(),
    }),
  ),
});

function serializeNotification(notification: Notification) {
  return {
    id: notification.id,
    // `notification.channel` is the column's real 3-variant Prisma enum
    // value, and the response schema now mirrors it exactly (see
    // `interface/schemas.ts`'s doc comment) — a persisted SMS/PUSH row
    // (seed data, or any other direct write) serializes successfully
    // instead of failing this route's Zod response validation. Whether a
    // channel can actually be *sent* is a separate question this response
    // makes no claim about — see `sendNotification`'s explicit channel
    // check and `NotificationSender`'s doc comment.
    channel: notification.channel,
    type: notification.type,
    payload: notification.payload,
    status: notification.status,
    readAt: notification.readAt?.toISOString() ?? null,
    sentAt: notification.sentAt?.toISOString() ?? null,
    failureReason: notification.failureReason,
    createdAt: notification.createdAt.toISOString(),
  };
}

function serializePreference(pref: NotificationPreference) {
  return { eventType: pref.eventType, disabled: pref.disabled };
}

export function createNotificationsRoutes(useCases: NotificationsUseCases): FastifyPluginAsyncZod {
  return async function notificationsRoutes(app) {
    app.post(
      '/notifications/mark-read',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          response: { 200: markNotificationsReadResponseSchema },
        },
      },
      async (request, reply) => {
        const result = await useCases.markNotificationsRead({
          userId: requireUser(request).id,
        });
        void reply.status(200).send(ok(result));
      },
    );

    app.get(
      '/notifications',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          querystring: listNotificationsQuerySchema,
          response: { 200: listNotificationsResponseSchema },
        },
      },
      async (request, reply) => {
        const { status, unread, channel, limit, before } = request.query;
        const {
          items,
          nextCursor,
          limit: appliedLimit,
        } = await useCases.listNotifications({
          userId: requireUser(request).id,
          ...(status && { status }),
          ...(unread !== undefined && { unread }),
          ...(channel !== undefined && { channel }),
          ...(limit !== undefined && { limit }),
          ...(before !== undefined && { before }),
        });
        void reply
          .status(200)
          .send(ok(items.map(serializeNotification), { limit: appliedLimit, nextCursor }));
      },
    );

    app.get(
      '/notifications/delivery-latency',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          querystring: notificationDeliveryLatencyQuerySchema,
          response: { 200: notificationDeliveryLatencyResponseSchema },
        },
      },
      async (request, reply) => {
        const { channel } = request.query;
        const { items } = await useCases.listNotifications({
          userId: requireUser(request).id,
          status: 'SENT',
          ...(channel !== undefined && { channel }),
          limit: 1000,
        });

        const buckets = new Map<
          Notification['channel'],
          { sampleSize: number; totalMs: number; minMs: number; maxMs: number }
        >();

        for (const notification of items) {
          if (notification.status !== 'SENT' || notification.sentAt === null) continue;
          const latencyMs = notification.sentAt.getTime() - notification.createdAt.getTime();
          if (latencyMs < 0) continue;
          const bucket = buckets.get(notification.channel);
          if (bucket) {
            bucket.sampleSize += 1;
            bucket.totalMs += latencyMs;
            bucket.minMs = Math.min(bucket.minMs, latencyMs);
            bucket.maxMs = Math.max(bucket.maxMs, latencyMs);
          } else {
            buckets.set(notification.channel, {
              sampleSize: 1,
              totalMs: latencyMs,
              minMs: latencyMs,
              maxMs: latencyMs,
            });
          }
        }

        const channels = [...buckets.entries()].map(([bucketChannel, bucket]) => ({
          channel: bucketChannel,
          sampleSize: bucket.sampleSize,
          averageLatencyMs: bucket.totalMs / bucket.sampleSize,
          minLatencyMs: bucket.minMs,
          maxLatencyMs: bucket.maxMs,
        }));

        void reply.status(200).send(ok({ channels }));
      },
    );

    app.get(
      '/notifications/:id',
      {
        preHandler: authenticate,
        schema: {
          security: [{ bearerAuth: [] }],
          params: notificationIdParamsSchema,
          response: { 200: getNotificationResponseSchema },
        },
      },
      async (request, reply) => {
        const notification = await useCases.getNotification({
          userId: requireUser(request).id,
          notificationId: request.params.id,
        });
        void reply.status(200).send(ok(serializeNotification(notification)));
      },
    );

    // #698 — per-event notification preference endpoints

    app.get(
      '/notifications/preferences',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          response: { 200: notificationPreferencesResponseSchema },
        },
      },
      async (request, reply) => {
        const { preferences } = await useCases.getNotificationPreferences({
          userId: requireUser(request).id,
        });
        void reply.status(200).send(ok(preferences.map(serializePreference)));
      },
    );

    app.patch(
      '/notifications/preferences',
      {
        onRequest: [authenticate],
        schema: {
          security: [{ bearerAuth: [] }],
          body: updateNotificationPreferencesBodySchema,
          response: { 200: notificationPreferencesResponseSchema },
        },
      },
      async (request, reply) => {
        const { preferences } = await useCases.updateNotificationPreferences({
          userId: requireUser(request).id,
          updates: request.body.preferences,
        });
        void reply.status(200).send(ok(preferences.map(serializePreference)));
      },
    );
  };
}
