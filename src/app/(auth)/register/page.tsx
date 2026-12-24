"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import {
  RegisterRequestSchema,
  type AuthUserData,
  type RegisterRequest,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { useCurrentUser } from "@/components/app-shell";
import { AuthFrame } from "@/components/auth-frame";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [duplicateEmail, setDuplicateEmail] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);

  const { data: meData } = useCurrentUser();
  React.useEffect(() => {
    if (meData?.user) {
      router.replace(meData.user.role === "DENTIST" ? "/dentist" : "/book");
    }
  }, [meData, router]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterRequest>({
    resolver: zodResolver(RegisterRequestSchema),
    defaultValues: { name: "", email: "", password: "", phone: "" },
  });

  const currentEmail = watch("email");

  const registerMutation = useMutation({
    mutationFn: (values: RegisterRequest) =>
      apiFetch<AuthUserData>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          ...values,
          phone: values.phone?.trim() ? values.phone.trim() : undefined,
        }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["me"], data);
      toast(`Welcome, ${data.user.name}. Your account is ready.`, "success");
      router.replace("/book");
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === "DUPLICATE_EMAIL") {
          setDuplicateEmail(currentEmail);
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
      title="Create account"
      description="Create a patient account to book and manage visits. Password must be at least 8 characters."
    >
      <div className="space-y-4">
          {formError && <Alert variant="destructive">{formError}</Alert>}

          <form
            noValidate
            aria-busy={registerMutation.isPending}
            onSubmit={handleSubmit((values) => {
              setFormError(null);
              setDuplicateEmail(null);
              registerMutation.mutate(values);
            })}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                autoComplete="name"
                autoFocus
                required
                disabled={registerMutation.isPending}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "register-name-error" : undefined}
                {...register("name")}
              />
              {errors.name && (
                <p id="register-name-error" className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                disabled={registerMutation.isPending}
                aria-invalid={Boolean(errors.email || duplicateEmail)}
                aria-describedby={errors.email || duplicateEmail ? "register-email-error" : undefined}
                {...register("email")}
              />
              {errors.email && (
                <p id="register-email-error" className="text-xs text-destructive">{errors.email.message}</p>
              )}
              {duplicateEmail && (
                <p id="register-email-error" className="text-xs text-destructive">
                  An account with this email already exists.{" "}
                  <Link
                    href={`/login?email=${encodeURIComponent(duplicateEmail)}`}
                    className="font-medium underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                  >
                    Log in instead
                  </Link>
                  .
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  disabled={registerMutation.isPending}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "register-password-error" : "register-password-hint"}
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
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              <p id="register-password-hint" className="text-xs text-muted-foreground">At least 8 characters</p>
              {errors.password && (
                <p id="register-password-error" className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone (optional)</Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                disabled={registerMutation.isPending}
                aria-invalid={Boolean(errors.phone)}
                {...register("phone")}
              />
              <p className="text-xs text-muted-foreground">
                Optional. Used by the clinic to reach you.
              </p>
              {errors.phone && (
                <p className="text-xs text-destructive">{errors.phone.message}</p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={registerMutation.isPending}
            >
              {registerMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating account…
                </>
              ) : (
                "Create account"
              )}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2">
              Log in
            </Link>
          </p>
      </div>
    </AuthFrame>
  );
}
