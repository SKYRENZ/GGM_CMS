import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth/session";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Skeleton } from "@/components/ui/skeleton";

async function ChangePasswordContent() {
  await connection();
  const profile = await getCurrentUserProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.approval_status !== "approved" || profile.status === "Inactive") {
    redirect("/pending");
  }

  if (!profile.must_change_password) {
    redirect("/cross-zones");
  }

  return <ChangePasswordForm username={profile.username} />;
}

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ChangePasswordContent />
    </Suspense>
  );
}
