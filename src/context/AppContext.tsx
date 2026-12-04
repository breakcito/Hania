import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { apiRequest } from "../api/client";
import { useAuth } from "./AuthContext";
import { playSunatSound } from "../utils/sounds";

export interface Company {
  id: number;
  ruc: string;
  business_name: string;
  address: string | null;
  ubigeo: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  establishment_code: string;
  sol_user: string | null;
  is_matrix: boolean;
  is_production: boolean;
  is_active: boolean;
  detraction_percent_default?: number | null;
  facturador_company_id?: string | null;
  facturador_configured?: boolean | null;
  haniafacs_company_id?: string | null;
  email?: string | null;
  phone?: string | null;
  logo_url?: string | null;
}

interface AppContextType {
  companies: Company[];
  visibleCompanies: Company[];
  activeCompany: Company | null;
  setActiveCompany: (company: Company) => void;
  isTestMode: boolean;
  setIsTestMode: (val: boolean) => void;
  startDate: string;
  setStartDate: (val: string) => void;
  endDate: string;
  setEndDate: (val: string) => void;
  isLoadingCompanies: boolean;
  refreshCompanies: () => Promise<void>;
  upsertCompany: (company: Company) => void;
  removeCompany: (companyId: number) => void;
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: (val: boolean) => void;
  confirmLeaveIfDirty: (onConfirm: () => void) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Calcula primer y último día del mes corriente
const getDefaultDateRange = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const format = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  return {
    start: format(firstDay),
    end: format(lastDay),
  };
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isTestMode, setIsTestModeState] = useState<boolean>(() => {
    return localStorage.getItem("hania_test_mode") === "true";
  });

  // Advertencia nativa del navegador si el usuario intenta cerrar/recargar pestaña con un registro en curso
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const confirmLeaveIfDirty = useCallback(
    (onConfirm: () => void) => {
      if (!hasUnsavedChanges) {
        onConfirm();
        return;
      }
      modals.openConfirmModal({
        title: "¿Salir del registro en proceso?",
        centered: true,
        children: (
          <Text size="sm">
            Tienes un registro en proceso. Si sales ahora perderás los datos
            ingresados.
          </Text>
        ),
        labels: { confirm: "Salir y perder datos", cancel: "Seguir editando" },
        confirmProps: { color: "red" },
        onConfirm: () => {
          setHasUnsavedChanges(false);
          onConfirm();
        },
      });
    },
    [hasUnsavedChanges],
  );

  const defaultRange = useMemo(() => getDefaultDateRange(), []);
  const [startDate, setStartDate] = useState<string>(defaultRange.start);
  const [endDate, setEndDate] = useState<string>(defaultRange.end);

  const loadCompanies = async () => {
    if (!isAuthenticated) return;
    setIsLoadingCompanies(true);
    try {
      const data = await apiRequest<Company[]>("/companies");
      setCompanies(data);
    } catch (err) {
      console.error("Error loading companies:", err);
    } finally {
      setIsLoadingCompanies(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadCompanies();
    } else {
      setCompanies([]);
      setActiveCompany(null);
    }
  }, [isAuthenticated]);

  // Filtro de empresas visibles según Modo de Prueba o Producción
  const visibleCompanies = useMemo(() => {
    if (isTestMode) {
      // Solo empresas de prueba (is_production === false o ruc 20000000001)
      const testList = companies.filter(
        (c) =>
          c.is_production === false ||
          c.ruc === "20000000001" ||
          c.business_name.toUpperCase().includes("PRUEBA"),
      );
      return testList.length > 0 ? testList : companies;
    } else {
      // Modo producción: excluir empresa de prueba
      return companies.filter(
        (c) =>
          c.is_production !== false &&
          c.ruc !== "20000000001" &&
          !c.business_name.toUpperCase().includes("PRUEBA"),
      );
    }
  }, [companies, isTestMode]);

  // Selección automática de empresa al cambiar de modo o al cargar
  useEffect(() => {
    if (visibleCompanies.length === 0) return;

    if (isTestMode) {
      // Autoseleccionar la empresa de prueba
      const testCompany =
        visibleCompanies.find(
          (c) => c.is_production === false || c.ruc === "20000000001",
        ) || visibleCompanies[0];
      if (!activeCompany || activeCompany.id !== testCompany.id) {
        setActiveCompany(testCompany);
      }
    } else {
      // Autoseleccionar empresa matriz o primera real
      const currentStillValid =
        activeCompany &&
        visibleCompanies.some((c) => c.id === activeCompany.id);
      if (!currentStillValid) {
        const matrix =
          visibleCompanies.find((c) => c.is_matrix) || visibleCompanies[0];
        if (!activeCompany || activeCompany.id !== matrix.id) {
          setActiveCompany(matrix);
        }
      }
    }
  }, [isTestMode, visibleCompanies]);

  // Conexión SSE para recibir notificaciones en tiempo real cuando Haniafacs procese comprobantes ante SUNAT
  useEffect(() => {
    if (!isAuthenticated) return;
    const baseUrl = (
      import.meta.env.VITE_API_URL || "http://localhost:8000/api"
    ).replace(/\/$/, "");
    const es = new EventSource(`${baseUrl}/webhooks/stream`);

    es.onmessage = (evt) => {
      try {
        const payload = JSON.parse(evt.data);
        if (payload.type === "document" && payload.data) {
          const doc = payload.data;
          window.dispatchEvent(
            new CustomEvent("hania:document-updated", { detail: doc }),
          );
          if (
            payload.event === "document.accepted" ||
            doc.status === "accepted"
          ) {
            playSunatSound("accepted");
            notifications.show({
              title: "Comprobante Aceptado por SUNAT",
              message: `${doc.document_number || `${doc.series}-${doc.correlative}`}: ${doc.sunat_description || "Aceptado oficialmente por SUNAT."}`,
              color: "teal",
            });
          } else if (
            payload.event === "document.rejected" ||
            doc.status === "rejected"
          ) {
            playSunatSound("rejected");
            notifications.show({
              title: "Comprobante Rechazado por SUNAT",
              message: `${doc.document_number || `${doc.series}-${doc.correlative}`}: ${doc.sunat_description || "Rechazado por SUNAT."}`,
              color: "red",
            });
          } else if (
            payload.event === "document.voided" ||
            doc.status === "voided"
          ) {
            playSunatSound("voided");
            notifications.show({
              title: "Comprobante Anulado en SUNAT",
              message: `${doc.document_number || `${doc.series}-${doc.correlative}`} fue dado de baja en SUNAT.`,
              color: "gray",
            });
          } else if (
            payload.event === "document.error" ||
            payload.event === "document.failed" ||
            doc.status === "error"
          ) {
            playSunatSound("error");
            notifications.show({
              title: "Error en envío a SUNAT",
              message: `${doc.document_number || `${doc.series}-${doc.correlative}`}: ${doc.sunat_description || "Error de comunicación con SUNAT."}`,
              color: "red",
            });
          }
        } else if (payload.type === "despatch" && payload.data) {
          const gre = payload.data;
          window.dispatchEvent(
            new CustomEvent("hania:despatch-updated", { detail: gre }),
          );
          if (
            payload.event === "despatch.accepted" ||
            gre.status === "accepted"
          ) {
            playSunatSound("accepted");
            notifications.show({
              title: "Guía de Remisión Aceptada por SUNAT",
              message: `${gre.despatch_number || `${gre.series}-${gre.correlative}`}: ${gre.sunat_description || "Aceptada oficialmente por SUNAT."}`,
              color: "teal",
            });
          } else if (
            payload.event === "despatch.rejected" ||
            gre.status === "rejected"
          ) {
            playSunatSound("rejected");
            notifications.show({
              title: "Guía de Remisión Rechazada por SUNAT",
              message: `${gre.despatch_number || `${gre.series}-${gre.correlative}`}: ${gre.sunat_description || "Rechazada por SUNAT."}`,
              color: "red",
            });
          } else if (
            payload.event === "despatch.voided" ||
            gre.status === "voided"
          ) {
            playSunatSound("voided");
            notifications.show({
              title: "Guía de Remisión Anulada",
              message: `${gre.despatch_number || `${gre.series}-${gre.correlative}`} fue dada de baja.`,
              color: "gray",
            });
          } else if (
            payload.event === "despatch.error" ||
            payload.event === "despatch.failed" ||
            gre.status === "error"
          ) {
            playSunatSound("error");
            notifications.show({
              title: "Error en envío de Guía a SUNAT",
              message: `${gre.despatch_number || `${gre.series}-${gre.correlative}`}: ${gre.sunat_description || "Error de comunicación con SUNAT."}`,
              color: "red",
            });
          }
        }
      } catch (err) {
        console.error("SSE parse error:", err);
      }
    };

    return () => {
      es.close();
    };
  }, [isAuthenticated]);

  const upsertCompany = useCallback((company: Company) => {
    setCompanies((prev) => {
      const exists = prev.some((c) => c.id === company.id);
      const next = exists
        ? prev.map((c) => (c.id === company.id ? company : c))
        : [...prev, company];
      return [...next].sort((a, b) => {
        if (Boolean(a.is_matrix) !== Boolean(b.is_matrix)) {
          return a.is_matrix ? -1 : 1;
        }
        return a.id - b.id;
      });
    });
    setActiveCompany((prev) => (prev && prev.id === company.id ? company : prev));
  }, []);

  const removeCompany = useCallback((companyId: number) => {
    setCompanies((prev) => prev.filter((c) => c.id !== companyId));
  }, []);

  const handleSetTestMode = (val: boolean) => {
    setIsTestModeState(val);
    localStorage.setItem("hania_test_mode", val ? "true" : "false");
  };

  return (
    <AppContext.Provider
      value={{
        companies,
        visibleCompanies,
        activeCompany,
        setActiveCompany,
        isTestMode,
        setIsTestMode: handleSetTestMode,
        startDate,
        setStartDate,
        endDate,
        setEndDate,
        isLoadingCompanies,
        refreshCompanies: loadCompanies,
        upsertCompany,
        removeCompany,
        hasUnsavedChanges,
        setHasUnsavedChanges,
        confirmLeaveIfDirty,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};
