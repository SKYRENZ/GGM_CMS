"use client";

import * as React from "react";
import {
  Infinity as InfinityIcon,
  ListOrdered,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  useListPreferences,
  type PageSizeOption,
} from "@/hooks/use-list-preferences";

const emptySubscribe = () => () => {};
const PAGE_SIZES: PageSizeOption[] = [10, 25, 50];

export function SettingsWorkspace() {
  const { theme, setTheme } = useTheme();
  const { preferences, updatePreferences } = useListPreferences();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure appearance and list display preferences for GGM CMS.
        </p>
      </div>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Choose between Light Mode, Dark Mode, or follow your system theme.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button
              variant={mounted && theme === "light" ? "default" : "outline"}
              onClick={() => setTheme("light")}
              className="gap-2"
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </Button>
            <Button
              variant={mounted && theme === "dark" ? "default" : "outline"}
              onClick={() => setTheme("dark")}
              className="gap-2"
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </Button>
            <Button
              variant={mounted && theme === "system" ? "default" : "outline"}
              onClick={() => setTheme("system")}
              className="gap-2"
            >
              <Monitor className="h-4 w-4" />
              System
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table & List Display */}
      <Card>
        <CardHeader>
          <CardTitle>List Display &amp; Pagination</CardTitle>
          <CardDescription>
            Choose how tables and mobile lists load records across Cross Zones,
            Ministers, and Users.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-medium">Browsing Mode</p>
            <div className="flex flex-wrap gap-3">
              <Button
                variant={
                  mounted && preferences.mode === "pagination"
                    ? "default"
                    : "outline"
                }
                onClick={() => {
                  updatePreferences({ mode: "pagination" });
                  toast.success("Switched to Pagination mode.");
                }}
                className="gap-2"
              >
                <ListOrdered className="h-4 w-4" />
                Pagination
              </Button>
              <Button
                variant={
                  mounted && preferences.mode === "infinite"
                    ? "default"
                    : "outline"
                }
                onClick={() => {
                  updatePreferences({ mode: "infinite" });
                  toast.success(
                    "Switched to Infinite Scroll (10 items per batch)."
                  );
                }}
                className="gap-2"
              >
                <InfinityIcon className="h-4 w-4" />
                Infinite Scroll (10 at a time)
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Infinite Scroll keeps a fixed-height scrollable list so the rest
              of the screen stays steady while loading 10 more items at a time.
            </p>
          </div>

          {mounted && preferences.mode === "pagination" && (
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-sm font-medium">Default Rows Per Page</p>
              <div className="flex flex-wrap gap-2.5">
                {PAGE_SIZES.map((size) => (
                  <Button
                    key={size}
                    size="sm"
                    variant={
                      preferences.pageSize === size ? "default" : "outline"
                    }
                    onClick={() => {
                      updatePreferences({ pageSize: size });
                      toast.success(`Default page size set to ${size} items.`);
                    }}
                  >
                    {size} per page
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
