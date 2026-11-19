"use client";

import { LogOut, Monitor, Moon, ShieldCheck, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/components/providers/providers";
import { initials } from "@/lib/format";
import { useRoleLabels } from "@/lib/hooks";

export function UserMenu() {
  const { me, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const labels = useRoleLabels();
  const router = useRouter();
  if (!me) return null;
  const roles = [...new Set(me.user.roles.map((r) => labels.short(r.role)))].join(", ");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" className="h-10 gap-2 px-1.5" aria-label="Account menu">
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{initials(me.user.fullName)}</AvatarFallback>
            </Avatar>
            <span className="hidden text-left leading-tight md:block">
              <span className="block max-w-40 truncate text-sm font-medium">{me.user.fullName}</span>
              <span className="block max-w-40 truncate text-xs text-muted-foreground">{roles}</span>
            </span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="grid gap-0.5">
            <span className="text-sm font-medium text-foreground">{me.user.fullName}</span>
            <span className="text-xs font-normal">{me.user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/settings")}><UserRound className="size-4" /> My account</DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/settings/security")}><ShieldCheck className="size-4" /> Security</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setTheme("light")} aria-current={theme === "light"}><Sun className="size-4" /> Light</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")} aria-current={theme === "dark"}><Moon className="size-4" /> Dark</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")} aria-current={theme === "system"}><Monitor className="size-4" /> Match device</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}><LogOut className="size-4" /> Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
