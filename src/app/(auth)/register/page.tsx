"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Stethoscope } from "lucide-react";
import {
  RegisterRequestSchema,
  type AuthUserData,
  type RegisterRequest,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { useCurrentUser } from "@/components/app-shell";
import { CLINIC_NAME } from "@/lib/clinic";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [duplicateEmail, setDuplicateEmail] = React.useState<string | null>(null);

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
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="mb-6 flex items-center gap-2 text-lg font-semibold text-foreground">
        <Stethoscope className="h-6 w-6 text-primary" aria-hidden="true" />
        <span>{CLINIC_NAME}</span>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Create a patient account</CardTitle>
          <p className="text-sm text-muted-foreground">
            Create a patient account to book and manage appointments at {CLINIC_NAME}.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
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
                disabled={registerMutation.isPending}
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                disabled={registerMutation.isPending}
                aria-invalid={Boolean(errors.email || duplicateEmail)}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
              {duplicateEmail && (
                <p className="text-xs text-destructive">
                  An account with this email already exists.{" "}
                  <Link
                    href={`/login?email=${encodeURIComponent(duplicateEmail)}`}
                    className="font-medium underline"
                  >
                    Log in instead
                  </Link>
                  .
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                disabled={registerMutation.isPending}
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
              <p className="text-xs text-muted-foreground">At least 8 characters</p>
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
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
            <Link href="/login" className="font-medium text-primary hover:underline">
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
