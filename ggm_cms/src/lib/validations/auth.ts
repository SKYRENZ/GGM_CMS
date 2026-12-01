import { z } from "zod";
import { CROSS_ZONES } from "@/types/people";

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(32, "Username must be 32 characters or less")
  .regex(
    /^[a-z0-9._-]+$/,
    "Username may only contain letters, numbers, dots, underscores, and hyphens"
  );

export const loginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const signupSchema = z
  .object({
    username: usernameSchema,
    password: z.string().min(6, "Password must be at least 6 characters"),
    confirm_password: z.string().min(6, "Please confirm your password"),
    assigned_cross_zone: z.enum(CROSS_ZONES, {
      message: "Please select your Cross Zone",
    }),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type SignupValues = z.infer<typeof signupSchema>;
