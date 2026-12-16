"use server";

import { canCustomExport } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import type {
  CustomExportConfig,
  CustomExportQueryResponse,
  ExportPreset,
} from "@/lib/export/custom-export-types";
import { executeCustomExportQuery } from "@/lib/supabase/custom-export";
import { createServerSupabaseClient } from "@/lib/supabase/server";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

function getPresetsSettingKey(userId: string): string {
  return `custom_export_presets:${userId}`;
}

export async function previewCustomExportAction(
  config: CustomExportConfig
): Promise<ActionResult<CustomExportQueryResponse>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCustomExport(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to use Custom Export.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await executeCustomExportQuery(supabase, profile, config, {
      previewOnly: true,
    });
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to generate export preview.",
    };
  }
}

export async function generateCustomExportDataAction(
  config: CustomExportConfig
): Promise<ActionResult<CustomExportQueryResponse>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCustomExport(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to use Custom Export.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await executeCustomExportQuery(supabase, profile, config, {
      previewOnly: false,
    });
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to generate export.",
    };
  }
}

export async function fetchExportPresetsAction(): Promise<
  ActionResult<ExportPreset[]>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCustomExport(profile.role)) {
      return { success: false, error: "Access restricted." };
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", getPresetsSettingKey(profile.id))
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message };
    }

    const presets = Array.isArray(data?.value)
      ? (data.value as ExportPreset[])
      : [];
    return { success: true, data: presets };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load export presets.",
    };
  }
}

export async function saveExportPresetAction(
  preset: ExportPreset
): Promise<ActionResult<ExportPreset[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCustomExport(profile.role)) {
      return { success: false, error: "Access restricted." };
    }

    const supabase = await createServerSupabaseClient();
    const key = getPresetsSettingKey(profile.id);
    const { data: existing } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();

    const current = Array.isArray(existing?.value)
      ? (existing.value as ExportPreset[])
      : [];
    const idx = current.findIndex((p) => p.id === preset.id);
    const next =
      idx >= 0
        ? current.map((p) => (p.id === preset.id ? preset : p))
        : [preset, ...current];

    const { error } = await supabase.from("app_settings").upsert(
      {
        key,
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: next };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save preset.",
    };
  }
}

export async function deleteExportPresetAction(
  presetId: string
): Promise<ActionResult<ExportPreset[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCustomExport(profile.role)) {
      return { success: false, error: "Access restricted." };
    }

    const supabase = await createServerSupabaseClient();
    const key = getPresetsSettingKey(profile.id);
    const { data: existing } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();

    const current = Array.isArray(existing?.value)
      ? (existing.value as ExportPreset[])
      : [];
    const next = current.filter((p) => p.id !== presetId);

    const { error } = await supabase.from("app_settings").upsert(
      {
        key,
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: next };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete preset.",
    };
  }
}
