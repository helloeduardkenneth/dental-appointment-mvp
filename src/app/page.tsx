"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/components/app-shell";
import { CLINIC_NAME } from "@/lib/clinic";

export default function HomePage() {
  const router = useRouter();
  const { data, isLoading, isError } = useCurrentUser();

  useEffect(() => {
    if (isLoading) return;
    if (isError || !data?.user) {
      router.replace("/login");
      return;
    }
    router.replace(data.user.role === "DENTIST" ? "/dentist" : "/book");
  }, [isLoading, isError, data, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background">
      <p className="text-sm text-muted-foreground">Opening {CLINIC_NAME}…</p>
    </main>
  );
}
