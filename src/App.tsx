import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Center, Loader } from "@mantine/core";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AppProvider } from "./context/AppContext";
import { AppLayout } from "./components/layout/AppLayout";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { InvoiceCreatePage } from "./pages/InvoiceCreatePage";
import { DespatchCreatePage } from "./pages/DespatchCreatePage";
import { DespatchesListPage } from "./pages/DespatchesListPage";
import { DocumentsListPage } from "./pages/DocumentsListPage";
import { NotesListPage } from "./pages/NotesListPage";
import { CreditDebitNotePage } from "./pages/CreditDebitNotePage";
import { ClientsPage } from "./pages/ClientsPage";
import { ProductsPage } from "./pages/ProductsPage";
import { CompaniesPage } from "./pages/CompaniesPage";
import { BankAccountsPage } from "./pages/BankAccountsPage";
import { SeriesPage } from "./pages/SeriesPage";
import { EmployeesPage } from "./pages/EmployeesPage";
import { VehiclesPage } from "./pages/VehiclesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { InternLogsPage } from "./pages/InternLogsPage";

const MODULE_ROUTES: Record<string, string> = {
  dashboard: "/",
  documents: "/comprobantes",
  issue_doc: "/comprobantes",
  despatches: "/guias",
  notes: "/notas-credito-debito",
  banks: "/cuentas-bancarias",
  series: "/series",
  clients: "/clientes",
  products: "/productos",
  employees: "/trabajadores",
  vehicles: "/vehiculos",
  companies: "/empresas",
};

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  requiredPermission?: string | string[];
  requireAdmin?: boolean;
}> = ({ children, requiredPermission, requireAdmin }) => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <Center style={{ minHeight: "100dvh" }}>
        <Loader size="lg" color="amber" />
      </Center>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && user?.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  if (requiredPermission && user && user.role !== "ADMIN" && user.permissions) {
    const userPerms = user.permissions
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const allowedKeys = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];
    const hasAccess = allowedKeys.some((k) => userPerms.includes(k));
    if (!hasAccess) {
      const firstAllowedKey = userPerms.find((p) => MODULE_ROUTES[p]);
      const fallbackPath = firstAllowedKey
        ? MODULE_ROUTES[firstAllowedKey]
        : "/login";
      return <Navigate to={fallbackPath} replace />;
    }
  }

  return <AppLayout>{children}</AppLayout>;
};

export function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute requiredPermission="dashboard">
                <DashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/emitir-comprobante"
            element={
              <ProtectedRoute requiredPermission={["documents", "issue_doc"]}>
                <InvoiceCreatePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/guias"
            element={
              <ProtectedRoute requiredPermission="despatches">
                <DespatchesListPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/guias/nueva"
            element={
              <ProtectedRoute requiredPermission="despatches">
                <DespatchCreatePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/notas-credito-debito"
            element={
              <ProtectedRoute requiredPermission="notes">
                <NotesListPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/notas-credito-debito/nueva"
            element={
              <ProtectedRoute requiredPermission="notes">
                <CreditDebitNotePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/comprobantes"
            element={
              <ProtectedRoute requiredPermission={["documents", "issue_doc"]}>
                <DocumentsListPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/clientes"
            element={
              <ProtectedRoute requiredPermission="clients">
                <ClientsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/productos"
            element={
              <ProtectedRoute requiredPermission="products">
                <ProductsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/empresas"
            element={
              <ProtectedRoute requiredPermission="companies">
                <CompaniesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/usuarios"
            element={<Navigate to="/trabajadores" replace />}
          />

          <Route
            path="/cuentas-bancarias"
            element={
              <ProtectedRoute requiredPermission="banks">
                <BankAccountsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/series"
            element={
              <ProtectedRoute requiredPermission="series">
                <SeriesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/trabajadores"
            element={
              <ProtectedRoute requiredPermission="employees">
                <EmployeesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/vehiculos"
            element={
              <ProtectedRoute requiredPermission="vehicles">
                <VehiclesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/intern-logs"
            element={
              <ProtectedRoute requireAdmin>
                <InternLogsPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppProvider>
    </AuthProvider>
  );
}
