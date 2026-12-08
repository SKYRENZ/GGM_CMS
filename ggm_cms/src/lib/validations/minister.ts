import { z } from "zod";
import { LEVELS } from "@/types/people";
import {
  ACCOUNT_STATUSES,
  ASSIGNED_MINISTRIES,
  USER_ROLES,
} from "@/types/auth";

const baseMinisterSchema = z.object({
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
    .regex(/^\d*$/, "Mobile number must contain only numbers")
    .max(11, "Mobile number must be 11 digits or less")
    .optional()
    .or(z.literal("")),
  social_media: z
    .string()
    .trim()
    .max(150, "Social media handle or link is too long")
    .optional()
    .or(z.literal("")),
  roles: z
    .array(z.enum(USER_ROLES))
    .min(1, "Please select at least one role"),
  assigned_cross_zone: z.string().trim().min(1, "Please select a Cross Zone"),
  personal_level: z.enum(LEVELS).nullable().optional(),
  assigned_ministry: z.enum(ASSIGNED_MINISTRIES).nullable().optional(),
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

function validateRoleAssignment(
  data: {
    roles: (typeof USER_ROLES)[number][];
    assigned_ministry?: (typeof ASSIGNED_MINISTRIES)[number] | null;
    assigned_level?: (typeof LEVELS)[number] | null;
  },
  ctx: z.RefinementCtx
) {
  const needsMinistry = data.roles.some(
    (r) => r === "level_pastor" || r === "level_head"
  );
  if (needsMinistry && !data.assigned_ministry && !data.assigned_level) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["assigned_ministry"],
      message: "Assigned Ministry is required for Level Pastor / Level Head",
    });
  }
}

export const createMinisterAccountSchema = baseMinisterSchema.superRefine(
  validateRoleAssignment
);

export const updateMinisterAccountSchema = baseMinisterSchema
  .omit({ username: true })
  .superRefine(validateRoleAssignment);

export type CreateMinisterAccountValues = z.infer<
  typeof createMinisterAccountSchema
>;
export type UpdateMinisterAccountValues = z.infer<
  typeof updateMinisterAccountSchema
>;
