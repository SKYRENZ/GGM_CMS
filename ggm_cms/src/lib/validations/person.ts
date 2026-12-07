import { z } from "zod";
import {
  ACTION_STEPS,
  ENGAGEMENT_STAGES,
  GENDERS,
  LEVELS,
  STATUSES,
} from "@/types/people";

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
  cross_zone: z
    .string()
    .trim()
    .nullable()
    .optional()
    .or(z.literal("")),
  engagement_stage: z.enum(ENGAGEMENT_STAGES).optional(),
  level: z.enum(LEVELS, {
    message: "Please select a level",
  }),
  status: z.enum(STATUSES, {
    message: "Please select a status",
  }),
  regular_attendee_date: z.string().trim().optional().or(z.literal("")),
  salvation_shared_date: z.string().trim().optional().or(z.literal("")),
  accepted_christ_date: z.string().trim().optional().or(z.literal("")),
  current_action_step: z.enum(ACTION_STEPS).nullable().optional(),
});

export type PersonFormValues = z.infer<typeof personFormSchema>;

export const actionStepFormSchema = z.object({
  action_step: z.enum(ACTION_STEPS, {
    message: "Please select an Action Step",
  }),
  action_date: z
    .string()
    .trim()
    .min(1, "Action date is required"),
  remarks: z
    .string()
    .trim()
    .max(1000, "Remarks must be 1000 characters or less")
    .optional()
    .or(z.literal("")),
});

export type ActionStepFormValues = z.infer<typeof actionStepFormSchema>;
