import { z } from "zod";

export const managerConfirmationSchema = z.object({
  login: z.string().max(80).optional(),
  pin: z.string().min(4).max(8),
  card: z.string().min(4).max(256).optional(),
});

export type ManagerConfirmationPayload = z.infer<typeof managerConfirmationSchema>;

export type ManagerConfirmationFields = {
  login?: string;
  pin: string;
  card?: string;
};