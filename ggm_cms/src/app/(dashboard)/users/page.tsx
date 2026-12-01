import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/session";
import { UsersManagement } from "@/components/users/users-management";
import { Skeleton } from "@/components/ui/skeleton";

async function UsersPageContent() {
  await connection();
  const adminProfile = await requireAdminProfile();
  return <UsersManagement currentAdminId={adminProfile.id} />;
}

export default function UsersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4">
          <Skeleton className="h-9 w-52" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <UsersPageContent />
    </Suspense>
  );
}
