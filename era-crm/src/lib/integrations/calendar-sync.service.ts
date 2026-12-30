/**
 * Push open CRM tasks to Google / M365 calendars (TZ T-I28 lite).
 */
import {
  createHttpClient,
  gcalUpsertEvent,
  ms365UpsertEvent,
} from "@era/integrations-kit";
import { prisma } from "@/lib/prisma";
import { resolveSecrets } from "@/lib/integrations/connections.service";
import { CONNECTION_LAST_ERROR } from "@/lib/integrations/connection-last-error";

export async function syncOpenTasksToCalendars(): Promise<number> {
  const connections = await prisma.integrationConnection.findMany({
    where: {
      enabled: true,
      providerKey: { in: ["gcal", "ms365_calendar"] },
    },
    take: 20,
  });
  if (!connections.length) return 0;
  let synced = 0;
  for (const connection of connections) {
    try {
      const tasks = await prisma.task.findMany({
        where: {
          organizationId: connection.organizationId,
          doneAt: null,
          dueAt: { not: null },
        },
        take: 100,
        orderBy: { dueAt: "asc" },
      });
      let secrets: Record<string, string>;
      try {
        secrets = resolveSecrets(connection);
      } catch {
        await prisma.integrationConnection.update({
          where: { id: connection.id },
          data: {
            lastError: CONNECTION_LAST_ERROR.INVALID_SECRETS,
            status: "ERROR",
          },
        });
        continue;
      }
      let config: Record<string, unknown>;
      try {
        config = JSON.parse(connection.configJson || "{}") as Record<string, unknown>;
      } catch {
        await prisma.integrationConnection.update({
          where: { id: connection.id },
          data: {
            lastError: CONNECTION_LAST_ERROR.INVALID_CONFIG,
            status: "ERROR",
          },
        });
        continue;
      }
      let routing: Record<string, string>;
      try {
        routing = JSON.parse(connection.routingJson || "{}") as Record<string, string>;
      } catch {
        await prisma.integrationConnection.update({
          where: { id: connection.id },
          data: {
            lastError: CONNECTION_LAST_ERROR.INVALID_ROUTING,
            status: "ERROR",
          },
        });
        continue;
      }
      const ctx = {
        connectionId: connection.id,
        organizationId: connection.organizationId,
        config,
        secrets,
        webhookUrl: "",
        webhookSecret: "",
        http: createHttpClient(),
        log: console,
      };
      if (!tasks.length) {
        continue;
      }
      let taskFailed = false;
      for (const task of tasks) {
        if (!task.dueAt) continue;
        const startIso = task.dueAt.toISOString();
        const endIso = new Date(task.dueAt.getTime() + 30 * 60_000).toISOString();
        const externalId = routing[`task:${task.id}`];
        try {
          const result =
            connection.providerKey === "gcal"
              ? await gcalUpsertEvent(ctx, {
                  id: externalId,
                  summary: task.title,
                  description: task.leadId ? `Lead ${task.leadId}` : undefined,
                  startIso,
                  endIso,
                })
              : await ms365UpsertEvent(ctx, {
                  id: externalId,
                  summary: task.title,
                  description: task.leadId ? `Lead ${task.leadId}` : undefined,
                  startIso,
                  endIso,
                });
          if (result.externalId) {
            routing[`task:${task.id}`] = result.externalId;
            synced += 1;
          }
        } catch {
          taskFailed = true;
        }
      }
      await prisma.integrationConnection.update({
        where: { id: connection.id },
        data: {
          routingJson: JSON.stringify(routing),
          lastEventAt: new Date(),
          ...(taskFailed
            ? {
                status: "ERROR",
                lastError: CONNECTION_LAST_ERROR.CALENDAR_SYNC_FAILED,
              }
            : { status: "ACTIVE", lastError: null }),
        },
      });
    } catch {
      await prisma.integrationConnection.update({
        where: { id: connection.id },
        data: {
          lastError: CONNECTION_LAST_ERROR.CALENDAR_SYNC_FAILED,
          status: "ERROR",
        },
      });
    }
  }
  return synced;
}