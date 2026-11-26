import { Link, Outlet, useLocation, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  ChartColumn,
  Crosshair,
  Globe,
  Kanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquareText,
  Search,
  Settings,
} from "lucide-react";
import { useEffect } from "react";
import { signOut as firebaseSignOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

const NAV = [
  {
    label: "Prospecção",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/buscar", label: "Buscar empresas", icon: Search },
      { to: "/leads", label: "Leads encontrados", icon: Building2 },
      { to: "/leads/sem-site", label: "Leads sem site", icon: Globe },
    ],
  },
  {
    label: "Comercial",
    items: [
      { to: "/crm", label: "CRM comercial", icon: Kanban },
      { to: "/assistente", label: "Assistente de IA", icon: MessageSquareText },
      { to: "/campanhas", label: "Campanhas", icon: Megaphone },
      { to: "/relatorios", label: "Relatórios", icon: ChartColumn },
    ],
  },
] as const;

function isActive(pathname: string, to: string) {
  if (to === "/leads") return pathname === "/leads" || (/^\/leads\/[^/]+$/.test(pathname) && pathname !== "/leads/sem-site");
  return pathname === to || pathname.startsWith(`${to}/`);
}

function AppSidebar() {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const { user } = useRouteContext({ from: "/_authenticated" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await firebaseSignOut(auth);
    navigate({ to: "/auth", replace: true });
  }

  return (
    <Sidebar>
      <SidebarHeader className="px-4 pt-5 pb-3">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Crosshair className="size-4.5" strokeWidth={2.25} />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">LeadHunter</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={isActive(pathname, item.to)}>
                      <Link to={item.to}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="pb-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={isActive(pathname, "/configuracoes")}>
              <Link to="/configuracoes">
                <Settings />
                <span>Configurações</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut}>
              <LogOut />
              <span>Sair</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <p className="truncate px-2 pt-2 text-xs text-muted-foreground">{user.email}</p>
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:hidden">
          <SidebarTrigger />
          <span className="text-sm font-semibold">LeadHunter</span>
        </header>
        <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
