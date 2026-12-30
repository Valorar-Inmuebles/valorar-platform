import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Tooltip } from "@repo/ui/tooltip";

type AdminIconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "aria-label" | "title"
> & {
  label: string;
  icon: ReactNode;
  variant?: "outline" | "ghost";
};

export function AdminIconButton({
  label,
  icon,
  variant = "outline",
  className,
  type = "button",
  ...props
}: AdminIconButtonProps) {
  return (
    <Tooltip content={label}><button
      type={type}
      aria-label={label}
      className={cn(
        "admin-ui-icon-button focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        variant === "ghost" && "admin-ui-icon-button--ghost",
        className,
      )}
      {...props}
    >
      {icon}
    </button></Tooltip>
  );
}
