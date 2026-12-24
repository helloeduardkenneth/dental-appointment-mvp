import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva("relative w-full rounded-lg border p-4 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-card text-foreground",
      info: "border-[#B4DCD4] bg-[#E6F4F1] text-[#0D4F49]",
      warning: "border-[#EAD09E] bg-brass-soft text-brass-foreground",
      destructive: "border-[#F0BFC8] bg-[#FCECEF] text-[#8C1D30]",
      success: "border-[#B4DCD4] bg-[#E6F4F1] text-[#0D4F49]",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return (
    <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
  );
}
