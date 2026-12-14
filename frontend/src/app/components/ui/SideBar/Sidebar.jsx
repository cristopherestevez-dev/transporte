"use client";
import Button from "@/app/components/ui/Button/button";
import { FileText, House, LogOut, Moon, PanelLeft, SlidersHorizontal, Sun, Scale } from "lucide-react";


import { useState } from "react";
import { motion } from "framer-motion";

import { usePathname } from "next/navigation";
import {
  IconBuilding,
  IconUsers,
  IconTruck,
  IconFleet,
  IconTrailer,
  IconRoutes,
  IconDriver,
  IconWeather,
  IconCalculator,
} from "../Icons/Icons";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect } from "react";
import { useAuth } from "@/app/contexts/AuthContext";

export default function Sidebar({ driverPage }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(true);
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const { permisos, logout, user, authenticated } = useAuth();

  useEffect(() => {
    setMounted(true);
  }, []);

  const toggleSidebar = () => setCollapsed(!collapsed);

  const allMenuItems = [
    {
      name: "Dashboard",
      icon: <House />,
      href: "/dashboard",
      permiso: "dashboard",
    },
    { name: "Mis viajes", icon: <IconRoutes />, href: "/mis-viajes", permiso: "mis-viajes" },
    { name: "Mi camión", icon: <IconTruck />, href: "/mi-camion", permiso: "mi-camion" },
    { name: "Mi perfil", icon: <IconDriver />, href: "/mi-perfil", permiso: "mi-perfil" },
    {
      name: "Empresas",
      icon: <IconBuilding />,
      href: "/empresas",
      permiso: "empresas",
    },
    {
      name: "Flota",
      icon: <IconFleet />,
      href: "/camiones",
      permiso: "camiones",
    },
    {
      name: "Viajes",
      icon: <IconRoutes />,
      href: "/viajes",
      permiso: "viajes",
    },
    {
      name: "Choferes",
      icon: <IconDriver />,
      href: "/choferes",
      permiso: "choferes",
    },
    // {
    //   name: "Cotizador",
    //   icon: <IconCalculator />,
    //   href: "/cotizador",
    //   permiso: "cotizador",
    // },
    {
      name: "Facturación y balance",
      icon: <FileText />,
      href: "/facturacion",
      permiso: "facturacion",
    },
    {
      name: "Configuración",
      icon: <SlidersHorizontal />,
      href: "/configuracion",
      permiso: "configuracion",
    },
  ];

  // Filtrar menú según permisos del usuario
  const menuItems =
    allMenuItems.filter((item) => permisos.includes(item.permiso));

  return (
    <>
    {driverPage && (
      <nav aria-label="Navegación del chofer" className="driver-bottom-nav fixed inset-x-0 bottom-0 z-40 flex items-center gap-1 overflow-x-auto border-t border-divider bg-content1 px-2 pt-2 shadow-lg md:hidden">
        {menuItems.map(({ name, icon, href }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
            className={`flex min-h-14 min-w-20 flex-1 shrink-0 flex-col justify-center items-center gap-1 rounded-xl px-2 text-xs font-semibold ${pathname === href ? "bg-primary/10 text-primary" : "text-default-500"}`}>
            <span aria-hidden="true">{icon}</span>{name}
          </Link>
        ))}
        {mounted && <Button native type="button" aria-label="Cambiar tema" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="grid size-12 shrink-0 place-items-center text-foreground">
          {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
        </Button>}
      </nav>
    )}
    <div
      className={`bg-content1 border-r border-divider h-screen sticky top-0 left-0 z-40 flex flex-col transition-all duration-300 ${
        collapsed ? "w-16" : "w-64"
      } ${driverPage ? "max-md:hidden" : ""}`}
    >
      {/* Toggle button */}
      <div className="flex justify-end p-3 border-b border-divider">
        <Button
          variant="ghost"
          onPress={toggleSidebar}
          aria-label="Toggle sidebar"
          className="text-foreground min-w-10 h-10 px-0"
        >
          <PanelLeft size={collapsed ? 26 : 32} />
        </Button>
      </div>

      {/* Menu items */}
      <nav className="flex flex-col mt-4 space-y-2 px-2">
        {menuItems.map(({ name, icon, href }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={name}
              href={href}
              aria-label={collapsed ? name : undefined}
              className={`group relative flex items-center gap-3 p-2 rounded-xl transition-colors ${
                collapsed ? "justify-center" : ""
              } ${
                !isActive &&
                "hover:bg-content2 text-default-500 hover:text-foreground"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="active-sidebar-item"
                  className="absolute inset-0 bg-primary/10 rounded-xl"
                  initial={false}
                  transition={{
                    type: "spring",
                    stiffness: 500,
                    damping: 30,
                  }}
                />
              )}
              <div
                className={`relative z-10 text-xl ${
                  isActive
                    ? "text-primary"
                    : "text-default-500 group-hover:text-foreground"
                }`}
              >
                {icon}
              </div>
              {collapsed && (
                <span role="tooltip" aria-hidden="true"
                  className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-brand-navy px-3 py-2 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100">
                  <span className="absolute -left-1 top-1/2 size-2 -translate-y-1/2 rotate-45 border-b border-l border-white/10 bg-brand-navy" />
                  {name}
                </span>
              )}
              {!collapsed && (
                <span
                  className={`relative z-10 font-medium ${
                    isActive ? "text-primary" : "text-foreground"
                  }`}
                >
                  {name}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Theme Switch & Logout */}
      <div className="mt-auto p-4 border-t border-divider space-y-4">
        {mounted && (
          <div
            className={`flex items-center ${
              collapsed ? "justify-center" : "justify-between px-2"
            }`}
          >
            {!collapsed && (
              <span className="text-sm font-medium text-foreground">
                {theme === "dark" ? "Modo Oscuro" : "Modo Claro"}
              </span>
            )}

            <Button native
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className={`relative flex items-center justify-center rounded-full transition-colors focus:outline-none ${
                collapsed
                  ? "w-10 h-10 hover:bg-content2 text-foreground"
                  : "w-14 h-8 bg-default-200 dark:bg-default-100"
              }`}
            >
              {collapsed ? (
                // Collapsed state: Rotating icon
                <motion.div
                  initial={false}
                  animate={{ rotate: theme === "dark" ? 0 : 360 }}
                  transition={{ duration: 0.5, type: "spring" }}
                >
                  {theme === "dark" ? (
                    <Moon size={24} className="text-secondary" />
                  ) : (
                    <Sun size={24} className="text-orange-500" />
                  )}
                </motion.div>
              ) : (
                // Expanded state: Toggle Switch
                <>
                  <motion.div
                    className="absolute left-1 top-1 w-6 h-6 bg-white rounded-full shadow-sm flex items-center justify-center z-10"
                    initial={false}
                    animate={{ x: theme === "dark" ? 24 : 0 }}
                    transition={{
                      type: "spring",
                      stiffness: 700,
                      damping: 30,
                    }}
                  >
                    {theme === "dark" ? (
                      <Moon size={14} className="text-secondary" />
                    ) : (
                      <Sun size={14} className="text-orange-500" />
                    )}
                  </motion.div>
                </>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
