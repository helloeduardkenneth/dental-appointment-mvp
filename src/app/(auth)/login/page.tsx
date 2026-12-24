"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import {
  LoginRequestSchema,
  type AuthUserData,
  type LoginRequest,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { getSafeNextPath } from "@/lib/safe-next";
import { useCurrentUser } from "@/components/app-shell";
import { AuthFrame } from "@/components/auth-frame";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
    <AuthFrame
      title="Welcome back"
      description="Sign in to book or manage visits. All clinic times are Asia/Manila (UTC+8)."
    >
      <div className="space-y-4">
          {sessionExpired && !formError && (
            <Alert variant="warning">
              Your session ended. Please sign in again to continue.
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
                required
                disabled={loginMutation.isPending}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "login-email-error" : undefined}
                {...register("email")}
              />
              {errors.email && (
                <p id="login-email-error" className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={loginMutation.isPending}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "login-password-error" : undefined}
                  className="pr-12"
                  {...register("password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p id="login-password-error" className="text-xs text-destructive">{errors.password.message}</p>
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
                "Sign in"
              )}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            New patient?{" "}
            <Link href="/register" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2">
              Create an account
            </Link>
          </p>
      </div>
    </AuthFrame>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <main id="main" className="flex min-h-screen items-center justify-center bg-[#F3F5F4]">
          <p className="text-sm text-muted-foreground">Loading sign in…</p>
        </main>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
