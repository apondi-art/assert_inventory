"use client";

import * as React from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";

export interface ActionItem {
  /** Unique key for this action */
  key: string;
  /** The icon component to display */
  icon: React.ReactNode;
  /** The label text */
  label: string;
  /** Click handler */
  onClick: () => void;
  /** Visual variant */
  variant?: "default" | "primary" | "success" | "danger" | "warning" | "info";
  /** Whether the action is disabled */
  disabled?: boolean;
}

interface MobileActionMenuProps {
  /** Array of action items to display */
  actions: ActionItem[];
  /** Additional CSS classes */
  className?: string;
}

const variantStyles = {
  default: "text-slate-600",
  primary: "text-blue-600",
  success: "text-green-600",
  danger: "text-red-600",
  warning: "text-amber-600",
  info: "text-indigo-600",
};

const variantBgStyles = {
  default: "hover:bg-slate-50",
  primary: "hover:bg-blue-50",
  success: "hover:bg-green-50",
  danger: "hover:bg-red-50",
  warning: "hover:bg-amber-50",
  info: "hover:bg-indigo-50",
};

/**
 * MobileActionMenu - Responsive action menu for tables
 *
 * Mobile: Shows a "•••" dropdown menu with all actions labeled
 * Desktop: Shows all actions as icon buttons with tooltips
 *
 * @example
 * <MobileActionMenu
 *   actions={[
 *     { key: 'edit', icon: <Pencil className="h-4 w-4" />, label: 'Edit', onClick: handleEdit, variant: 'primary' },
 *     { key: 'delete', icon: <Trash className="h-4 w-4" />, label: 'Delete', onClick: handleDelete, variant: 'danger' },
 *   ]}
 * />
 */
export function MobileActionMenu({ actions, className }: MobileActionMenuProps) {
  // Desktop view: Show all actions as icon buttons
  return (
    <>
      {/* Desktop: Individual icon buttons with tooltips */}
      <div className={cn("hidden md:flex items-center justify-end gap-1", className)}>
        {actions.map((action) => (
          <TooltipProvider key={action.key} delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={action.onClick}
                  disabled={action.disabled}
                  className={cn(
                    "inline-flex items-center justify-center h-8 w-8 rounded-md transition-colors",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 focus-visible:ring-offset-2",
                    "disabled:pointer-events-none disabled:opacity-50",
                    variantBgStyles[action.variant || "default"],
                    variantStyles[action.variant || "default"]
                  )}
                  type="button"
                  title={action.label}
                >
                  <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{action.icon}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p>{action.label}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ))}
      </div>

      {/* Mobile: Dropdown menu with labeled actions */}
      <div className={cn("flex md:hidden items-center justify-end", className)}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "inline-flex items-center justify-center h-9 w-9 rounded-md transition-colors",
                "text-slate-400 hover:bg-slate-100 hover:text-slate-700",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 focus-visible:ring-offset-2"
              )}
              type="button"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {actions.map((action) => (
              <DropdownMenuItem
                key={action.key}
                onClick={action.onClick}
                disabled={action.disabled}
                className={cn(
                  "gap-3 cursor-pointer",
                  variantStyles[action.variant || "default"]
                )}
              >
                <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{action.icon}</span>
                <span className="flex-1">{action.label}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}

export default MobileActionMenu;
