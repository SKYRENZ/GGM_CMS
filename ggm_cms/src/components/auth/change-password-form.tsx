"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { changePasswordAction, logoutAction } from "@/app/(auth)/actions";

export function ChangePasswordForm({ username }: { username: string }) {
  const router = useRouter();
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changePasswordAction({
        new_password: newPassword,
        confirm_password: confirmPassword,
      });

      if (!result.success) {
        setError(result.error ?? "Unable to update password.");
        return;
      }

      toast.success("Password updated! Welcome to GGM CMS.");
      router.push(result.redirectTo ?? "/cross-zones");
      router.refresh();
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="border-border shadow-md">
      <CardHeader className="items-center space-y-3 text-center">
        <div className="overflow-hidden rounded-2xl border border-border bg-white p-2 shadow-xs">
          <Image
            src="/images/ggm-logo.jpg"
            alt="Galilean Gospel Mission Inc. 1990"
            width={96}
            height={96}
            className="h-20 w-20 object-contain"
            priority
          />
        </div>
        <div className="space-y-1">
          <CardTitle className="text-xl">Change Temporary Password</CardTitle>
          <CardDescription>
            Signed in as <span className="font-semibold">{username}</span>. For
            security, please create a new password before continuing.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="new-password">New Password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm New Password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            Update Password &amp; Continue
          </Button>
        </form>

        <form action={logoutAction}>
          <Button type="submit" variant="ghost" className="w-full" size="sm">
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
