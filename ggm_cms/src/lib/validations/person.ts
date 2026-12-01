import { z } from "zod";
import { CROSS_ZONES, GENDERS, LEVELS, STATUSES } from "@/types/people";

export const personFormSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name must be 120 characters or less"),
  age: z.coerce
    .number({
      message: "Age must be a valid number",
    })
    .int("Age must be a whole number")
    .min(0, "Age cannot be negative")
    .max(150, "Age must be 150 or less"),
  gender: z.enum(GENDERS, {
    message: "Please select a gender",
  }),
  mobile_number: z
    .string()
    .trim()
    .max(30, "Mobile number is too long")
    .optional()
    .or(z.literal("")),
  social_media: z
    .string()
    .trim()
    .max(150, "Social media handle or link is too long")
    .optional()
    .or(z.literal("")),
  cross_zone: z.enum(CROSS_ZONES, {
    message: "Please select a Cross Zone",
  }),
  level: z.enum(LEVELS, {
    message: "Please select a level",
  }),
  status: z.enum(STATUSES, {
    message: "Please select a status",
  }),
});

export type PersonFormValues = z.infer<typeof personFormSchema>;
