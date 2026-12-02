import React from "react";
import { cn } from "../../lib/cn";
import Spinner from "./Spinner";

const VARIANTS = {
  primary: "bg-primary text-primary-fg hover:bg-primary-hover shadow-xs",
  secondary: "bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong shadow-xs",
  soft: "bg-primary-soft text-primary-text hover:brightness-95 dark:hover:brightness-125",
  ghost: "text-muted hover:text-fg hover:bg-surface-2",
  danger: "bg-danger text-white hover:brightness-110 shadow-xs dark:text-bg",
  "danger-soft": "bg-danger-soft text-danger hover:brightness-95 dark:hover:brightness-125",
  link: "text-primary-text underline-offset-4 hover:underline px-0 h-auto",
};

// On touch screens (pointer-coarse) controls grow to comfortable tap targets (40–44px)
const SIZES = {
  sm: "h-8 pointer-coarse:h-10 px-3 text-sm gap-1.5 rounded-lg",
  md: "h-10 pointer-coarse:h-11 px-4 text-sm gap-2 rounded-lg",
  lg: "h-12 px-5 text-base gap-2 rounded-xl",
  "icon-sm": "size-8 pointer-coarse:size-10 rounded-lg",
  icon: "size-10 pointer-coarse:size-11 rounded-lg",
};

/**
 * Button. Use `as={Link}` (with `to`) to render a link that looks like a button.
 * Icon-only buttons must pass `aria-label`.
 */
const Button = ({
  as: Component = "button",
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  fullWidth = false,
  className,
  children,
  disabled,
  type,
  ref,
  ...props
}) => {
  const isButton = Component === "button";
  return (
    <Component
      ref={ref}
      type={isButton ? type || "button" : type}
      disabled={isButton ? disabled || loading : undefined}
      aria-disabled={!isButton && disabled ? true : undefined}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center font-medium whitespace-nowrap select-none transition-[background-color,border-color,color,filter,box-shadow] duration-150",
        "disabled:pointer-events-none aria-disabled:pointer-events-none",
        // While loading, keep full colour so the spinner stays visible
        loading ? "cursor-wait" : "disabled:opacity-50 aria-disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        fullWidth && "w-full",
        className
      )}
      {...props}
    >
      {loading ? (
        <Spinner size="sm" className="text-current" label="" />
      ) : (
        LeftIcon && <LeftIcon className="size-4 shrink-0" aria-hidden="true" />
      )}
      {children}
      {RightIcon && !loading && <RightIcon className="size-4 shrink-0" aria-hidden="true" />}
    </Component>
  );
};

export default Button;
