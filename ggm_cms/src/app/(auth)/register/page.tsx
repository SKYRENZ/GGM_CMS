"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CROSS_ZONES, type CrossZone } from "@/types/people";
import { signupSchema } from "@/lib/validations/auth";
import { signupAction } from "@/app/(auth)/actions";

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [crossZone, setCrossZone] = React.useState<CrossZone>(CROSS_ZONES[0]);
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = signupSchema.safeParse({
      username,
      password,
      confirm_password: confirmPassword,
      assigned_cross_zone: crossZone,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signupAction(parsed.data);
      if (!result.success) {
        setError(result.error ?? "Unable to create account.");
        return;
      }

      toast.success("Account created! Waiting for admin approval.");
      router.replace(result.redirectTo ?? "/pending");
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
          <CardTitle className="text-xl">Create Worker Account</CardTitle>
          <CardDescription>
            Sign up and select your Cross Zone. An admin will review and approve
            your access.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reg-username">Username</Label>
            <Input
              id="reg-username"
              type="text"
              autoComplete="username"
              placeholder="e.g. juan.delacruz"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-zone">Assigned Cross Zone</Label>
            <Select
              value={crossZone}
              onValueChange={(val) => setCrossZone(val as CrossZone)}
            >
              <SelectTrigger id="reg-zone">
                <SelectValue placeholder="Select your Cross Zone" />
              </SelectTrigger>
              <SelectContent>
                {CROSS_ZONES.map((zone) => (
                  <SelectItem key={zone} value={zone}>
                    {zone}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-password">Password</Label>
            <Input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-confirm">Confirm Password</Label>
            <Input
              id="reg-confirm"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Request Access
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
