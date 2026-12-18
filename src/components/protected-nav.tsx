"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState, useTransition } from "react";
import { Loader2, LogOut, Moon, Sun, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { logoutAction } from "@/actions/auth";

interface ProtectedNavProps {
  username: string;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/supply", label: "Supply" },
  { href: "/delivery", label: "Delivery" },
  { href: "/bl-jet-a1", label: "BL JET A1" },
  { href: "/transporter", label: "Transporter" },
];

export function ProtectedNav({
  username,
  title = "ChargeTrackPro",
  subtitle = "Supply & Delivery",
  icon,
}: ProtectedNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
      toast({
        title: "Déconnecté",
        description: "Vous avez été déconnecté avec succès",
      });
      router.push("/login");
      router.refresh();
    });
  };

  return (
    <>
      {pendingHref && (
        <div className="fixed top-0 left-0 right-0 z-[100] h-1 bg-primary/20 overflow-hidden">
          <div className="h-full w-1/2 bg-primary animate-pulse" />
        </div>
      )}

      <header className="sticky top-0 z-50 border-b bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
                {icon ?? <Truck className="h-5 w-5 text-primary" />}
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-sm text-muted-foreground">{subtitle}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                title={
                  theme === "dark"
                    ? "Passer en mode clair"
                    : "Passer en mode sombre"
                }
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium">{username}</p>
                <p className="text-xs text-muted-foreground">Administrateur</p>
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={handleLogout}
                disabled={isPending}
                data-testid="button-logout"
                title="Déconnexion"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </header>

      <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-6 py-3">
          <div className="flex gap-2 sm:gap-4 flex-wrap">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              const isNavigating = pendingHref === item.href;

              if (active) {
                return (
                  <Button
                    key={item.href}
                    variant="default"
                    size="sm"
                    className="rounded-none border-0 border-b-2 h-10 px-5"
                    disabled
                  >
                    {item.label}
                  </Button>
                );
              }

              return (
                <Button
                  key={item.href}
                  variant="outline"
                  size="sm"
                  asChild
                  className="rounded-none border-0 border-b-2 h-10 px-5"
                >
                  <Link
                    href={item.href}
                    prefetch={true}
                    onClick={() => setPendingHref(item.href)}
                    className="gap-1.5"
                  >
                    {isNavigating && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </div>
        </div>
      </nav>
    </>
  );
}
