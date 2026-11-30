"use client"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { EllipsisVerticalIcon, CircleUserRoundIcon, CreditCardIcon, BellIcon, LogOutIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

export function NavUser({
  user,
}: {
  user: {
    name: string
    email: string
    avatar: string
  }
}) {
  const { isMobile } = useSidebar()
  const router = useRouter()
  async function logout() {
    try {
      const response = await fetch("/api/auth", { method: "DELETE" })
      if (!response.ok) throw new Error("Logout failed")
      sessionStorage.removeItem("authenticated")
      sessionStorage.removeItem("username")
      router.replace("/login")
      router.refresh()
    } catch {
      toast.error("Unable to log out. Please try again.")
    }
  }
  return (
    <SidebarMenu>
      <SidebarMenuItem>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
