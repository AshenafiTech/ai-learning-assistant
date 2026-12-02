import React from "react";
import { cn } from "../../lib/cn";

/** Surface container. `interactive` adds hover affordance for clickable cards. */
export const Card = ({ as: Component = "div", interactive = false, className, children, ...props }) => (
  <Component
    className={cn(
      "rounded-xl border border-border bg-surface shadow-xs",
      interactive && "transition-[border-color,box-shadow] duration-150 hover:border-border-strong hover:shadow-sm",
      className
    )}
    {...props}
  >
    {children}
  </Component>
);

/** Card section heading with optional description and trailing action. */
export const CardHeader = ({ title, description, action, as: Heading = "h2", id, className }) => (
  <div className={cn("flex items-start justify-between gap-4", className)}>
    <div className="min-w-0">
      <Heading id={id} className="text-base font-semibold text-fg">
        {title}
      </Heading>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export default Card;
