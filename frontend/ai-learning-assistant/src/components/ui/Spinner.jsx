import React from "react";
import { cn } from "../../lib/cn";

const SIZES = { sm: "size-4 border-2", md: "size-6 border-2", lg: "size-10 border-[3px]" };

/** Loading indicator. Pass `label=""` when the surrounding element already announces loading. */
const Spinner = ({ size = "md", className, label = "Loading" }) => (
  <span role={label ? "status" : undefined} className="inline-flex items-center justify-center">
    <span
      aria-hidden="true"
      className={cn(
        "inline-block rounded-full border-current border-r-transparent animate-spin text-primary",
        SIZES[size],
        className
      )}
    />
    {label && <span className="sr-only">{label}</span>}
  </span>
);

/** Centered spinner for page/section loading. */
export const PageSpinner = ({ label = "Loading" }) => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <Spinner size="lg" label={label} />
  </div>
);

export default Spinner;
