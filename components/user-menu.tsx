"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Avatar } from "@/components/people";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { useUser } from "@/components/user-context";
import { api } from "@/lib/client/api";

export function UserMenu() {
  const user = useUser();
  const router = useRouter();

  async function signOut() {
    try {
      await api("/api/auth/sign-out", { method: "POST" });
      router.replace("/sign-in");
      router.refresh();
    } catch {
      toast.error("Couldn't sign out. Check your connection and try again.");
    }
  }

  return (
    <Menu>
      <MenuTrigger
        className="inline-flex items-center gap-2 rounded-full p-0.5 pr-0.5 hover:bg-sunk sm:pr-3"
      >
        <Avatar id={user.id} name={user.name} />
        <span className="sr-only">Account menu, </span>
        <span className="sr-only text-sm font-medium sm:not-sr-only">{user.name}</span>
      </MenuTrigger>
      <MenuContent>
        <MenuLabel>
          <span className="block text-sm font-medium text-ink">{user.name}</span>
          <span className="block">{user.email}</span>
        </MenuLabel>
        <MenuSeparator />
        <MenuItem onSelect={() => void signOut()}>
          <LogOut aria-hidden />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
