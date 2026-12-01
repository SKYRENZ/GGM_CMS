import { z } from "zod";
import { CROSS_ZONES, LEVELS } from "@/types/people";
import { ACCOUNT_STATUSES, USER_ROLES } from "@/types/auth";

export const createMinisterAccountSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name must be 120 characters or less"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username must be 32 characters or less")
    .regex(
      /^[a-z0-9._-]+$/,
      "Username may only contain letters, numbers, dots, underscores, and hyphens"
    ),
  mobile_number: z
    .string()
    .trim()
    .min(4, "Mobile number is required")
    .max(30, "Mobile number is too long"),
  social_media: z
    .string()
    .trim()
    .min(2, "Social media handle or link is required")
    .max(150, "Social media handle or link is too long"),
  role: z.enum(USER_ROLES, {
    message: "Please select a role",
  }),
  assigned_cross_zone: z.enum(CROSS_ZONES, {
    message: "Please select a Cross Zone",
  }),
  assigned_level: z.enum(LEVELS).nullable().optional(),
  status: z.enum(ACCOUNT_STATUSES).default("Active"),
  position_title: z
    .string()
    .trim()
    .max(120, "Position title is too long")
    .optional()
    .or(z.literal("")),
  notes: z
    .string()
    .trim()
    .max(1000, "Notes must be 1000 characters or less")
    .optional()
    .or(z.literal("")),
  date_joined_ministry: z
    .string()
    .trim()
    .optional()
    .or(z.literal("")),
});

export const updateMinisterAccountSchema = createMinisterAccountSchema.omit({
  username: true,
});

export type CreateMinisterAccountValues = z.infer<
  typeof createMinisterAccountSchema
>;
export type UpdateMinisterAccountValues = z.infer<
  typeof updateMinisterAccountSchema
>;
