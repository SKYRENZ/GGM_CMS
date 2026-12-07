"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { loginAction } from "@/app/(auth)/actions";
import { loginSchema } from "@/lib/validations/auth";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ username, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await loginAction(parsed.data);
      if (!result.success) {
        setError(result.error ?? "Invalid username or password.");
        return;
      }

      toast.success("Signed in successfully.");
      router.replace(result.redirectTo ?? "/");
      router.refresh();
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="border-border shadow-md">
      <CardHeader className="items-center space-y-2 p-4 pb-2 text-center sm:space-y-2.5 sm:p-6 sm:pb-3">
        <div className="overflow-hidden rounded-xl border border-border bg-white p-1.5 shadow-xs sm:rounded-2xl sm:p-2">
          <Image
            src="/images/ggm-logo.jpg"
            alt="Galilean Gospel Mission Inc. 1990"
            width={112}
            height={112}
            className="h-14 w-14 object-contain sm:h-20 sm:w-20"
            priority
          />
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <CardTitle className="text-lg sm:text-xl">GGM CMS Sign In</CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Sign in with your church worker username and password
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="p-4 pt-2 sm:p-6 sm:pt-3">
        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4" noValidate>
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              type="text"
              autoComplete="username"
              placeholder="e.g. pastor.juan"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Sign In
          </Button>
        </form>

        <p className="mt-3.5 text-center text-xs text-muted-foreground sm:mt-4">
          Need an account?{" "}
          <Link
            href="/register"
            className="font-semibold text-primary hover:underline"
          >
            Request access
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
