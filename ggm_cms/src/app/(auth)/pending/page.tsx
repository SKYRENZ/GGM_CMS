import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, LogOut, RefreshCw, XCircle } from "lucide-react";
import { getCurrentUserProfile } from "@/lib/auth/session";
import { logoutAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

async function PendingContent() {
  await connection();
  const profile = await getCurrentUserProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.approval_status === "approved" && profile.status === "Active") {
    redirect(profile.must_change_password ? "/change-password" : "/cross-zones");
  }

  const isRejected =
    profile.approval_status === "rejected" || profile.status === "Inactive";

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
        <div className="flex items-center gap-2">
          {isRejected ? (
            <XCircle className="h-5 w-5 text-destructive" />
          ) : (
            <Clock className="h-5 w-5 text-amber-500" />
          )}
          <CardTitle className="text-xl">
            {isRejected ? "Access Declined" : "Pending Admin Approval"}
          </CardTitle>
        </div>
        <CardDescription>
          {isRejected
            ? "Your account request was declined. Please contact a church administrator for assistance."
            : "Your account is awaiting review by a church administrator before you can access GGM CMS."}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-muted-foreground">Username</span>
            <span className="font-medium">{profile.username}</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-muted-foreground">Requested Zone</span>
            <span className="font-medium">{profile.assigned_cross_zone}</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-muted-foreground">Status</span>
            <Badge variant={isRejected ? "destructive" : "warning"}>
              {isRejected ? "Declined" : "Pending Review"}
            </Badge>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline" className="flex-1">
            <Link href="/pending">
              <RefreshCw className="h-4 w-4" />
              Check Status
            </Link>
          </Button>
          <form action={logoutAction} className="flex-1">
            <Button type="submit" variant="secondary" className="w-full">
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

export default function PendingApprovalPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <PendingContent />
    </Suspense>
  );
}
