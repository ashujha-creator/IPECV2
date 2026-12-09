
"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";

import {
  LayoutDashboard,
  Users,
  Settings,
  LogOut,
  ChevronDown,
  FolderKanban,
  FileText,
  Loader2,
  AlertCircle,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

import { signOut } from "@/lib/auth-client";

const navItems = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    items: [
      { title: "Overview", url: "/dashboard/overview" },
      { title: "Analytics", url: "/dashboard/analytics" },
    ],
  },
  {
    title: "Management",
    icon: Users,
    items: [
      { title: "Users", url: "/management/users" },
      { title: "Roles", url: "/management/roles" },
    ],
  },
  {
    title: "Projects",
    icon: FolderKanban,
    url: "/dashboard/projects",
  },
  {
    title: "Documents",
    icon: FileText,
    url: "/dashboard/documents",
  },
];

function isRouteActive(pathname: string, url: string) {
  return pathname === url || pathname.startsWith(`${url}/`);
}

export function AppSidebar({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const router = useRouter();
  const pathname = usePathname();

  const [openMenus, setOpenMenus] = React.useState<Record<string, boolean>>({
    Dashboard: true,
    Management: false,
  });

  const [loading, setLoading] = React.useState(false);
  const [logoutError, setLogoutError] = React.useState("");

  // Automatically expand the section containing the active page.
  React.useEffect(() => {
    setOpenMenus((previous) => {
      const updated = { ...previous };

      for (const item of navItems) {
        if (
          item.items?.some((subItem) =>
            isRouteActive(pathname, subItem.url)
          )
        ) {
          updated[item.title] = true;
        }
      }

      return updated;
    });
  }, [pathname]);

  const toggleMenu = (title: string) => {
    setOpenMenus((previous) => ({
      ...previous,
      [title]: !previous[title],
    }));
  };

  const handleSignOut = async () => {
    if (loading) return;

    setLoading(true);
    setLogoutError("");

    try {
      await signOut({
        fetchOptions: {
          onSuccess: () => {
            router.replace("/sign-in");
            router.refresh();
          },
          onError: () => {
            setLogoutError("Sign out failed. Please try again.");
          },
        },
      });
    } catch {
      setLogoutError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sidebar collapsible="icon" {...props}>
      {/* Brand */}
      <SidebarHeader className="border-b border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="IPEC Workspace"
              className="pointer-events-none"
            >
              <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-primary">
                <Image
                  src="/logo1.png"
                  alt="IPEC Logo"
                  width={100}
                  height={100}
                  className="size-full object-cover"
                  priority
                />
              </div>

              <div className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">
                  IPEC
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  Workspace
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Workspace
          </SidebarGroupLabel>

          <SidebarMenu>
            {navItems.map((item) => {
              const Icon = item.icon;
              const hasSubmenu = Boolean(item.items?.length);
              const isOpen = Boolean(openMenus[item.title]);

              const sectionActive = item.items?.some((subItem) =>
                isRouteActive(pathname, subItem.url)
              );

              const directActive = item.url
                ? isRouteActive(pathname, item.url)
                : false;

              return (
                <SidebarMenuItem key={item.title}>
                  {hasSubmenu ? (
                    <>
                      <SidebarMenuButton
                        onClick={() => toggleMenu(item.title)}
                        tooltip={item.title}
                        isActive={Boolean(sectionActive)}
                        className="cursor-pointer"
                        aria-expanded={isOpen}
                        aria-label={`${item.title} menu`}
                      >
                        <Icon className="size-4 shrink-0" />

                        <span className="flex-1 truncate">
                          {item.title}
                        </span>

                        <ChevronDown
                          className={`ml-auto size-4 shrink-0 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </SidebarMenuButton>

                      <div
                        className={`grid transition-[grid-template-rows] duration-200 ease-in-out ${
                          isOpen
                            ? "grid-rows-[1fr]"
                            : "grid-rows-[0fr]"
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="ml-4 mt-1 flex flex-col gap-1 border-l border-sidebar-border py-1 pl-3">
                            {item.items?.map((subItem) => {
                              const active = isRouteActive(
                                pathname,
                                subItem.url
                              );

                              return (
                                <SidebarMenuButton
                                  key={subItem.url}
                                  render={
                                    <Link href={subItem.url} />
                                  }
                                  size="sm"
                                  isActive={active}
                                  tooltip={subItem.title}
                                  className="text-muted-foreground"
                                >
                                  <span className="truncate">
                                    {subItem.title}
                                  </span>
                                </SidebarMenuButton>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <SidebarMenuButton
                      render={<Link href={item.url!} />}
                      tooltip={item.title}
                      isActive={directActive}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </SidebarMenuButton>
                  )}
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link href="/settings" />}
              tooltip="Settings"
              isActive={isRouteActive(pathname, "/settings")}
            >
              <Settings className="size-4 shrink-0" />
              <span>Settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Sign out"
              disabled={loading}
              onClick={handleSignOut}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              {loading ? (
                <Loader2 className="size-4 shrink-0 animate-spin" />
              ) : (
                <LogOut className="size-4 shrink-0" />
              )}

              <span>{loading ? "Signing out..." : "Sign out"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          {logoutError && (
            <li
              role="alert"
              className="flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>{logoutError}</span>
            </li>
          )}
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
