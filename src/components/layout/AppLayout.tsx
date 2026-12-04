import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AppShell,
  Burger,
  Group,
  Stack,
  Title,
  Text,
  Badge,
  Select,
  Button,
  UnstyledButton,
  Box,
  Divider,
  Tooltip,
  Popover,
  Checkbox,
  Loader,
  Paper,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import {
  LayoutDashboard,
  Truck,
  FileSpreadsheet,
  FileDiff,
  Users,
  Package,
  Building2,
  LogOut,
  Flame,
  Landmark,
  Hash,
  UserCheck,
  Calendar,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useApp } from "../../context/AppContext";
import { ExchangeRateWidget } from "./ExchangeRateWidget";

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [mobileOpened, { toggle: toggleMobile, close: closeMobile }] =
    useDisclosure(false);
  const { user, logout } = useAuth();
  const {
    visibleCompanies,
    activeCompany,
    setActiveCompany,
    isTestMode,
    setIsTestMode,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    confirmLeaveIfDirty,
  } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [apiLoadingState, setApiLoadingState] = useState({
    loading: false,
    mutating: false,
  });

  useEffect(() => {
    let getTimer: number | null = null;
    const onApiLoading = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const loading = Boolean(detail.loading);
      const mutating = Boolean(detail.mutating);
      if (getTimer) {
        window.clearTimeout(getTimer);
        getTimer = null;
      }
      if (mutating) {
        setApiLoadingState({ loading: true, mutating: true });
      } else if (loading) {
        getTimer = window.setTimeout(() => {
          setApiLoadingState({ loading: true, mutating: false });
        }, 300);
      } else {
        setApiLoadingState({ loading: false, mutating: false });
      }
    };
    window.addEventListener("hania:api-loading", onApiLoading);
    return () => {
      if (getTimer) window.clearTimeout(getTimer);
      window.removeEventListener("hania:api-loading", onApiLoading);
    };
  }, []);

  const allNavItems = [
    { label: "Dashboard", path: "/", icon: LayoutDashboard, key: "dashboard" },
    {
      label: "Facturas / Boletas",
      path: "/comprobantes",
      icon: FileSpreadsheet,
      key: "documents",
    },
    // {
    //   label: "Emitir Factura / Boleta",
    //   path: "/emitir-comprobante",
    //   icon: FilePlus,
    //   key: "issue_doc",
    // },
    {
      label: "Guías de Remisión",
      path: "/guias",
      icon: Truck,
      key: "despatches",
    },
    {
      label: "Notas de Crédito / Débito",
      path: "/notas-credito-debito",
      icon: FileDiff,
      key: "notes",
    },
    {
      label: "Cuentas Bancarias",
      path: "/cuentas-bancarias",
      icon: Landmark,
      key: "banks",
    },
    {
      label: "Series y Correlativos",
      path: "/series",
      icon: Hash,
      key: "series",
    },
    {
      label: "Clientes Frecuentes",
      path: "/clientes",
      icon: Users,
      key: "clients",
    },
    {
      label: "Catálogo de Productos",
      path: "/productos",
      icon: Package,
      key: "products",
    },
    {
      label: "Trabajadores y Accesos",
      path: "/trabajadores",
      icon: UserCheck,
      key: "employees",
    },
    {
      label: "Vehículos / Flota",
      path: "/vehiculos",
      icon: Truck,
      key: "vehicles",
    },
    { label: "Empresas", path: "/empresas", icon: Building2, key: "companies" },
  ];

  const userPerms = user?.permissions
    ? user.permissions.split(",").map((p) => p.trim())
    : null;

  const navItems = allNavItems.filter((item) => {
    if (!user || user.role === "ADMIN" || !userPerms) return true;
    if (item.key === "documents") {
      return userPerms.includes("documents") || userPerms.includes("issue_doc");
    }
    return userPerms.includes(item.key);
  });

  const handleCompanyChange = (val: string | null) => {
    if (!val) return;
    const comp = visibleCompanies.find((c) => c.id.toString() === val);
    if (comp) setActiveCompany(comp);
  };

  const formatDayMonth = (isoDate: string) => {
    const parts = isoDate.split("-");
    return parts.length === 3 ? `${parts[2]}-${parts[1]}` : isoDate;
  };

  const resetCurrentMonth = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const lastD = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(
      2,
      "0",
    );
    setStartDate(`${y}-${m}-01`);
    setEndDate(`${y}-${m}-${lastD}`);
  };

  return (
    <AppShell
      header={{ height: { base: 60, md: 64 } }}
      navbar={{
        width: 260,
        breakpoint: "md",
        collapsed: { mobile: !mobileOpened },
      }}
      padding={{ base: "xs", sm: "md" }}
      styles={{
        main: {
          backgroundColor: isTestMode ? "#FFFBEB" : "#F8FAFC",
          minHeight: "100dvh",
          width: "100%",
          minWidth: 0,
          transition: "background-color 0.2s ease",
        },
      }}
    >
      <AppShell.Header
        px={{ base: "xs", sm: "md" }}
        style={{
          borderBottom: isTestMode ? "2px solid #F59E0B" : "1px solid #E2E8F0",
          backgroundColor: "#FFFFFF",
        }}
      >
        <Group justify="space-between" h="100%" wrap="nowrap" gap="xs">
          {/* Lado Izquierdo: Burger + Logo + Empresa + Modo Prueba */}
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0, flex: "1 1 auto" }}>
            <Burger
              opened={mobileOpened}
              onClick={toggleMobile}
              hiddenFrom="md"
              size="sm"
              aria-label="Abrir menú de navegación"
            />
            <Box
              p={6}
              style={{
                backgroundColor: isTestMode ? "#D97706" : "#0F172A",
                color: "#FFFFFF",
                borderRadius: 8,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Flame size={20} />
            </Box>
            <Box style={{ minWidth: 0 }}>
              <Title
                order={5}
                style={{
                  color: "#0F172A",
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: "-0.02em",
                  whiteSpace: "nowrap",
                }}
              >
                {import.meta.env.VITE_APP_NAME || "Hania System"}
              </Title>
              <Text size="11px" c="dimmed" visibleFrom="xs">
                Facturación Electrónica
              </Text>
            </Box>

            <Divider orientation="vertical" mx={2} visibleFrom="sm" />

            {/* Selector de Empresa Activa */}
            {visibleCompanies.length > 0 && (
              <Box
                w={{ sm: 170, lg: 250 }}
                style={{ minWidth: 0, flexShrink: 1 }}
                visibleFrom="sm"
              >
                <Select
                  size="xs"
                  placeholder="Seleccionar Empresa"
                  value={activeCompany?.id.toString() || ""}
                  onChange={handleCompanyChange}
                  data={visibleCompanies.map((c) => ({
                    value: c.id.toString(),
                    label: `${c.business_name} (${c.ruc})`,
                  }))}
                  allowDeselect={false}
                  styles={{
                    input: {
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  }}
                />
              </Box>
            )}

            {/* Switch Modo de Producción / Prueba */}
            <Box visibleFrom="md">
              <Tooltip
                label={
                  isTestMode
                    ? "Modo Prueba ACTIVO: Simulación con Empresa de Prueba SUNAT sin impacto tributario."
                    : "Modo Producción ACTIVO: Emisión real con validez fiscal ante SUNAT."
                }
                withArrow
              >
                <Checkbox
                  size="xs"
                  color="orange"
                  checked={isTestMode}
                  onChange={(e) => setIsTestMode(e.currentTarget.checked)}
                  label="Modo prueba"
                  styles={{ label: { whiteSpace: "nowrap" } }}
                />
              </Tooltip>
            </Box>
          </Group>

          {/* Lado Derecho: Tipo de Cambio, Rango de Fecha y Perfil */}
          <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
            <Box visibleFrom="lg">
              <ExchangeRateWidget />
            </Box>

            {/* Filtro Global de Fechas Popover */}
            <Box visibleFrom="sm">
              <Popover width={280} position="bottom-end" withArrow shadow="md">
                <Popover.Target>
                  <UnstyledButton
                    style={{
                      padding: "4px 10px",
                      backgroundColor: "#F1F5F9",
                      borderRadius: 8,
                      border: "1px solid #CBD5E1",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <Calendar size={13} color="#475569" />
                    <Box style={{ lineHeight: 1 }}>
                      <Text size="11px" c="dimmed">
                        Periodo Mes
                      </Text>
                      <Text size="11px" fw={600} c="dark.8">
                        {formatDayMonth(startDate)} al {formatDayMonth(endDate)}
                      </Text>
                    </Box>
                  </UnstyledButton>
                </Popover.Target>
                <Popover.Dropdown p="sm">
                  <Text size="xs" fw={700} mb="xs">
                    Filtro de Fechas Global
                  </Text>
                  <Group grow mb="xs">
                    <div>
                      <Text size="11px" c="dimmed" mb={2}>
                        Desde
                      </Text>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) =>
                          setStartDate(e.target.value.toUpperCase())
                        }
                        style={{
                          width: "100%",
                          padding: "4px 8px",
                          fontSize: 12,
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                        }}
                      />
                    </div>
                    <div>
                      <Text size="11px" c="dimmed" mb={2}>
                        Hasta
                      </Text>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) =>
                          setEndDate(e.target.value.toUpperCase())
                        }
                        style={{
                          width: "100%",
                          padding: "4px 8px",
                          fontSize: 12,
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                        }}
                      />
                    </div>
                  </Group>
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    fullWidth
                    onClick={resetCurrentMonth}
                  >
                    Restablecer Mes Actual
                  </Button>
                </Popover.Dropdown>
              </Popover>
            </Box>

            <Divider orientation="vertical" mx={2} visibleFrom="md" />

            {/* Usuario y Cierre de Sesión */}
            <Group gap="xs" wrap="nowrap">
              <Box
                style={{ textAlign: "right", maxWidth: 160, minWidth: 0 }}
                visibleFrom="md"
              >
                <Text size="xs" fw={600} c="dark.8" lineClamp={1}>
                  {user?.full_name || user?.username}
                </Text>
                <Text size="11px" c="dimmed">
                  {user?.role || "Operador"}
                </Text>
              </Box>
              <Tooltip label="Cerrar Sesión">
                <Button
                  variant="subtle"
                  color="gray"
                  size="xs"
                  p={6}
                  onClick={() => {
                    confirmLeaveIfDirty(() => {
                      logout();
                      navigate("/login");
                    });
                  }}
                >
                  <LogOut size={16} />
                </Button>
              </Tooltip>
            </Group>
          </Group>
        </Group>
      </AppShell.Header>

      {/* Barra de Navegación Lateral */}
      <AppShell.Navbar
        p="xs"
        style={{ backgroundColor: "#FFFFFF", borderRight: "1px solid #E2E8F0" }}
      >
        {/* Controles compactos visibles en móvil/tablet dentro del drawer */}
        <Box hiddenFrom="md" mb="xs">
          <Stack gap="xs">
            {visibleCompanies.length > 0 && (
              <Select
                size="xs"
                label="Empresa activa"
                value={activeCompany?.id.toString() || ""}
                onChange={handleCompanyChange}
                data={visibleCompanies.map((c) => ({
                  value: c.id.toString(),
                  label: `${c.business_name} (${c.ruc})`,
                }))}
                allowDeselect={false}
              />
            )}
            <Checkbox
              size="xs"
              color="orange"
              checked={isTestMode}
              onChange={(e) => setIsTestMode(e.currentTarget.checked)}
              label="Modo prueba (SUNAT Beta)"
            />
            <ExchangeRateWidget />
          </Stack>
          <Divider my="xs" />
        </Box>

        {activeCompany && (
          <Box
            p="xs"
            mb="xs"
            style={{
              backgroundColor: isTestMode ? "#FFFBEB" : "#F8FAFC",
              borderRadius: 8,
              border: isTestMode ? "1px solid #FDE68A" : "1px solid #E2E8F0",
            }}
          >
            <Group justify="space-between" mb={2}>
              <Text size="11px" fw={700} c="dimmed" tt="uppercase">
                Empresa
              </Text>
              {isTestMode && (
                <Badge size="xs" color="orange" variant="light">
                  Prueba
                </Badge>
              )}
            </Group>
            <Text size="xs" fw={700} lineClamp={1} c="dark.9">
              {activeCompany.business_name}
            </Text>
            <Text size="11px" c="dimmed">
              RUC:{" "}
              <span style={{ fontFamily: "monospace", fontWeight: 600 }}>
                {activeCompany.ruc}
              </span>
            </Text>
          </Box>
        )}

        <Box style={{ flex: 1, overflowY: "auto" }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              location.pathname === item.path ||
              (item.path === "/comprobantes" &&
                location.pathname === "/emitir-comprobante") ||
              (item.path !== "/" &&
                location.pathname.startsWith(`${item.path}/`));
            return (
              <UnstyledButton
                key={item.path}
                component={Link}
                to={item.path}
                onClick={(e: React.MouseEvent) => {
                  if (location.pathname !== item.path) {
                    e.preventDefault();
                    confirmLeaveIfDirty(() => {
                      closeMobile();
                      navigate(item.path);
                    });
                    return;
                  }
                  closeMobile();
                }}
                mb={3}
                p="xs"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  width: "100%",
                  borderRadius: 8,
                  backgroundColor: isActive ? "#F1F5F9" : "transparent",
                  color: isActive ? "#0F172A" : "#64748B",
                  fontWeight: isActive ? 600 : 500,
                  fontSize: 13,
                  transition: "background 0.15s ease",
                  borderLeft: isActive
                    ? "3px solid #D97706"
                    : "3px solid transparent",
                }}
              >
                <Icon size={17} color={isActive ? "#D97706" : "#64748B"} />
                <span>{item.label}</span>
              </UnstyledButton>
            );
          })}
        </Box>
      </AppShell.Navbar>

      <AppShell.Main>{children}</AppShell.Main>

      {(apiLoadingState.mutating || apiLoadingState.loading) && (
        <Paper
          shadow="md"
          radius="xl"
          px="md"
          py={8}
          withBorder
          style={{
            position: "fixed",
            bottom: 20,
            right: 20,
            zIndex: 1000,
            backgroundColor: "#0F172A",
            borderColor: "#334155",
            color: "#FFFFFF",
            pointerEvents: "none",
          }}
        >
          <Group gap="xs" wrap="nowrap">
            <Loader size={14} color="amber" />
            <Text size="xs" fw={600} c="white">
              {apiLoadingState.mutating
                ? "Procesando solicitud..."
                : "Cargando datos..."}
            </Text>
          </Group>
        </Paper>
      )}
    </AppShell>
  );
};
