import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-lg border p-4 text-sm",
  {
    variants: {
      variant: {
        default: "bg-card text-foreground border-border",
        info: "bg-teal-50 text-teal-900 border-teal-200",
        warning: "bg-amber-50 text-amber-900 border-amber-200",
        destructive: "bg-rose-50 text-rose-900 border-rose-200",
        success: "bg-emerald-50 text-emerald-900 border-emerald-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return (
    <div
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}
