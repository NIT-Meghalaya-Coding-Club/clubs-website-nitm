import { z } from "zod";

const emailSchema = z.email().transform((email) => email.toLowerCase());

export const registerSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  rollNo: z.string().trim().min(1).max(32),
  contactNo: z.string().trim().min(5).max(20).nullable().optional(),
  password: z.string().min(12).max(128),
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
