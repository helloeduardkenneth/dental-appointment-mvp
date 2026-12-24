"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2, Stethoscope } from "lucide-react";
import {
  LoginRequestSchema,
  type AuthUserData,
  type LoginRequest,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { getSafeNextPath } from "@/lib/safe-next";
import { useCurrentUser } from "@/components/app-shell";
import { CLINIC_NAME } from "@/lib/clinic";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const prefilledEmail = searchParams.get("email") ?? "";
  const sessionExpired = searchParams.get("reason") === "session_expired";
  const nextPath = searchParams.get("next");

  const { data: meData } = useCurrentUser();
  React.useEffect(() => {
    if (meData?.user) {
      router.replace(meData.user.role === "DENTIST" ? "/dentist" : "/book");
    }
  }, [meData, router]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginRequest>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { email: prefilledEmail, password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: (values: LoginRequest) =>
      apiFetch<AuthUserData>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["me"], data);
      const safeNext = getSafeNextPath(nextPath, window.location.origin);
      const defaultHome = data.user.role === "DENTIST" ? "/dentist" : "/book";
      router.replace(safeNext ?? defaultHome);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === "UNAUTHORIZED") {
          setFormError("Email or password is incorrect.");
          return;
        }
        if (err.code === "RATE_LIMITED") {
          setFormError("Too many attempts. Please wait a minute and try again.");
          return;
        }
        setFormError(err.message);
        return;
      }
      setFormError("Something went wrong. Please try again.");
    },
  });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="mb-6 flex items-center gap-2 text-lg font-semibold text-foreground">
        <Stethoscope className="h-6 w-6 text-primary" aria-hidden="true" />
        <span>{CLINIC_NAME}</span>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Log in to your account</CardTitle>
          <p className="text-sm text-muted-foreground">
            Sign in to {CLINIC_NAME}. Patients and dentists use this page. All clinic times are Asia/Manila (UTC+8).
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {sessionExpired && !formError && (
            <Alert variant="info">
              Your session has expired. Please log in again to continue.
            </Alert>
          )}

          {formError && <Alert variant="destructive">{formError}</Alert>}

          <form
            noValidate
            aria-busy={loginMutation.isPending}
            onSubmit={handleSubmit((values) => {
              setFormError(null);
              loginMutation.mutate(values);
            })}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                disabled={loginMutation.isPending}
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  disabled={loginMutation.isPending}
                  aria-invalid={Boolean(errors.password)}
                  className="pr-10"
                  {...register("password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={loginMutation.isPending}
              aria-disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Logging in…
                </>
              ) : (
                "Log in"
              )}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            New patient?{" "}
            <Link href="/register" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Loading…</p>
        </main>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
