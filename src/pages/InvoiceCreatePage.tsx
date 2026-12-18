import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Paper,
  Title,
  Text,
  Group,
  Grid,
  Select,
  TextInput,
  NumberInput,
  Button,
  Table,
  ActionIcon,
  Switch,
  Alert,
  Divider,
  Modal,
  Box,
  Tooltip,
  Textarea,
  Checkbox,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Search,
  Plus,
  Trash2,
  Send,
  AlertTriangle,
  Info,
  UserPlus,
  PackagePlus,
  ArrowLeft,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { playSunatSound } from "../utils/sounds";
import { warnIfRucNotActiveOrHabido } from "../utils/rucValidation";
import { formatNumber } from "../utils/formatNumber";
import { formatLocalIsoDate, addDaysLocalIso } from "../utils/date";

const ADVANCE_DESCRIPTION_SUFFIX = "****Pago Anticipado***";

const FREE_IGV_TYPES = new Set([
  "11",
  "12",
  "13",
  "14",
  "15",
  "16",
  "21",
  "31",
  "32",
  "33",
  "34",
  "35",
  "36",
  "37",
]);

const IGV_TYPE_OPTIONS = [
  { value: "10", label: "10 - Gravado (18%)" },
  { value: "17", label: "17 - Gravado IVAP (18%)" },
  { value: "20", label: "20 - Exonerado (0%)" },
  { value: "30", label: "30 - Inafecto (0%)" },
  { value: "40", label: "40 - Exportación (0%)" },
  { value: "11", label: "11 - Gratuita Grav. Premio" },
  { value: "13", label: "13 - Gratuita Grav. Retiro" },
  { value: "15", label: "15 - Gratuita Grav. Bonificación" },
  { value: "21", label: "21 - Gratuita Exonerada" },
  { value: "31", label: "31 - Gratuita Inafecta Bonificación" },
];

const getIgvRate = (igvType?: string): number => {
  const code = String(igvType || "10").trim();
  return code === "10" || code === "17" ? 0.18 : 0;
};

const isFreeIgvType = (igvType?: string): boolean =>
  FREE_IGV_TYPES.has(String(igvType || "10").trim());

const q2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const addDaysIso = (baseIsoDate: string, days: number): string => {
  const base = new Date(`${baseIsoDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    return addDaysLocalIso(days);
  }
  base.setDate(base.getDate() + days);
  return formatLocalIsoDate(base);
};

export const DEFAULT_INVOICE_OBSERVATION =
  "DOLARES:BANCO BBVA 0011-0249-0100223354 CCI:011-249-000100223354-00 /CONTRATO <digitar aqui>/ REF.TMHB<digitar aqui> TN/REF tms <DIGITAR AQUi>";
const ZHAOUSUN_RUC = "20610881531";

export const InvoiceCreatePage: React.FC = () => {
  const {
    activeCompany,
    isTestMode,
    setHasUnsavedChanges,
    confirmLeaveIfDirty,
  } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Encabezado (Por defecto en Dólares y Al Crédito)
  const [typeCode, setTypeCode] = useState<string>("01"); // 01=Factura, 03=Boleta
  const [series, setSeries] = useState<string>("F001");
  const [currency, setCurrency] = useState<string>("USD");
  const [exchangeRate, setExchangeRate] = useState<number>(3.75);
  const [loadingExchangeRate, setLoadingExchangeRate] =
    useState<boolean>(false);
  const [issueDate, setIssueDate] = useState<string>(() =>
    formatLocalIsoDate(),
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("credito");
  const [creditDueDate, setCreditDueDate] = useState<string>(() =>
    addDaysIso(formatLocalIsoDate(), 15),
  );
  const [creditInstallmentsCount, setCreditInstallmentsCount] =
    useState<number>(1);
  const [creditInstallmentDates, setCreditInstallmentDates] = useState<
    string[]
  >([]);
  const [purchaseOrder, setPurchaseOrder] = useState<string>("");

  // Cliente
  const [clientDocType, setClientDocType] = useState<string>("6"); // 6=RUC, 1=DNI
  const [clientDocNumber, setClientDocNumber] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");
  const [clientAddress, setClientAddress] = useState<string>("");
  const [clientEmail, setClientEmail] = useState<string>("");
  const [isSearchingClient, setIsSearchingClient] = useState<boolean>(false);

  // Ítems
  const [items, setItems] = useState<any[]>([]);

  // Catálogo de productos disponibles
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);

  // Detracción (Minera y Carbón) - Solo si aplica, por defecto código 034 y medio de pago 003
  const [hasDetraction, setHasDetraction] = useState<boolean>(false);
  const [detractionCode, setDetractionCode] = useState<string>("034"); // 034 = Minerales metálicos no auríferos
  const [detractionPaymentMethod, setDetractionPaymentMethod] =
    useState<string>("003"); // 003 = Transferencia de fondos, 001 = Depósito en cuenta
  const [detractionAccount, setDetractionAccount] = useState<string>(
    () => import.meta.env.VITE_DEFAULT_BN_ACCOUNT || "",
  );
  const [detractionPercent, setDetractionPercent] = useState<number>(10);

  // Anticipos (Emisión de anticipo vs Deducción de anticipos previos)
  const [isAdvance, setIsAdvance] = useState<boolean>(false);
  const [hasPrepayments, setHasPrepayments] = useState<boolean>(false);
  const [availableClientAdvances, setAvailableClientAdvances] = useState<any[]>(
    [],
  );
  const [loadingAdvances, setLoadingAdvances] = useState<boolean>(false);
  const [appliedAdvances, setAppliedAdvances] = useState<
    Array<{
      advance_document_id?: number | null;
      type_code: string;
      series: string;
      correlative: string;
      issue_date: string;
      description: string;
      amount: number;
      max_balance?: number;
      original_amount?: number;
      applied_amount?: number;
    }>
  >([]);

  // Observaciones del comprobante (vacío por defecto; solo se autocompleta para ZHAOUSUN TRADING S.A.C.)
  const [observations, setObservations] = useState<string>("");

  // Establecimientos del cliente seleccionado
  const [clientEstablishments, setClientEstablishments] = useState<any[]>([]);

  // Modal confirmación
  const [confirmOpened, setConfirmOpened] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Series y Correlativos dinámicos
  const [availableSeries, setAvailableSeries] = useState<any[]>([]);
  const [nextCorrelativePreview, setNextCorrelativePreview] =
    useState<string>("");

  // Catálogos SUNAT y Cuentas Bancarias
  const [detractionServices, setDetractionServices] = useState<any[]>([]);
  const [availableBnAccounts, setAvailableBnAccounts] = useState<any[]>([]);
  const [companyBankAccounts, setCompanyBankAccounts] = useState<any[]>([]);
  const [selectedBankAccountIds, setSelectedBankAccountIds] = useState<
    number[]
  >([]);

  // Vendedores y Personal
  const [sellers, setSellers] = useState<any[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);

  // Clientes frecuentes
  const [catalogClients, setCatalogClients] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  // Modales Rápidos
  const [quickClientModal, setQuickClientModal] = useState<boolean>(false);
  const [qcDocType, setQcDocType] = useState<string>("6");
  const [qcDocNumber, setQcDocNumber] = useState<string>("");
  const [qcName, setQcName] = useState<string>("");
  const [qcAddress, setQcAddress] = useState<string>("");
  const [qcEmail, setQcEmail] = useState<string>("");
  const [qcSearching, setQcSearching] = useState<boolean>(false);
  const [qcSaving, setQcSaving] = useState<boolean>(false);

  const [quickProductModal, setQuickProductModal] = useState<boolean>(false);
  const [qpCode, setQpCode] = useState<string>("");
  const [qpDesc, setQpDesc] = useState<string>("");
  const [qpUnit, setQpUnit] = useState<string>("NIU");
  const [qpValue, setQpValue] = useState<number>(100);
  const [qpHasDetraction, setQpHasDetraction] = useState<boolean>(false);
  const [qpDetractionCode, setQpDetractionCode] = useState<string>("019");
  const [qpDetractionPercent, setQpDetractionPercent] = useState<number>(10);
  const [qpSaving, setQpSaving] = useState<boolean>(false);

  // Helper para sincronizar detracción inteligentemente según los productos de los ítems
  const syncDetractionFromItems = (
    currentItems: any[],
    availableCatalog: any[] = catalogProducts,
    detractionList: any[] = detractionServices,
  ) => {
    // Buscar los productos del catálogo asociados a los ítems actuales
    const itemsDetractionInfo = currentItems
      .map((it) => {
        // Encontrar por product_id si existe, o por coincidencia de descripción
        return availableCatalog.find(
          (p) =>
            (it.product_id && p.id === it.product_id) ||
            p.description === it.description,
        );
      })
      .filter(Boolean);

    const productsWithDetraction = itemsDetractionInfo.filter(
      (p) => p.has_detraction,
    );

    if (
      typeCode !== "03" &&
      productsWithDetraction.length > 0 &&
      !hasPrepayments &&
      appliedAdvances.length === 0
    ) {
      setHasDetraction(true);
      const uniqueCodes = Array.from(
        new Set(
          productsWithDetraction.map((p) => p.detraction_code).filter(Boolean),
        ),
      );
      if (uniqueCodes.length === 1) {
        // Todos coinciden con el mismo código
        const matchedCode = uniqueCodes[0];
        setDetractionCode(matchedCode);
        const svc = detractionList.find((s: any) => s.code === matchedCode);
        if (svc) {
          setDetractionPercent(
            Number(svc.default_percent ?? svc.percent ?? 10),
          );
        } else if (matchedCode === "027") {
          setDetractionPercent(4);
        } else {
          setDetractionPercent(10);
        }
      }
      // Si son múltiples códigos distintos, se mantiene hasDetraction en true pero el usuario puede elegir el código que aplique
    } else if (currentItems.length > 0) {
      setHasDetraction(false);
    }
  };

  // Cargar catálogos generales una sola vez al montar la vista
  useEffect(() => {
    async function loadGeneralCatalogs() {
      try {
        const [prods, catData, clientsData, employeesData] = await Promise.all([
          apiRequest("/products"),
          apiRequest("/catalogs/sunat"),
          apiRequest("/clients"),
          apiRequest("/employees"),
        ]);
        setCatalogProducts(prods || []);

        const detractionList = catData?.detraction_services || [];
        setDetractionServices(detractionList);
        const svc034 = detractionList.find((s: any) => s.code === "034");
        if (svc034) {
          setDetractionPercent(
            Number(svc034.default_percent ?? svc034.percent ?? 10),
          );
        }

        setCatalogClients(clientsData || []);
        setSellers(employeesData || []);

        // Auto-seleccionar al usuario logueado en Responsable
        if (employeesData && employeesData.length > 0) {
          const match = employeesData.find(
            (e: any) =>
              (user?.id && e.user_id === user.id) ||
              (user?.username && e.username === user.username) ||
              (user?.full_name &&
                e.full_name
                  ?.toLowerCase()
                  .includes((user.full_name || "").toLowerCase())),
          );
          if (match) {
            setSelectedSellerId(match.id.toString());
          } else {
            setSelectedSellerId(employeesData[0].id.toString());
          }
        }

        // En el detalle por defecto autoelegir el primer registro de los productos reales
        if (prods && prods.length > 0 && items.length === 0) {
          const first = prods[0];
          const qty = 1;
          const itemIgvType = first.igv_type || "10";
          const igvRate = getIgvRate(itemIgvType);
          const unitVal = Number(first.unit_value) || 0;
          const unitPrice =
            Number(first.unit_price) ||
            (unitVal > 0 ? unitVal * (1 + igvRate) : 0);
          const igvAmt = unitVal * igvRate * qty;
          const total = isFreeIgvType(itemIgvType) ? 0 : unitVal * qty + igvAmt;

          const initialItem = {
            product_id: first.id,
            internal_code: first.internal_code,
            description: first.description,
            unit_code: first.unit_code,
            quantity: qty,
            unit_value: unitVal,
            unit_price: unitPrice,
            igv_type: itemIgvType,
            igv_amount: igvAmt,
            total: total,
          };

          setItems([initialItem]);
          syncDetractionFromItems([initialItem], prods, detractionList);
        }
      } catch (err) {
        console.error("Error loading catalogs:", err);
      }
    }
    loadGeneralCatalogs();
  }, []);

  // Cargar series y cuentas bancarias de la empresa activa
  useEffect(() => {
    async function loadCompanyData() {
      if (!activeCompany?.id) return;
      try {
        const [seriesData, bankData] = await Promise.all([
          apiRequest(
            `/series?company_id=${activeCompany.id}&document_type=${typeCode}`,
          ),
          apiRequest(`/bank-accounts?company_id=${activeCompany.id}`),
        ]);
        setAvailableSeries(seriesData);
        if (seriesData.length > 0) {
          setSeries(seriesData[0].series);
        } else {
          setSeries(typeCode === "01" ? "F001" : "B001");
        }

        const allCompanyBanks = Array.isArray(bankData) ? bankData : [];
        setCompanyBankAccounts(allCompanyBanks);
        setSelectedBankAccountIds(
          allCompanyBanks
            .filter((b: any) => b.show_in_pdf !== false)
            .map((b: any) => b.id),
        );

        // Filtrar y establecer cuentas del Banco de la Nación para Detracciones
        const bnAccountsList = allCompanyBanks.filter(
          (b: any) =>
            b.is_detraction ||
            b.account_type === "detraccion" ||
            (b.bank &&
              (b.bank.is_national ||
                b.bank.code === "BN" ||
                b.bank.name?.toLowerCase().includes("naci"))),
        );
        setAvailableBnAccounts(bnAccountsList);

        if (bnAccountsList.length > 0) {
          setDetractionAccount(bnAccountsList[0].account_number);
        }

        if (typeCode === "01") {
          setClientDocType("6");
        } else {
          setClientDocType("1");
        }
      } catch (err) {
        console.error("Error loading company series/banks:", err);
      }
    }
    loadCompanyData();
  }, [activeCompany?.id, typeCode]);

  // Consultar próximo correlativo en tiempo real
  useEffect(() => {
    async function fetchNextCorrelative() {
      if (!activeCompany || !series) return;
      try {
        const res = await apiRequest(
          `/series/next-correlative?company_id=${activeCompany.id}&document_type=${typeCode}&series=${series}`,
        );
        if (res && res.formatted_number) {
          setNextCorrelativePreview(res.formatted_number);
        }
      } catch {
        setNextCorrelativePreview(`${series}-????????`);
      }
    }
    fetchNextCorrelative();
  }, [activeCompany, typeCode, series]);

  // Autocompletar tipo de cambio Venta SUNAT del día cuando la moneda es Dólares
  useEffect(() => {
    if (currency !== "USD") return;
    let cancelled = false;
    async function fetchSunatExchangeRate() {
      setLoadingExchangeRate(true);
      try {
        const res = await apiRequest<any>(
          `/services/exchange-rate?date=${issueDate}&source=sunat`,
        );
        const raw = res?.data || res;
        const sell = Number(raw?.sell_rate ?? raw?.venta);
        if (!cancelled && !isNaN(sell) && sell > 0) {
          setExchangeRate(Number(sell.toFixed(3)));
        }
      } catch (err) {
        console.error("Error fetching SUNAT exchange rate:", err);
      } finally {
        if (!cancelled) setLoadingExchangeRate(false);
      }
    }
    fetchSunatExchangeRate();
    return () => {
      cancelled = true;
    };
  }, [currency, issueDate]);

  // Helper para autocompletar observación SOLO para ZHAOUSUN TRADING S.A.C. (RUC 20610881531)
  const syncObservationForClient = (docNumber: string) => {
    const cleanDoc = docNumber.trim();
    if (cleanDoc === ZHAOUSUN_RUC) {
      setObservations((prev) =>
        !prev.trim() ? DEFAULT_INVOICE_OBSERVATION : prev,
      );
    } else {
      setObservations((prev) =>
        prev === DEFAULT_INVOICE_OBSERVATION ? "" : prev,
      );
    }
  };

  // Cargar anticipos disponibles para el cliente actual cuando tenga RUC/DNI
  useEffect(() => {
    async function loadAvailableAdvances() {
      if (!activeCompany || !clientDocNumber.trim()) {
        setAvailableClientAdvances([]);
        return;
      }
      setLoadingAdvances(true);
      try {
        const res = await apiRequest(
          `/documents/advances/available?company_id=${activeCompany.id}&client_doc_number=${encodeURIComponent(clientDocNumber.trim())}`,
        );
        setAvailableClientAdvances(res || []);
      } catch (err) {
        console.error("Error loading available advances:", err);
      } finally {
        setLoadingAdvances(false);
      }
    }
    loadAvailableAdvances();
  }, [activeCompany, clientDocNumber]);

  // Sincronizar fecha de vencimiento (+15 días) cuando cambia fecha de emisión
  useEffect(() => {
    if (issueDate) {
      setCreditDueDate(addDaysIso(issueDate, 15));
    }
  }, [issueDate]);

  // Generar fechas escalonadas (+30 días por cuota) cuando cambia fecha base o número de cuotas
  useEffect(() => {
    const count = Math.max(1, Math.floor(Number(creditInstallmentsCount) || 1));
    setCreditInstallmentDates(
      Array.from({ length: count }, (_, idx) =>
        addDaysIso(creditDueDate, idx * 30),
      ),
    );
  }, [creditDueDate, creditInstallmentsCount]);

  // Para Boleta de Venta (03): según reglas SUNAT, solo al contado y sin detracción
  useEffect(() => {
    if (typeCode === "03") {
      setPaymentMethod("contado");
      setHasDetraction(false);
    }
  }, [typeCode]);

  // Marcar formulario con cambios sin guardar si ya ingresó cliente o ítems
  useEffect(() => {
    const dirty = Boolean(
      clientDocNumber.trim() || clientName.trim() || items.length > 0,
    );
    setHasUnsavedChanges(dirty);
    return () => setHasUnsavedChanges(false);
  }, [clientDocNumber, clientName, items.length, setHasUnsavedChanges]);

  // Al deducir anticipos, desactivar automáticamente detracción
  useEffect(() => {
    if (hasPrepayments || appliedAdvances.length > 0) {
      setHasDetraction(false);
    }
  }, [hasPrepayments, appliedAdvances.length]);

  // Búsqueda en SUNAT / RENIEC
  const lastLookedUpClientRef = React.useRef<string>("");
  const handleLookupClient = async (
    overrideDoc?: unknown,
    overrideType?: string,
  ) => {
    const doc = (
      typeof overrideDoc === "string" ? overrideDoc : clientDocNumber
    ).trim();
    const docType = overrideType ?? clientDocType;
    if (!doc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese un número de documento",
        color: "orange",
      });
      return;
    }

    setIsSearchingClient(true);
    try {
      if (docType === "6") {
        const res = await apiRequest(`/services/ruc/${doc}`);
        if (res.data) {
          setClientName(res.data.razon_social || "");
          setClientAddress(res.data.direccion || "");
          const statusCheck = warnIfRucNotActiveOrHabido(res.data, doc);
          if (!statusCheck.hasWarning) {
            notifications.show({
              title: "SUNAT",
              message: `RUC verificado: ${res.data.razon_social}`,
              color: "teal",
            });
          }
        }
      } else if (docType === "1") {
        const res = await apiRequest(`/services/dni/${doc}`);
        if (res.data) {
          const fullName =
            `${res.data.nombres || ""} ${res.data.apellido_paterno || ""} ${res.data.apellido_materno || ""}`.trim();
          setClientName(fullName);
          notifications.show({
            title: "RENIEC",
            message: `DNI verificado: ${fullName}`,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "Consulta no encontrada",
        message:
          err.message || "No se pudo consultar el documento en el padrón",
        color: "red",
      });
    } finally {
      setIsSearchingClient(false);
    }
  };

  // Auto-búsqueda al completar 11 dígitos (RUC) o 8 dígitos (DNI)
  useEffect(() => {
    const clean = clientDocNumber.trim();
    const expectedLen =
      clientDocType === "6" ? 11 : clientDocType === "1" ? 8 : 0;
    if (
      expectedLen > 0 &&
      clean.length === expectedLen &&
      /^\d+$/.test(clean)
    ) {
      const key = `${clientDocType}:${clean}`;
      if (lastLookedUpClientRef.current !== key) {
        lastLookedUpClientRef.current = key;
        handleLookupClient(clean, clientDocType);
      }
    }
  }, [clientDocNumber, clientDocType]);

  // Seleccionar cliente frecuente (limpiar si se deselecciona)
  const handleSelectClient = async (clientId: string | null) => {
    setSelectedClientId(clientId);
    if (!clientId) {
      setClientDocNumber("");
      setClientName("");
      setClientAddress("");
      setClientEmail("");
      setClientEstablishments([]);
      syncObservationForClient("");
      return;
    }
    const c = catalogClients.find((x) => x.id.toString() === clientId);
    if (!c) return;
    lastLookedUpClientRef.current = `${c.doc_type}:${(c.doc_number || "").trim()}`;
    setClientDocType(c.doc_type);
    setClientDocNumber(c.doc_number);
    setClientName(c.name);
    setClientAddress(c.address || "");
    setClientEmail(c.email || "");
    syncObservationForClient(c.doc_number);
    try {
      const ests = await apiRequest(
        `/establishments?entity_type=client&entity_id=${c.id}`,
      );
      setClientEstablishments(ests || []);
      const primaryEst = (ests || []).find((e: any) => e.is_primary);
      if (primaryEst && primaryEst.address) {
        setClientAddress(primaryEst.address);
      }
    } catch {
      setClientEstablishments([]);
    }
    if (
      typeCode === "01" &&
      c.credit_days_default &&
      c.credit_days_default > 0
    ) {
      setPaymentMethod("credito");
      setCreditDueDate(addDaysLocalIso(c.credit_days_default));
      notifications.show({
        title: "Condición a Crédito",
        message: `Aplicado plazo de ${c.credit_days_default} días registrado para ${c.name}`,
        color: "cyan",
      });
    }
  };

  // Guardado rápido de cliente desde modal
  const handleQuickClientSave = async () => {
    if (!qcDocNumber.trim() || !qcName.trim()) return;
    setQcSaving(true);
    try {
      const saved = await apiRequest("/clients", {
        method: "POST",
        body: JSON.stringify({
          doc_type: qcDocType,
          doc_number: qcDocNumber.trim(),
          name: qcName.trim(),
          address: qcAddress.trim() || undefined,
          email: qcEmail.trim() || undefined,
        }),
      });
      setCatalogClients((prev) => [
        ...prev.filter((c) => c.id !== saved.id),
        saved,
      ]);
      setSelectedClientId(saved.id.toString());
      setClientDocType(saved.doc_type);
      setClientDocNumber(saved.doc_number);
      setClientName(saved.name);
      setClientAddress(saved.address || "");
      setClientEmail(saved.email || "");
      syncObservationForClient(saved.doc_number);
      setQuickClientModal(false);
      notifications.show({
        title: "Cliente Registrado",
        message: `${saved.name} listo para facturar`,
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setQcSaving(false);
    }
  };

  // Guardado rápido de producto desde modal
  const handleQuickProductSave = async () => {
    if (!qpDesc.trim()) return;
    setQpSaving(true);
    try {
      const saved = await apiRequest("/products", {
        method: "POST",
        body: JSON.stringify({
          description: qpDesc.trim(),
          unit_code: qpUnit,
          unit_value: qpValue,
          unit_price: Number((qpValue * 1.18).toFixed(4)),
          has_detraction: qpHasDetraction,
          detraction_code: qpHasDetraction ? qpDetractionCode : undefined,
          detraction_percent: qpHasDetraction ? qpDetractionPercent : undefined,
        }),
      });
      setCatalogProducts((prev) => [...prev, saved]);
      handleAddFromCatalog(saved.id.toString());
      setQuickProductModal(false);
      notifications.show({
        title: "Producto Creado",
        message: `${saved.description} agregado a la factura`,
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setQpSaving(false);
    }
  };

  // Agregar ítem desde el catálogo
  const handleAddFromCatalog = (productId: string) => {
    const prod = catalogProducts.find((p) => p.id.toString() === productId);
    if (!prod) return;

    const qty = 1;
    const itemIgvType = prod.igv_type || "10";
    const igvRate = getIgvRate(itemIgvType);
    const unitVal = Number(prod.unit_value) || 0;
    const unitPrice =
      Number(prod.unit_price) || (unitVal > 0 ? unitVal * (1 + igvRate) : 0);
    const igvAmt = unitVal * igvRate * qty;
    const total = isFreeIgvType(itemIgvType) ? 0 : unitVal * qty + igvAmt;

    const newItem = {
      product_id: prod.id,
      internal_code: prod.internal_code,
      description: prod.description,
      unit_code: prod.unit_code,
      quantity: qty,
      unit_value: unitVal,
      unit_price: unitPrice,
      igv_type: itemIgvType,
      igv_amount: igvAmt,
      total: total,
    };

    const newItems = [...items, newItem];
    setItems(newItems);
    syncDetractionFromItems(newItems);
  };

  // Agregar fila libre
  const handleAddBlankItem = () => {
    const newItems = [
      ...items,
      {
        internal_code: "",
        description: "",
        unit_code: "TNE",
        quantity: 1,
        unit_value: 0,
        unit_price: 0,
        igv_type: "10",
        igv_amount: 0,
        total: 0,
      },
    ];
    setItems(newItems);
  };

  // Actualizar ítem (soporta modificar tanto unit_value como unit_price e igv_type y sincronizarlos)
  const handleItemChange = (index: number, field: string, val: any) => {
    const updated = [...items];
    const item = { ...updated[index], [field]: val };
    const igvRate = getIgvRate(item.igv_type);
    const isFree = isFreeIgvType(item.igv_type);

    if (field === "unit_value" || field === "igv_type") {
      const q = Number(item.quantity) || 0;
      const v = Number(item.unit_value) || 0;
      item.unit_value = v;
      item.unit_price = v * (1 + igvRate);
      item.igv_amount = v * igvRate * q;
      item.total = isFree ? 0 : v * q + item.igv_amount;
    } else if (field === "unit_price") {
      const q = Number(item.quantity) || 0;
      const p = Number(val) || 0;
      item.unit_price = p;
      item.unit_value = p / (1 + igvRate);
      item.igv_amount = item.unit_value * igvRate * q;
      item.total = isFree ? 0 : p * q;
    } else if (field === "quantity") {
      const q = Number(val) || 0;
      const v = Number(item.unit_value) || 0;
      const base = v * q;
      item.igv_amount = base * igvRate;
      item.total = isFree ? 0 : base + item.igv_amount;
    }

    updated[index] = item;
    setItems(updated);
    if (field === "description") {
      syncDetractionFromItems(updated);
    }
  };

  const handleRemoveItem = (index: number) => {
    const newItems = items.filter((_, i) => i !== index);
    setItems(newItems);
    syncDetractionFromItems(newItems);
  };

  // Seleccionar anticipo registrado en el sistema
  const handleSelectAvailableAdvance = (adv: any) => {
    if (appliedAdvances.some((a) => a.advance_document_id === adv.id)) {
      notifications.show({
        title: "Anticipo ya agregado",
        message: `El anticipo ${adv.series}-${adv.correlative} ya está en la lista de aplicación`,
        color: "orange",
      });
      return;
    }
    const maxBalance = Number(adv.balance) || 0;
    const currentGrossTotal = items.reduce(
      (acc, it) => acc + (Number(it.total) || 0),
      0,
    );
    const alreadyApplied = appliedAdvances.reduce(
      (acc, a) => acc + (Number(a.amount) || 0),
      0,
    );
    const remainingForInvoice = Math.max(
      0,
      Number((currentGrossTotal - alreadyApplied).toFixed(2)),
    );
    const defaultApplyAmount =
      currentGrossTotal > 0
        ? Math.min(maxBalance, remainingForInvoice)
        : maxBalance;

    setHasDetraction(false);
    setAppliedAdvances([
      ...appliedAdvances,
      {
        advance_document_id: adv.id,
        type_code: adv.type_code || (typeCode === "01" ? "01" : "03"),
        series: adv.series,
        correlative: String(adv.correlative),
        issue_date: adv.issue_date || issueDate,
        description:
          adv.description || `Anticipo ${adv.series}-${adv.correlative}`,
        amount: Number(defaultApplyAmount.toFixed(2)),
        max_balance: maxBalance,
        original_amount: Number(adv.original_amount) || maxBalance,
        applied_amount: Number(adv.applied_amount) || 0,
      },
    ]);
  };

  // Agregar fila manual de anticipo (para facturas emitidas antes del sistema)
  const handleAddManualAdvance = () => {
    setAppliedAdvances([
      ...appliedAdvances,
      {
        advance_document_id: null,
        type_code: typeCode === "01" ? "01" : "03",
        series: typeCode === "01" ? "F001" : "B001",
        correlative: "",
        issue_date: issueDate,
        description: "Pago Anticipado",
        amount: 0,
      },
    ]);
  };

  const handleAdvanceChange = (index: number, field: string, val: any) => {
    const updated = [...appliedAdvances];
    const row = { ...updated[index], [field]: val };
    if (field === "amount" && row.max_balance !== undefined) {
      const numericVal = Number(val) || 0;
      if (numericVal > row.max_balance) {
        row.amount = row.max_balance;
        notifications.show({
          title: "Tope de saldo disponible",
          message: `No puede aplicar un monto superior al saldo pendiente (${formatNumber(row.max_balance)})`,
          color: "orange",
        });
      }
    }
    updated[index] = row;
    setAppliedAdvances(updated);
  };

  const handleRemoveAdvance = (index: number) => {
    setAppliedAdvances(appliedAdvances.filter((_, i) => i !== index));
  };

  // Cálculos de Totales y Anticipos alineados con _deduct_advances_proportionally de hania-api
  const itemTotalsBreakdown = items.reduce(
    (acc, it) => {
      const base = (Number(it.unit_value) || 0) * (Number(it.quantity) || 0);
      const t = String(it.igv_type || "10").trim();
      if (isFreeIgvType(t)) {
        acc.free += base;
      } else if (t === "20") {
        acc.exonerated += base;
      } else if (t === "30") {
        acc.unaffected += base;
      } else if (t === "40") {
        acc.exportation += base;
      } else {
        acc.taxable += base;
        acc.igv += base * 0.18;
      }
      return acc;
    },
    {
      taxable: 0,
      exonerated: 0,
      unaffected: 0,
      exportation: 0,
      free: 0,
      igv: 0,
    },
  );
  const grossSubtotal =
    itemTotalsBreakdown.taxable +
    itemTotalsBreakdown.exonerated +
    itemTotalsBreakdown.unaffected +
    itemTotalsBreakdown.exportation;
  const grossIgv = itemTotalsBreakdown.igv;
  const grossTotal = q2(grossSubtotal + grossIgv);
  const totalPrepayments =
    hasPrepayments && !isAdvance
      ? appliedAdvances.reduce((acc, a) => acc + (Number(a.amount) || 0), 0)
      : 0;

  const advanceTotals = (() => {
    const rawTaxable = itemTotalsBreakdown.taxable;
    const rawExo = itemTotalsBreakdown.exonerated;
    const rawUnaff = itemTotalsBreakdown.unaffected;
    const rawExp = itemTotalsBreakdown.exportation;
    const rawIgv = itemTotalsBreakdown.igv;

    if (totalPrepayments <= 0) {
      return {
        taxable: q2(rawTaxable),
        exonerated: q2(rawExo),
        unaffected: q2(rawUnaff),
        exportation: q2(rawExp),
        igv: q2(rawIgv),
        total: grossTotal,
        advancesBase: 0,
      };
    }

    const advTotalSum = Math.min(totalPrepayments, grossTotal);
    const taxableGross = rawTaxable + rawIgv;
    const nonTaxableTotal = rawExo + rawUnaff + rawExp;

    let taxableAdvGross = 0;
    let nonTaxableAdv = 0;

    if (nonTaxableTotal <= 0 && taxableGross > 0) {
      taxableAdvGross = advTotalSum;
    } else if (taxableGross <= 0 && nonTaxableTotal > 0) {
      nonTaxableAdv = advTotalSum;
    } else if (grossTotal > 0) {
      taxableAdvGross = q2((advTotalSum * taxableGross) / grossTotal);
      if (taxableAdvGross > taxableGross) {
        taxableAdvGross = taxableGross;
      }
      nonTaxableAdv = advTotalSum - taxableAdvGross;
      if (nonTaxableAdv > nonTaxableTotal) {
        const excess = nonTaxableAdv - nonTaxableTotal;
        nonTaxableAdv = nonTaxableTotal;
        taxableAdvGross = Math.min(taxableGross, taxableAdvGross + excess);
      }
    }

    const advTaxableBase = taxableAdvGross > 0 ? taxableAdvGross / 1.18 : 0;
    const finalTaxable =
      taxableAdvGross > 0
        ? Math.max(0, q2(rawTaxable - advTaxableBase))
        : q2(rawTaxable);
    const finalIgv = taxableAdvGross > 0 ? q2(finalTaxable * 0.18) : q2(rawIgv);

    let finalExo = q2(rawExo);
    let finalUnaff = q2(rawUnaff);
    let finalExp = q2(rawExp);

    if (nonTaxableAdv > 0 && nonTaxableTotal > 0) {
      let exoShare = Math.min(
        rawExo,
        q2((nonTaxableAdv * rawExo) / nonTaxableTotal),
      );
      let unaffShare = Math.min(
        rawUnaff,
        q2((nonTaxableAdv * rawUnaff) / nonTaxableTotal),
      );
      let expShare = Math.min(rawExp, nonTaxableAdv - exoShare - unaffShare);
      let remaining = nonTaxableAdv - exoShare - unaffShare - expShare;
      if (remaining > 0) {
        if (rawExo - exoShare > 0 && remaining > 0) {
          const take = Math.min(rawExo - exoShare, remaining);
          exoShare += take;
          remaining -= take;
        }
        if (rawUnaff - unaffShare > 0 && remaining > 0) {
          const take = Math.min(rawUnaff - unaffShare, remaining);
          unaffShare += take;
          remaining -= take;
        }
        if (rawExp - expShare > 0 && remaining > 0) {
          const take = Math.min(rawExp - expShare, remaining);
          expShare += take;
          remaining -= take;
        }
      }
      finalExo = Math.max(0, q2(rawExo - exoShare));
      finalUnaff = Math.max(0, q2(rawUnaff - unaffShare));
      finalExp = Math.max(0, q2(rawExp - expShare));
    }

    const finalTotal = q2(
      finalTaxable + finalExo + finalUnaff + finalExp + finalIgv,
    );
    return {
      taxable: finalTaxable,
      exonerated: finalExo,
      unaffected: finalUnaff,
      exportation: finalExp,
      igv: finalIgv,
      total: finalTotal,
      advancesBase: advTaxableBase + nonTaxableAdv,
    };
  })();

  const advancesBase = advanceTotals.advancesBase;
  const taxableSubtotal = advanceTotals.taxable;
  const totalIgv = advanceTotals.igv;
  const total = advanceTotals.total;

  // La detracción en Soles (PEN) siempre se redondea a enteros (sin importar si la factura es en PEN o USD)
  const rawDetraction = hasDetraction ? total * (detractionPercent / 100) : 0;
  const detractionAmount = hasDetraction
    ? currency === "PEN"
      ? Math.round(rawDetraction)
      : rawDetraction
    : 0;
  const detractionAmountPen = hasDetraction
    ? currency === "PEN"
      ? Math.round(rawDetraction)
      : Math.round(rawDetraction * (Number(exchangeRate) || 0))
    : 0;
  const netToPay = Math.max(0, total - detractionAmount);

  // Emisión final
  const handleEmit = async () => {
    if (!activeCompany) return;
    if (!clientDocNumber || !clientName) {
      notifications.show({
        title: "Faltan datos",
        message: "Complete los datos del cliente",
        color: "red",
      });
      return;
    }
    // Validación de cliente según tipo de comprobante
    if (typeCode === "01") {
      const cleanRuc = clientDocNumber.trim();
      if (clientDocType !== "6" || !/^(10|15|17|20)\d{9}$/.test(cleanRuc)) {
        notifications.show({
          title: "RUC Inválido para Factura",
          message:
            "Para emitir una Factura Electrónica (01), el cliente debe tener RUC de 11 dígitos iniciando en 10, 15, 17 o 20.",
          color: "red",
        });
        return;
      }
    }
    if (items.length === 0) {
      notifications.show({
        title: "Faltan ítems",
        message: "Debe agregar al menos un producto o servicio",
        color: "red",
      });
      return;
    }
    if (hasDetraction) {
      if (!detractionAccount.trim()) {
        notifications.show({
          title: "Falta Cuenta Banco de la Nación",
          message:
            "Debe ingresar el número de cuenta de detracciones del Banco de la Nación",
          color: "red",
        });
        return;
      }
      if (detractionPercent <= 0) {
        notifications.show({
          title: "Porcentaje de detracción inválido",
          message: "El porcentaje de detracción debe ser mayor a 0%",
          color: "red",
        });
        return;
      }
    }

    if (hasPrepayments && !isAdvance && appliedAdvances.length > 0) {
      for (const adv of appliedAdvances) {
        if (
          adv.max_balance !== undefined &&
          Number(adv.amount) > adv.max_balance
        ) {
          notifications.show({
            title: "Saldo de anticipo excedido",
            message: `El monto aplicado a ${adv.series}-${adv.correlative} supera su saldo disponible (${formatNumber(adv.max_balance)})`,
            color: "red",
          });
          return;
        }
      }
      if (totalPrepayments > grossTotal + 0.01) {
        notifications.show({
          title: "Anticipo superior a la factura",
          message:
            "El total de anticipos aplicados no puede superar el importe bruto del comprobante",
          color: "red",
        });
        return;
      }
    }

    const pdfTab = window.open("", "_blank");
    if (pdfTab) {
      pdfTab.document.write(
        "<html><head><title>Generando Comprobante PDF...</title></head><body style='font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#0f172a;'><div><h3 style='margin-bottom:8px;'>Generando representación impresa PDF...</h3><p style='color:#64748b;font-size:14px;'>Registrando comprobante y cargando documento...</p></div></body></html>",
      );
    }

    setIsSubmitting(true);
    try {
      const effectivePaymentMethod =
        typeCode === "03" || netToPay <= 0 ? "contado" : paymentMethod;
      const effectiveHasDetraction = typeCode === "03" ? false : hasDetraction;

      // Determinar tipo de operación SUNAT (1001 si tiene detracción)
      let resolvedOpType = "0101";
      if (effectiveHasDetraction && detractionAmount > 0) {
        resolvedOpType = "1001";
      }

      const payload: any = {
        company_id: activeCompany.id,
        is_test_mode: isTestMode,
        type_code: typeCode,
        operation_type: resolvedOpType,
        series: series,
        issue_date: issueDate,
        due_date:
          effectivePaymentMethod === "credito" ? creditDueDate : undefined,
        currency: currency,
        exchange_rate:
          currency === "USD" ? Number(exchangeRate) || undefined : undefined,
        payment_method: effectivePaymentMethod,
        is_advance: isAdvance,
        purchase_order: purchaseOrder.trim() || undefined,
        observations: observations.trim() || undefined,
        pie_pagina:
          companyBankAccounts.length > 0
            ? {
                cuentas_bancarias: companyBankAccounts
                  .filter((b: any) => selectedBankAccountIds.includes(b.id))
                  .map((b: any) => ({
                    banco: b.bank?.name || "Banco",
                    codigo: b.bank?.code || "",
                    logo: b.bank?.logo || "",
                    numero_cuenta: b.account_number,
                    cci: b.cci_number || "",
                    moneda: b.currency,
                  })),
              }
            : undefined,
        client: {
          doc_type: clientDocType,
          doc_number: clientDocNumber.trim(),
          name: clientName.trim(),
          address: clientAddress.trim() || undefined,
          email: clientEmail.trim() || undefined,
        },
        seller_name:
          sellers.find((s) => s.id.toString() === selectedSellerId)
            ?.full_name || undefined,
        employee_id: selectedSellerId ? Number(selectedSellerId) : undefined,
        items: items.map((it) => {
          const baseDesc = String(it.description || "").trim();
          const finalDesc =
            isAdvance && !baseDesc.includes(ADVANCE_DESCRIPTION_SUFFIX)
              ? `${baseDesc} ${ADVANCE_DESCRIPTION_SUFFIX}`.trim()
              : baseDesc;
          return {
            internal_code: it.internal_code
              ? it.internal_code.trim()
              : undefined,
            description: finalDesc,
            unit_code: it.unit_code,
            quantity: Number(it.quantity),
            unit_value: Number(it.unit_value),
            unit_price: Number(it.unit_price),
            igv_type: it.igv_type,
            igv_amount: Number(it.igv_amount),
            total: Number(it.total),
          };
        }),
      };

      if (effectivePaymentMethod === "credito" && netToPay > 0) {
        const totalCreditAmount = Number(
          (effectiveHasDetraction ? netToPay : total).toFixed(2),
        );
        const count = Math.max(
          1,
          Math.floor(Number(creditInstallmentsCount) || 1),
        );
        const baseAmount = Math.floor((totalCreditAmount / count) * 100) / 100;
        const installmentsList = [];
        let allocated = 0;
        for (let i = 1; i <= count; i++) {
          const isLast = i === count;
          const cuotaAmount = isLast
            ? Number((totalCreditAmount - allocated).toFixed(2))
            : baseAmount;
          allocated = Number((allocated + cuotaAmount).toFixed(2));
          const installmentDueDate =
            i === 1
              ? creditDueDate
              : creditInstallmentDates[i - 1] ||
                addDaysIso(creditDueDate, (i - 1) * 30);
          installmentsList.push({
            number: i,
            due_date: installmentDueDate,
            amount: cuotaAmount,
          });
        }
        payload.installments = installmentsList;
      }

      if (effectiveHasDetraction && detractionAmountPen > 0) {
        payload.detraction = {
          payment_method_code: detractionPaymentMethod || "003",
          bank_account: detractionAccount,
          service_code: detractionCode,
          percent: detractionPercent,
          amount: Number(detractionAmountPen.toFixed(2)),
          ...(currency === "USD"
            ? {
                amount_usd: Number(detractionAmount.toFixed(2)),
                exchange_rate: Number(exchangeRate),
              }
            : {}),
        };
      }

      if (hasPrepayments && !isAdvance && appliedAdvances.length > 0) {
        const validAdvances = appliedAdvances
          .filter(
            (a) =>
              a.series.trim() && a.correlative.trim() && Number(a.amount) > 0,
          )
          .map((a) => ({
            advance_document_id: a.advance_document_id || null,
            type_code: a.type_code || (typeCode === "01" ? "01" : "03"),
            series: a.series.trim().toUpperCase(),
            correlative: a.correlative.trim(),
            issue_date: a.issue_date || issueDate,
            description:
              a.description || `Anticipo ${a.series}-${a.correlative}`,
            amount: Number(Number(a.amount).toFixed(2)),
          }));
        if (validAdvances.length > 0) {
          payload.applied_advances = validAdvances;
          payload.prepayments = validAdvances.map((a) => ({
            type_code: a.type_code === "01" ? "02" : "03",
            number: `${a.series}-${a.correlative}`,
            total: a.amount,
          }));
        }
      }

      const res = await apiRequest("/documents", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      playSunatSound("accepted");
      notifications.show({
        title: isTestMode ? "Comprobante Simulado" : "Comprobante Emitido",
        message: `${res.series}-${res.correlative} generado exitosamente. El PDF ya está listo para imprimir.`,
        color: "teal",
      });

      if (res.pdf_url) {
        if (pdfTab) {
          pdfTab.location.href = res.pdf_url;
        } else {
          window.open(res.pdf_url, "_blank", "noopener,noreferrer");
        }
      } else if (pdfTab) {
        pdfTab.close();
      }

      setHasUnsavedChanges(false);
      setConfirmOpened(false);
      navigate("/comprobantes");
    } catch (err: any) {
      if (pdfTab) {
        pdfTab.close();
      }
      playSunatSound("error");
      notifications.show({
        title: "Error al emitir",
        message: err.message || "Ocurrió un error al procesar el comprobante",
        color: "red",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box>
      <Group wrap="wrap" mb="xs">
        <Button
          size="xs"
          variant="subtle"
          leftSection={<ArrowLeft size={16} />}
          onClick={() => {
            confirmLeaveIfDirty(() => navigate("/comprobantes"));
          }}
        >
          Volver al Historial
        </Button>
        <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
          Emitir {typeCode === "01" ? "Factura Electrónica" : "Boleta de Venta"}
        </Title>
      </Group>

      {/* Tarjeta 1: Datos Generales */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mb="sm"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
          <Title order={5} style={{ color: "#0F172A" }}>
            1. Datos del Comprobante
          </Title>
          <Switch
            checked={isAdvance}
            onChange={(e) => {
              const checked = e.currentTarget.checked;
              setIsAdvance(checked);
              if (checked) {
                setHasPrepayments(false);
                setPaymentMethod("contado");
                if (
                  items.length > 0 &&
                  !items[0].description.includes("Pago Anticipado")
                ) {
                  const updated = [...items];
                  updated[0] = {
                    ...updated[0],
                    description: updated[0].description
                      ? `${updated[0].description} ****Pago Anticipado***`
                      : "MINERAL CHANCADO Y MOLIDO DE PLATA ****Pago Anticipado***",
                  };
                  setItems(updated);
                }
              } else if (
                items.length > 0 &&
                items[0].description.includes("Pago Anticipado")
              ) {
                const updated = [...items];
                updated[0] = {
                  ...updated[0],
                  description: updated[0].description
                    .replace(/\s*\*+Pago Anticipado\*+/gi, "")
                    .trim(),
                };
                setItems(updated);
              }
            }}
            label="Emitir como Pago Anticipado"
            color="teal"
            size="xs"
          />
        </Group>
        <Grid gap="sm">
          <Grid.Col span={{ base: 12, sm: 6, md: 4, lg: 3, xl: 1.2 }}>
            <Select
              size="xs"
              label="Tipo de Comprobante"
              value={typeCode}
              onChange={(val) => val && setTypeCode(val)}
              data={[
                { value: "01", label: "Factura Electrónica" },
                { value: "03", label: "Boleta de Venta" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 6, md: 4, lg: 2, xl: 1 }}>
            <Select
              size="xs"
              label="Serie"
              value={series}
              onChange={(val) => val && setSeries(val.toUpperCase())}
              data={
                availableSeries.length > 0
                  ? availableSeries.map((s) => ({
                      value: s.series,
                      label: `${s.series}`,
                    }))
                  : [
                      {
                        value: typeCode === "01" ? "F001" : "B001",
                        label: typeCode === "01" ? "F001" : "B001",
                      },
                    ]
              }
              allowDeselect={false}
            />
            {nextCorrelativePreview && (
              <Text size="xs" c="teal.7" fw={700} mt={2}>
                Próx: {nextCorrelativePreview}
              </Text>
            )}
          </Grid.Col>
          <Grid.Col
            span={{
              base: 6,
              sm: 6,
              md: 4,
              lg: currency === "USD" ? 2.5 : 3,
              xl: 1,
            }}
          >
            <Select
              size="xs"
              label="Moneda"
              value={currency}
              onChange={(val) => val && setCurrency(val)}
              data={[
                { value: "USD", label: "Dólares (USD)" },
                { value: "PEN", label: "Soles (PEN)" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          {currency === "USD" && (
            <Grid.Col span={{ base: 6, sm: 6, md: 3, lg: 2, xl: 1 }}>
              <NumberInput
                size="xs"
                label={loadingExchangeRate ? "TC (cargando...)" : "TC Venta"}
                value={exchangeRate}
                onChange={(val) => setExchangeRate(Number(val) || 0)}
                min={0.001}
                step={0.001}
                disabled={loadingExchangeRate}
              />
            </Grid.Col>
          )}
          <Grid.Col
            span={{
              base: currency === "USD" ? 6 : 12,
              sm: 6,
              md: 4,
              lg: currency === "USD" ? 2.5 : 4,
              xl: currency === "USD" ? 1 : 1.2,
            }}
          >
            <TextInput
              size="xs"
              label="Fecha de Emisión"
              type="date"
              value={issueDate}
              onChange={(e) =>
                setIssueDate(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>
          <Grid.Col
            span={{
              base: 12,
              sm: 6,
              md: currency === "USD" ? 5 : 4,
              lg: 4,
              xl: currency === "USD" ? 1 : 1.3,
            }}
          >
            <Select
              size="xs"
              label="Condición de Pago"
              value={
                typeCode === "03" || netToPay <= 0 ? "contado" : paymentMethod
              }
              onChange={(val) => {
                if (typeCode === "03" || netToPay <= 0) {
                  setPaymentMethod("contado");
                  return;
                }
                if (val) setPaymentMethod(val);
              }}
              data={[
                {
                  value: "credito",
                  label: "Al Crédito",
                  disabled: typeCode === "03" || netToPay <= 0,
                },
                { value: "contado", label: "Al Contado" },
              ]}
              disabled={typeCode === "03" || netToPay <= 0}
              description={
                typeCode === "03"
                  ? "Norma SUNAT: las Boletas de Venta (03) solo se emiten al contado."
                  : netToPay <= 0
                    ? "El neto pendiente es 0.00 (no admite cuotas al crédito)."
                    : undefined
              }
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col
            span={{
              base: 6,
              sm: 6,
              md: currency === "USD" ? 6 : 4,
              lg: 4,
              xl: currency === "USD" ? 1.2 : 1.5,
            }}
          >
            <TextInput
              size="xs"
              label="Orden de Compra (opc.)"
              placeholder="Ej. OC-2026-001 (opcional)"
              maxLength={50}
              value={purchaseOrder.toUpperCase()}
              onChange={(e) =>
                setPurchaseOrder(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>
          <Grid.Col
            span={{
              base: 6,
              sm: 6,
              md: currency === "USD" ? 6 : 12,
              lg: 4,
              xl: currency === "USD" ? 2 : 2.2,
            }}
          >
            <Select
              size="xs"
              label="Responsable"
              placeholder="Asignar responsable"
              clearable
              data={sellers.map((s) => ({
                value: s.id.toString(),
                label: s.full_name,
              }))}
              value={selectedSellerId}
              onChange={setSelectedSellerId}
            />
          </Grid.Col>
          {typeCode !== "03" && paymentMethod === "credito" && netToPay > 0 && (
            <Grid.Col span={2.2}>
              <Group gap="md" wrap="wrap" align="flex-end">
                <TextInput
                  label={
                    creditInstallmentsCount > 1
                      ? "Vencimiento Cuota 1"
                      : "Fecha de Vencimiento"
                  }
                  type="date"
                  size="xs"
                  value={creditDueDate}
                  onChange={(e) =>
                    setCreditDueDate(e.currentTarget.value.toUpperCase())
                  }
                />
                <NumberInput
                  label="N° de Cuotas"
                  size="xs"
                  min={1}
                  max={60}
                  allowDecimal={false}
                  value={creditInstallmentsCount}
                  onChange={(val) =>
                    setCreditInstallmentsCount(Math.max(1, Number(val) || 1))
                  }
                  w={110}
                />
                <Text size="xs" c="dimmed" mt={-14}>
                  Monto neto pendiente:{" "}
                  <b>
                    {currency === "PEN" ? "S/" : "$"}{" "}
                    {hasDetraction
                      ? formatNumber(netToPay)
                      : formatNumber(total)}
                  </b>
                  {creditInstallmentsCount > 1
                    ? ` (${creditInstallmentsCount} cuotas)`
                    : ""}
                </Text>
              </Group>
              {creditInstallmentsCount > 1 && (
                <Group gap="xs" wrap="wrap" mt="xs">
                  {Array.from({ length: creditInstallmentsCount }, (_, idx) => (
                    <TextInput
                      key={idx}
                      label={`Cuota ${idx + 1}`}
                      type="date"
                      size="xs"
                      value={
                        idx === 0
                          ? creditDueDate
                          : creditInstallmentDates[idx] ||
                            addDaysIso(creditDueDate, idx * 30)
                      }
                      onChange={(e) => {
                        const nextVal = e.currentTarget.value;
                        if (idx === 0) {
                          setCreditDueDate(nextVal);
                        } else {
                          setCreditInstallmentDates((prev) => {
                            const next = [...prev];
                            next[idx] = nextVal;
                            return next;
                          });
                        }
                      }}
                      w={145}
                    />
                  ))}
                </Group>
              )}
            </Grid.Col>
          )}
        </Grid>
        {/* 
        {isAdvance && (
          <Alert color="teal" variant="light" mt="sm" p="xs">
            <Text size="xs">
              <b>Factura de Pago Anticipado:</b> Este comprobante quedará registrado con un{" "}
              <b>saldo de anticipo disponible de {currency === "PEN" ? "S/" : "$"} {formatNumber(total)}</b>{" "}
              para poder ser deducido total o parcialmente en las facturas posteriores de liquidación del cliente.
            </Text>
          </Alert>
        )} */}
      </Paper>

      {/* Tarjeta 2: Cliente */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mb="sm"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
          <Title order={5} style={{ color: "#0F172A" }}>
            2. Datos del Cliente
          </Title>
          <Group wrap="wrap" gap="xs">
            {catalogClients.length > 0 && (
              <Select
                placeholder="Seleccionar cliente..."
                size="xs"
                clearable
                searchable
                data={catalogClients.map((c) => ({
                  value: c.id.toString(),
                  label: `${c.doc_number} - ${c.name}`,
                }))}
                value={selectedClientId}
                onChange={handleSelectClient}
                w={{ base: "100%", sm: 280 }}
              />
            )}
            <Button
              size="xs"
              variant="light"
              color="blue"
              leftSection={<Plus size={14} />}
              onClick={() => setQuickClientModal(true)}
            >
              Nuevo Cliente
            </Button>
          </Group>
        </Group>
        <Grid gap="sm">
          <Grid.Col
            span={{
              base: 12,
              sm: 5,
              md: 3,
              lg: 2,
              xl: clientEstablishments.length > 0 ? 2 : 1.5,
            }}
          >
            <Select
              size="xs"
              label="Tipo Documento"
              value={clientDocType}
              onChange={(val) => val && setClientDocType(val)}
              data={[
                { value: "6", label: "RUC (Empresa)" },
                { value: "1", label: "DNI (Persona Natural)" },
                { value: "4", label: "Carnet de Extranjería" },
                { value: "0", label: "Sin Documento" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>

          <Grid.Col
            span={{
              base: 12,
              sm: 7,
              md: 3.5,
              lg: 2.5,
              xl: clientEstablishments.length > 0 ? 2.5 : 1.5,
            }}
          >
            <TextInput
              size="xs"
              label="Número de Documento"
              placeholder={
                clientDocType === "6" ? "Ej. 20100070970" : "Ej. 45892314"
              }
              value={clientDocNumber}
              onChange={(e) => {
                const val = e.currentTarget.value.toUpperCase();
                setClientDocNumber(val);
                syncObservationForClient(val);
              }}
              rightSection={
                <Tooltip label="Consultar en Padrón SUNAT / RENIEC">
                  <ActionIcon
                    variant="filled"
                    color="amber"
                    onClick={handleLookupClient}
                    loading={isSearchingClient}
                    size="xs"
                    style={{ backgroundColor: "#D97706" }}
                  >
                    <Search size={14} />
                  </ActionIcon>
                </Tooltip>
              }
            />
          </Grid.Col>

          <Grid.Col
            span={{
              base: 12,
              sm: 12,
              md: 5.5,
              lg: 7.5,
              xl: clientEstablishments.length > 0 ? 7.5 : 3.5,
            }}
          >
            <TextInput
              size="xs"
              label="Razón Social o Nombre Completo"
              placeholder="Nombre del cliente"
              value={clientName}
              onChange={(e) =>
                setClientName(e.currentTarget.value.toUpperCase())
              }
              required
            />
          </Grid.Col>

          <Grid.Col
            span={{
              base: 12,
              sm: clientEstablishments.length > 0 ? 12 : 7,
              md: clientEstablishments.length > 0 ? 5 : 7,
              lg: clientEstablishments.length > 0 ? 5 : 8,
              xl: clientEstablishments.length > 0 ? 5 : 3.5,
            }}
          >
            <TextInput
              size="xs"
              label="Dirección Fiscal"
              placeholder="Dirección del cliente"
              value={clientAddress}
              onChange={(e) =>
                setClientAddress(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>

          {clientEstablishments.length > 0 && (
            <Grid.Col span={{ base: 12, sm: 6, md: 3.5, lg: 3.5, xl: 3.5 }}>
              <Select
                size="xs"
                label="Establecimiento Registrado"
                placeholder="Elegir sede..."
                data={clientEstablishments.map((est) => ({
                  value: String(est.id),
                  label: `${est.description || est.code || "Sede"} - ${est.address}`,
                }))}
                onChange={(val) => {
                  const found = clientEstablishments.find(
                    (e) => String(e.id) === val,
                  );
                  if (found) setClientAddress(found.address);
                }}
              />
            </Grid.Col>
          )}

          <Grid.Col
            span={{
              base: 12,
              sm: clientEstablishments.length > 0 ? 6 : 5,
              md: clientEstablishments.length > 0 ? 3.5 : 5,
              lg: clientEstablishments.length > 0 ? 3.5 : 4,
              xl: clientEstablishments.length > 0 ? 3.5 : 2,
            }}
          >
            <TextInput
              size="xs"
              label="Correo Electrónico"
              placeholder="facturacion@cliente.com"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.currentTarget.value)}
            />
          </Grid.Col>
        </Grid>
      </Paper>

      {/* Tarjeta 3: Ítems del comprobante */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mb="sm"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
          <div>
            <Title order={5} style={{ color: "#0F172A" }}>
              3. Detalle de Bienes y Servicios
            </Title>
          </div>
          <Group wrap="wrap" gap="xs">
            {catalogProducts.length > 0 && (
              <Select
                placeholder="Catálogo de productos..."
                size="xs"
                searchable
                clearable
                data={catalogProducts.map((p) => ({
                  value: p.id.toString(),
                  label: `${p.internal_code ? `[${p.internal_code}] ` : ""}${p.description} (${p.unit_code})`,
                }))}
                onChange={(val) => val && handleAddFromCatalog(val)}
                w={{ base: "100%", sm: 280 }}
              />
            )}
            <Button
              size="xs"
              variant="light"
              color="indigo"
              leftSection={<Plus size={14} />}
              onClick={() => setQuickProductModal(true)}
            >
              Nuevo Producto
            </Button>
            <Button
              size="xs"
              variant="light"
              color="amber"
              leftSection={<Plus size={14} />}
              onClick={handleAddBlankItem}
            >
              Fila Vacía
            </Button>
          </Group>
        </Group>

        <Table.ScrollContainer minWidth={820}>
          <Table verticalSpacing={4} striped withTableBorder withColumnBorders>
            <Table.Thead>
              <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                <Table.Th style={{ width: "11%" }}>Código (Opc.)</Table.Th>
                <Table.Th style={{ width: "29%" }}>
                  Descripción del Ítem
                </Table.Th>
                <Table.Th style={{ width: "11%" }}>Unidad</Table.Th>
                <Table.Th style={{ width: "16%" }}>Afect. IGV</Table.Th>
                <Table.Th style={{ width: "9%" }}>Cantidad</Table.Th>
                <Table.Th style={{ width: "10%" }}>Valor Unitario</Table.Th>
                <Table.Th style={{ width: "10%" }}>Subtotal</Table.Th>
                <Table.Th style={{ width: "4%" }}></Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((item, idx) => (
                <Table.Tr key={idx}>
                  <Table.Td>
                    <TextInput
                      size="xs"
                      value={item.internal_code || ""}
                      onChange={(e) =>
                        handleItemChange(
                          idx,
                          "internal_code",
                          e.currentTarget.value.toUpperCase(),
                        )
                      }
                      placeholder="Ej. E109-431"
                    />
                  </Table.Td>
                  <Table.Td>
                    <TextInput
                      size="xs"
                      value={item.description?.toUpperCase()}
                      onChange={(e) =>
                        handleItemChange(
                          idx,
                          "description",
                          e.currentTarget.value.toUpperCase(),
                        )
                      }
                      placeholder="Ej. Mineral de cobre sin procesar"
                    />
                  </Table.Td>
                  <Table.Td>
                    <Select
                      size="xs"
                      value={item.unit_code}
                      onChange={(val) =>
                        handleItemChange(idx, "unit_code", val)
                      }
                      data={[
                        { value: "TNE", label: "TNE (Toneladas)" },
                        { value: "KGM", label: "KGM (Kilos)" },
                        { value: "NIU", label: "NIU (Unidades)" },
                        { value: "ZZ", label: "ZZ (Servicios)" },
                      ]}
                      allowDeselect={false}
                    />
                  </Table.Td>
                  <Table.Td>
                    <Select
                      size="xs"
                      value={item.igv_type || "10"}
                      onChange={(val) =>
                        handleItemChange(idx, "igv_type", val || "10")
                      }
                      data={IGV_TYPE_OPTIONS}
                      allowDeselect={false}
                    />
                  </Table.Td>
                  <Table.Td>
                    <NumberInput
                      size="xs"
                      min={0.000001}
                      step={0.001}
                      value={item.quantity}
                      onChange={(val) => handleItemChange(idx, "quantity", val)}
                    />
                  </Table.Td>
                  <Table.Td>
                    <NumberInput
                      size="xs"
                      min={0}
                      placeholder="0.00"
                      value={item.unit_value}
                      onChange={(val) =>
                        handleItemChange(idx, "unit_value", val)
                      }
                    />
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs" fw={700}>
                      {currency === "PEN" ? "S/" : "$"}{" "}
                      {formatNumber(
                        (Number(item.quantity) || 0) *
                          (Number(item.unit_value) || 0),
                      )}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <ActionIcon
                      color="red"
                      variant="subtle"
                      size="xs"
                      onClick={() => handleRemoveItem(idx)}
                      disabled={items.length === 1}
                    >
                      <Trash2 size={14} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Paper>

      {/* Tarjeta 4: Anticipos Aplicados */}
      {!isAdvance && (
        <Paper
          withBorder
          p="sm"
          radius="md"
          mb="sm"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb={hasPrepayments ? "xs" : 0}>
            <Title order={5} style={{ color: "#0F172A" }}>
              4. Deducción de Anticipos Aplicados
            </Title>
            <Switch
              size="xs"
              checked={hasPrepayments}
              onChange={(e) => {
                const checked = e.currentTarget.checked;
                setHasPrepayments(checked);
                if (checked) {
                  setHasDetraction(false);
                }
              }}
              label="Deduce Anticipos"
              color="blue"
            />
          </Group>

          {hasPrepayments && (
            <Box mt="sm">
              {/* Lista de anticipos registrados con saldo para este cliente */}
              <Paper
                withBorder
                p="xs"
                radius="sm"
                mb="sm"
                style={{ backgroundColor: "#F8FAFC" }}
              >
                <Group justify="space-between" mb={6}>
                  <Text size="xs" fw={700} c="blue.9">
                    Anticipos disponibles para {clientName || "el cliente"} (
                    {clientDocNumber || "-"}):
                  </Text>
                  <Button
                    size="compact-xs"
                    variant="light"
                    color="gray"
                    leftSection={<Plus size={12} />}
                    onClick={handleAddManualAdvance}
                  >
                    Digitar anticipo previo al sistema
                  </Button>
                </Group>

                {loadingAdvances ? (
                  <Text size="xs" c="dimmed">
                    Buscando anticipos disponibles...
                  </Text>
                ) : availableClientAdvances.length === 0 ? (
                  <Text size="xs" c="dimmed">
                    No se encontraron anticipos con saldo pendiente registrados
                    en el sistema para este cliente. Puede usar el botón "+
                    Digitar anticipo previo al sistema" si fue emitido antes.
                  </Text>
                ) : (
                  <Table.ScrollContainer minWidth={680}>
                    <Table verticalSpacing={4} striped withTableBorder>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Comprobante</Table.Th>
                          <Table.Th>Fecha</Table.Th>
                          <Table.Th>Descripción / Ref.</Table.Th>
                          <Table.Th>Importe Original</Table.Th>
                          <Table.Th>Ya Aplicado</Table.Th>
                          <Table.Th>Saldo Disponible</Table.Th>
                          <Table.Th></Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {availableClientAdvances.map((adv) => {
                          const alreadySelected = appliedAdvances.some(
                            (a) => a.advance_document_id === adv.id,
                          );
                          return (
                            <Table.Tr key={adv.id}>
                              <Table.Td>
                                <Text size="xs" fw={700}>
                                  {adv.series}-{adv.correlative}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs">{adv.issue_date}</Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" lineClamp={1}>
                                  {adv.description}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs">
                                  {adv.currency === "PEN" ? "S/" : "$"}{" "}
                                  {formatNumber(adv.original_amount)}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" c="dimmed">
                                  {adv.currency === "PEN" ? "S/" : "$"}{" "}
                                  {formatNumber(adv.applied_amount)}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" fw={700} c="teal.8">
                                  {adv.currency === "PEN" ? "S/" : "$"}{" "}
                                  {formatNumber(adv.balance)}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <Button
                                  size="compact-xs"
                                  color="blue"
                                  variant={alreadySelected ? "light" : "filled"}
                                  disabled={alreadySelected}
                                  onClick={() =>
                                    handleSelectAvailableAdvance(adv)
                                  }
                                >
                                  {alreadySelected
                                    ? "Seleccionado"
                                    : "Aplicar Anticipo"}
                                </Button>
                              </Table.Td>
                            </Table.Tr>
                          );
                        })}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                )}
              </Paper>

              {appliedAdvances.length > 0 && (
                <>
                  <Table.ScrollContainer minWidth={740}>
                    <Table
                      verticalSpacing={4}
                      striped
                      withTableBorder
                      withColumnBorders
                    >
                      <Table.Thead>
                        <Table.Tr style={{ backgroundColor: "#F0F9FF" }}>
                          <Table.Th style={{ width: "16%" }}>Tipo</Table.Th>
                          <Table.Th style={{ width: "12%" }}>Serie</Table.Th>
                          <Table.Th style={{ width: "14%" }}>
                            Correlativo
                          </Table.Th>
                          <Table.Th style={{ width: "14%" }}>
                            Fecha Emisión
                          </Table.Th>
                          <Table.Th style={{ width: "20%" }}>
                            Descripción
                          </Table.Th>
                          <Table.Th style={{ width: "18%" }}>
                            Importe a Aplicar ({currency === "PEN" ? "S/" : "$"}
                            )
                          </Table.Th>
                          <Table.Th
                            style={{ width: "6%", textAlign: "center" }}
                          ></Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {appliedAdvances.map((adv, aIdx) => (
                          <Table.Tr key={aIdx}>
                            <Table.Td>
                              <Select
                                size="xs"
                                value={adv.type_code}
                                onChange={(val) =>
                                  handleAdvanceChange(
                                    aIdx,
                                    "type_code",
                                    val || "01",
                                  )
                                }
                                data={[
                                  { value: "01", label: "01 - Factura" },
                                  { value: "03", label: "03 - Boleta" },
                                ]}
                                disabled={Boolean(adv.advance_document_id)}
                                allowDeselect={false}
                              />
                            </Table.Td>
                            <Table.Td>
                              <TextInput
                                size="xs"
                                placeholder="F001"
                                value={adv.series}
                                disabled={Boolean(adv.advance_document_id)}
                                onChange={(e) =>
                                  handleAdvanceChange(
                                    aIdx,
                                    "series",
                                    e.currentTarget.value.toUpperCase(),
                                  )
                                }
                              />
                            </Table.Td>
                            <Table.Td>
                              <TextInput
                                size="xs"
                                placeholder="00000043"
                                value={adv.correlative}
                                disabled={Boolean(adv.advance_document_id)}
                                onChange={(e) =>
                                  handleAdvanceChange(
                                    aIdx,
                                    "correlative",
                                    e.currentTarget.value.toUpperCase(),
                                  )
                                }
                              />
                            </Table.Td>
                            <Table.Td>
                              <TextInput
                                size="xs"
                                type="date"
                                value={adv.issue_date}
                                disabled={Boolean(adv.advance_document_id)}
                                onChange={(e) =>
                                  handleAdvanceChange(
                                    aIdx,
                                    "issue_date",
                                    e.currentTarget.value.toUpperCase(),
                                  )
                                }
                              />
                            </Table.Td>
                            <Table.Td>
                              <TextInput
                                size="xs"
                                value={adv.description}
                                onChange={(e) =>
                                  handleAdvanceChange(
                                    aIdx,
                                    "description",
                                    e.currentTarget.value.toUpperCase(),
                                  )
                                }
                              />
                            </Table.Td>
                            <Table.Td>
                              <NumberInput
                                size="xs"
                                min={0.01}
                                max={adv.max_balance}
                                value={adv.amount}
                                onChange={(val) =>
                                  handleAdvanceChange(
                                    aIdx,
                                    "amount",
                                    Number(val) || 0,
                                  )
                                }
                              />
                              {adv.max_balance !== undefined && (
                                <Text size="10px" c="teal.8" mt={2}>
                                  Saldo máx: {formatNumber(adv.max_balance)}
                                </Text>
                              )}
                            </Table.Td>
                            <Table.Td style={{ textAlign: "center" }}>
                              <ActionIcon
                                color="red"
                                variant="subtle"
                                size="xs"
                                onClick={() => handleRemoveAdvance(aIdx)}
                              >
                                <Trash2 size={14} />
                              </ActionIcon>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                  <Group justify="flex-end" mt="xs">
                    <Text size="xs" fw={700} c="blue.8">
                      Total Anticipos: {currency === "PEN" ? "S/" : "$"}{" "}
                      {formatNumber(totalPrepayments)} • Base Imponible
                      Deducida: {currency === "PEN" ? "S/" : "$"}{" "}
                      {formatNumber(advancesBase)}
                    </Text>
                  </Group>
                </>
              )}
            </Box>
          )}
        </Paper>
      )}

      {/* Tarjeta 5: Detracción Minera y Carbón */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mb="sm"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb={hasDetraction ? "xs" : 0}>
          <div>
            <Group gap="xs">
              <Title order={5} style={{ color: "#0F172A" }}>
                5. Régimen de Detracción
              </Title>
            </Group>
            {typeCode === "03" && (
              <Text size="xs" c="orange.8">
                Norma SUNAT: las Boletas de Venta (03) no están sujetas a
                detracción SPOT.
              </Text>
            )}
          </div>
          <Switch
            size="xs"
            checked={typeCode === "03" ? false : hasDetraction}
            disabled={
              typeCode === "03" || hasPrepayments || appliedAdvances.length > 0
            }
            onChange={(e) => {
              if (typeCode === "03") {
                setHasDetraction(false);
                return;
              }
              const checked = e.currentTarget.checked;
              setHasDetraction(checked);
              if (checked) {
                const targetCode = "034";
                setDetractionCode(targetCode);
                const svc = detractionServices.find(
                  (s) => s.code === targetCode,
                );
                if (svc) {
                  setDetractionPercent(
                    Number(svc.default_percent ?? svc.percent ?? 10),
                  );
                } else {
                  setDetractionPercent(10);
                }
              }
            }}
            label="Aplica Detracción"
            color="orange"
          />
        </Group>

        {hasDetraction && (
          <Box
            p="xs"
            style={{
              backgroundColor: "#FFFBEB",
              borderRadius: 8,
              border: "1px solid #FDE68A",
            }}
          >
            <Grid gap="sm" align="flex-end">
              <Grid.Col span={{ base: 12, sm: 6, md: 6, lg: 4.5, xl: 2.5 }}>
                <Select
                  size="xs"
                  label="Bien o Servicio (Código)"
                  value={detractionCode}
                  onChange={(val) => {
                    if (val) {
                      setDetractionCode(val);
                      const svc = detractionServices.find(
                        (s) => s.code === val,
                      );
                      if (svc) {
                        setDetractionPercent(
                          Number(svc.default_percent ?? svc.percent ?? 10),
                        );
                      } else if (val === "027") {
                        setDetractionPercent(4);
                      } else {
                        setDetractionPercent(10);
                      }
                    }
                  }}
                  data={
                    detractionServices.length > 0
                      ? detractionServices.map((s) => ({
                          value: s.code,
                          label: `${s.code} - ${s.name || s.description} (${s.default_percent || s.percent || 0}%)`,
                        }))
                      : [
                          {
                            value: "034",
                            label:
                              "034 - Minerales metálicos no auríferos (10%)",
                          },
                          {
                            value: "027",
                            label: "027 - Servicio de transporte de carga (4%)",
                          },
                        ]
                  }
                  searchable
                  allowDeselect={false}
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 6, md: 6, lg: 3, xl: 1.8 }}>
                <Select
                  size="xs"
                  label="Medio de Pago"
                  value={detractionPaymentMethod}
                  onChange={(val) => val && setDetractionPaymentMethod(val)}
                  data={[
                    { value: "003", label: "003 - Transferencia de fondo" },
                    { value: "001", label: "001 - Depósito" },
                  ]}
                  allowDeselect={false}
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 8, md: 8, lg: 3, xl: 2.2 }}>
                <Select
                  size="xs"
                  label="Cuenta Banco de la Nación"
                  placeholder="Seleccione cuenta BN..."
                  value={detractionAccount}
                  onChange={(val) => setDetractionAccount(val || "")}
                  data={availableBnAccounts.map((a: any) => ({
                    value: a.account_number,
                    label: `${a.account_number} (${a.alias || a.bank?.name || "Banco de la Nación"})`,
                  }))}
                  searchable
                  allowDeselect={false}
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 4, md: 4, lg: 1.5, xl: 1 }}>
                <NumberInput
                  size="xs"
                  label="Tasa (%)"
                  value={detractionPercent}
                  onChange={(val) => setDetractionPercent(Number(val))}
                  min={1}
                  max={30}
                />
              </Grid.Col>

              {/* Montos: siempre a la extrema derecha en cualquier fila */}
              <Grid.Col span={{ base: 12, xl: "content" }} ml={{ xl: "auto" }}>
                <Group justify="flex-end" gap="md" wrap="wrap">
                  {currency === "USD" ? (
                    <>
                      <Box style={{ textAlign: "right" }}>
                        <Text size="xs" c="dimmed" fw={600}>
                          Detracción (USD)
                        </Text>
                        <Text size="sm" fw={600} c="dark.6">
                          $ {formatNumber(detractionAmount)}
                        </Text>
                      </Box>
                      <Box
                        px="sm"
                        py={4}
                        style={{
                          textAlign: "right",
                          backgroundColor: "#FEF3C7",
                          border: "1.5px solid #D97706",
                          borderRadius: 8,
                        }}
                      >
                        <Text size="xs" fw={700} c="orange.9">
                          Detracción Soles (TC{" "}
                          {formatNumber(exchangeRate, 3, 3)})
                        </Text>
                        <Text
                          fw={900}
                          style={{ color: "#B45309", lineHeight: 1.15 }}
                        >
                          S/ {formatNumber(detractionAmountPen, 0)}
                        </Text>
                      </Box>
                    </>
                  ) : (
                    <Box style={{ textAlign: "right" }}>
                      <Text size="xs" fw={700} c="dimmed">
                        Detracción
                      </Text>
                      <Title order={4} style={{ color: "#B45309" }}>
                        S/ {formatNumber(detractionAmount, 0)}
                      </Title>
                    </Box>
                  )}
                </Group>
              </Grid.Col>
            </Grid>
          </Box>
        )}
      </Paper>

      {/* Tarjeta 6: Observaciones del Comprobante */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mb="sm"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
          <div>
            <Title order={5} style={{ color: "#0F172A" }}>
              6. Observaciones del Comprobante
            </Title>
            <Text size="xs" c="dimmed">
              Opcional. Para ZHAOUSUN TRADING S.A.C. (RUC {ZHAOUSUN_RUC}) se
              autocompleta el formato bancario y de liquidación.
            </Text>
          </div>
          {clientDocNumber.trim() === ZHAOUSUN_RUC && (
            <Button
              size="compact-xs"
              variant="subtle"
              color="gray"
              onClick={() => setObservations(DEFAULT_INVOICE_OBSERVATION)}
            >
              Restaurar formato por defecto
            </Button>
          )}
        </Group>
        <Textarea
          size="xs"
          rows={2}
          value={observations}
          onChange={(e) => setObservations(e.currentTarget.value.toUpperCase())}
          placeholder="Ingrese observaciones adicionales para el PDF y XML..."
        />

        {companyBankAccounts.length > 0 && (
          <Box mt="sm" pt="xs" style={{ borderTop: "1px solid #E2E8F0" }}>
            <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
              <Text size="xs" fw={700} c="dark.7">
                Cuentas Bancarias a mostrar en el PDF (
                {selectedBankAccountIds.length} de {companyBankAccounts.length})
              </Text>
              <Group gap="xs">
                <Button
                  size="compact-xs"
                  variant="subtle"
                  onClick={() =>
                    setSelectedBankAccountIds(
                      companyBankAccounts.map((b: any) => b.id),
                    )
                  }
                >
                  Seleccionar todas
                </Button>
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="gray"
                  onClick={() => setSelectedBankAccountIds([])}
                >
                  Ninguna
                </Button>
              </Group>
            </Group>
            <Group gap="md" wrap="wrap">
              {companyBankAccounts.map((acc: any) => {
                const isChecked = selectedBankAccountIds.includes(acc.id);
                return (
                  <Checkbox
                    key={acc.id}
                    size="xs"
                    color="teal"
                    checked={isChecked}
                    onChange={(e) => {
                      const checked = e.currentTarget.checked;
                      setSelectedBankAccountIds((prev) =>
                        checked
                          ? [...prev, acc.id]
                          : prev.filter((id) => id !== acc.id),
                      );
                    }}
                    label={`${acc.bank?.name || "Banco"} (${acc.currency} ${acc.is_detraction ? " - DETRACCIÓN" : ""}) — ${acc.account_number}${acc.alias ? ` (${acc.alias})` : ""}`}
                  />
                );
              })}
            </Group>
          </Box>
        )}
      </Paper>

      {/* Resumen de Totales y Botón de Emisión */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Grid justify="space-between" align="center">
          <Grid.Col span={{ base: 12, md: 6 }}>
            {isTestMode ? (
              <Alert
                icon={<AlertTriangle size={18} />}
                color="yellow"
                title="Modo de Prueba Activado"
              >
                Este comprobante será simulado sin valor fiscal para que
                compruebes el funcionamiento.
              </Alert>
            ) : (
              <Alert
                icon={<Info size={18} />}
                color="teal"
                title="Emisión con Impresión Inmediata"
              >
                El PDF estará disponible de inmediato para impresión mientras el
                sistema gestiona la validación ante SUNAT.
              </Alert>
            )}
          </Grid.Col>

          <Grid.Col span={{ base: 12, md: 5 }}>
            <Box style={{ textAlign: "right" }}>
              {hasPrepayments && totalPrepayments > 0 && (
                <>
                  <Group justify="flex-end" gap="xl" mb={4}>
                    <Text size="sm" c="dimmed">
                      Sub Total Ventas:
                    </Text>
                    <Text size="sm" fw={600} style={{ width: 120 }}>
                      {currency === "PEN" ? "S/" : "$"}{" "}
                      {formatNumber(grossSubtotal)}
                    </Text>
                  </Group>
                  <Group justify="flex-end" gap="xl" mb={4}>
                    <Text size="sm" c="blue.8">
                      Anticipos (Sin IGV):
                    </Text>
                    <Text size="sm" fw={600} c="blue.8" style={{ width: 120 }}>
                      - {currency === "PEN" ? "S/" : "$"}{" "}
                      {formatNumber(advancesBase)}
                    </Text>
                  </Group>
                </>
              )}
              <Group justify="flex-end" gap="xl" mb={4}>
                <Text size="sm" c="dimmed">
                  Op. Gravada:
                </Text>
                <Text size="sm" fw={600} style={{ width: 120 }}>
                  {currency === "PEN" ? "S/" : "$"}{" "}
                  {formatNumber(taxableSubtotal)}
                </Text>
              </Group>
              {advanceTotals.exonerated > 0 && (
                <Group justify="flex-end" gap="xl" mb={4}>
                  <Text size="sm" c="dimmed">
                    Op. Exonerada:
                  </Text>
                  <Text size="sm" fw={600} style={{ width: 120 }}>
                    {currency === "PEN" ? "S/" : "$"}{" "}
                    {formatNumber(advanceTotals.exonerated)}
                  </Text>
                </Group>
              )}
              {advanceTotals.unaffected > 0 && (
                <Group justify="flex-end" gap="xl" mb={4}>
                  <Text size="sm" c="dimmed">
                    Op. Inafecta:
                  </Text>
                  <Text size="sm" fw={600} style={{ width: 120 }}>
                    {currency === "PEN" ? "S/" : "$"}{" "}
                    {formatNumber(advanceTotals.unaffected)}
                  </Text>
                </Group>
              )}
              {advanceTotals.exportation > 0 && (
                <Group justify="flex-end" gap="xl" mb={4}>
                  <Text size="sm" c="dimmed">
                    Op. Exportación:
                  </Text>
                  <Text size="sm" fw={600} style={{ width: 120 }}>
                    {currency === "PEN" ? "S/" : "$"}{" "}
                    {formatNumber(advanceTotals.exportation)}
                  </Text>
                </Group>
              )}
              {itemTotalsBreakdown.free > 0 && (
                <Group justify="flex-end" gap="xl" mb={4}>
                  <Text size="sm" c="dimmed">
                    Op. Gratuita:
                  </Text>
                  <Text size="sm" fw={600} style={{ width: 120 }}>
                    {currency === "PEN" ? "S/" : "$"}{" "}
                    {formatNumber(itemTotalsBreakdown.free)}
                  </Text>
                </Group>
              )}
              <Group justify="flex-end" gap="xl" mb={4}>
                <Text size="sm" c="dimmed">
                  IGV (18%):
                </Text>
                <Text size="sm" fw={600} style={{ width: 120 }}>
                  {currency === "PEN" ? "S/" : "$"} {formatNumber(totalIgv)}
                </Text>
              </Group>
              <Divider my="xs" />
              <Group
                justify="flex-end"
                gap="xl"
                mb={hasDetraction ? "xs" : "md"}
              >
                <Title order={5}>IMPORTE TOTAL:</Title>
                <Title
                  order={5}
                  className="whitespace-nowrap"
                  style={{ color: "#D97706", width: 120 }}
                >
                  {currency === "PEN" ? "S/" : "$"} {formatNumber(total)}
                </Title>
              </Group>

              {hasDetraction && (
                <Box mb="md">
                  <Group justify="flex-end" gap="xl" mb={4}>
                    <Text size="sm" c="dimmed">
                      Detracción ({detractionPercent}%):
                    </Text>
                    <Text size="sm" fw={600} c="dark.7" style={{ width: 120 }}>
                      S/ {formatNumber(detractionAmountPen, 0)}
                    </Text>
                  </Group>
                  {/* {currency === "USD" && (
                    <Group justify="flex-end" gap="xl" mb={6}>
                      <Text size="sm" fw={700} c="orange.9">
                        Detracción en Soles (TC{" "}
                        {formatNumber(exchangeRate, 3, 3)}):
                      </Text>
                      <Text
                        size="md"
                        fw={800}
                        c="orange.9"
                        style={{
                          width: 120,
                          backgroundColor: "#FEF3C7",
                          padding: "2px 6px",
                          borderRadius: 6,
                        }}
                      >
                        S/ {formatNumber(detractionAmountPen, 0)}
                      </Text>
                    </Group>
                  )} */}
                  <Group justify="flex-end" gap="xl" mt={6}>
                    <Text size="sm" fw={600} c="dimmed">
                      Neto a pagar:
                    </Text>
                    <Text size="sm" fw={700} c="teal.8" style={{ width: 120 }}>
                      {currency === "PEN" ? "S/" : "$"} {formatNumber(netToPay)}
                    </Text>
                  </Group>
                </Box>
              )}

              <Button
                size="md"
                color="amber"
                leftSection={<Send size={18} />}
                onClick={() => setConfirmOpened(true)}
                style={{ backgroundColor: "#D97706", fontWeight: 700 }}
              >
                Emitir {typeCode === "01" ? "Factura" : "Boleta"} Electrónica
              </Button>
            </Box>
          </Grid.Col>
        </Grid>
      </Paper>

      {/* Modal de Confirmación Previa */}
      <Modal
        opened={confirmOpened}
        onClose={() => setConfirmOpened(false)}
        title="Confirmar Emisión de Comprobante"
        centered
        size="md"
        padding="sm"
      >
        <Box>
          <Text size="sm" mb="xs">
            ¿Está seguro de emitir el comprobante con los siguientes datos?
          </Text>
          <Box
            p="xs"
            mb="sm"
            style={{ backgroundColor: "#F8FAFC", borderRadius: 8 }}
          >
            <Text size="xs">
              <b>Tipo:</b>{" "}
              {typeCode === "01" ? "Factura Electrónica" : "Boleta de Venta"} (
              {series}) {isAdvance ? "• PAGO ANTICIPADO" : ""}
            </Text>
            <Text size="xs">
              <b>Cliente:</b> {clientName} ({clientDocNumber})
            </Text>
            {hasPrepayments && totalPrepayments > 0 && (
              <Text size="xs" c="blue.8">
                <b>Anticipos Aplicados:</b> {currency === "PEN" ? "S/" : "$"}{" "}
                {formatNumber(totalPrepayments)} (Base:{" "}
                {formatNumber(advancesBase)})
              </Text>
            )}
            <Text size="xs">
              <b>Importe Total:</b> {currency === "PEN" ? "S/" : "$"}{" "}
              {formatNumber(total)}
            </Text>
            {hasDetraction && (
              <Text size="xs" c="orange.8">
                <b>Detracción ({detractionPercent}%):</b>{" "}
                {currency === "USD" ? (
                  <>
                    <b>S/ {formatNumber(detractionAmountPen)}</b> (Ref. ${" "}
                    {formatNumber(detractionAmount)})
                  </>
                ) : (
                  <>S/ {formatNumber(detractionAmount)}</>
                )}
              </Text>
            )}
            <Text size="xs" c={isTestMode ? "orange.8" : "teal.8"}>
              <b>Modo:</b>{" "}
              {isTestMode ? "Modo Prueba (Simulado)" : "Producción Real SUNAT"}
            </Text>
          </Box>

          <Group justify="flex-end" gap="xs">
            <Button
              size="xs"
              variant="default"
              onClick={() => setConfirmOpened(false)}
            >
              Revisar de nuevo
            </Button>
            <Button
              size="xs"
              color="amber"
              loading={isSubmitting}
              onClick={handleEmit}
              style={{ backgroundColor: "#D97706" }}
            >
              Sí, emitir ahora
            </Button>
          </Group>
        </Box>
      </Modal>

      {/* Modal Rápido: Nuevo Cliente */}
      <Modal
        opened={quickClientModal}
        onClose={() => setQuickClientModal(false)}
        title={
          <Group gap="xs">
            <UserPlus size={16} color="#2563EB" />
            <Text fw={700} size="sm">
              Agregar Cliente
            </Text>
          </Group>
        }
        size="md"
        padding="sm"
        centered
      >
        <Box>
          <Grid gap="xs" mb="xs">
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <Select
                label="Tipo Documento"
                size="xs"
                data={[
                  { value: "6", label: "RUC" },
                  { value: "1", label: "DNI" },
                ]}
                value={qcDocType}
                onChange={(val) => setQcDocType(val || "6")}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 8 }}>
              <TextInput
                label="Número de Documento"
                size="xs"
                placeholder="Ej. 20123456789"
                value={qcDocNumber}
                onChange={(e) =>
                  setQcDocNumber(e.currentTarget.value.toUpperCase())
                }
                rightSection={
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="blue"
                    loading={qcSearching}
                    onClick={async () => {
                      if (!qcDocNumber.trim()) return;
                      setQcSearching(true);
                      try {
                        if (qcDocType === "6") {
                          const r = await apiRequest(
                            `/services/ruc/${qcDocNumber.trim()}`,
                          );
                          if (r.data) {
                            setQcName(r.data.razon_social || "");
                            setQcAddress(r.data.direccion || "");
                          }
                        } else {
                          const r = await apiRequest(
                            `/services/dni/${qcDocNumber.trim()}`,
                          );
                          if (r.data) {
                            setQcName(
                              `${r.data.nombres || ""} ${r.data.apellido_paterno || ""}`.trim(),
                            );
                          }
                        }
                      } catch {
                        notifications.show({
                          title: "No encontrado",
                          message: "Complete los datos manualmente",
                          color: "orange",
                        });
                      } finally {
                        setQcSearching(false);
                      }
                    }}
                  >
                    <Search size={14} />
                  </ActionIcon>
                }
              />
            </Grid.Col>
          </Grid>
          <TextInput
            label="Razón Social / Nombre"
            size="xs"
            placeholder="Nombre completo"
            value={qcName}
            onChange={(e) => setQcName(e.currentTarget.value.toUpperCase())}
            mb="xs"
            required
          />
          <TextInput
            label="Dirección Fiscal"
            size="xs"
            placeholder="Dirección fiscal"
            value={qcAddress}
            onChange={(e) => setQcAddress(e.currentTarget.value.toUpperCase())}
            mb="xs"
          />
          <TextInput
            label="Correo de Facturación (Opcional)"
            size="xs"
            placeholder="correo@cliente.com"
            value={qcEmail}
            onChange={(e) => setQcEmail(e.currentTarget.value)}
            mb="sm"
          />
          <Group justify="flex-end" gap="xs">
            <Button
              size="xs"
              variant="default"
              onClick={() => setQuickClientModal(false)}
            >
              Cancelar
            </Button>
            <Button
              size="xs"
              color="blue"
              loading={qcSaving}
              onClick={handleQuickClientSave}
            >
              Guardar y Usar
            </Button>
          </Group>
        </Box>
      </Modal>

      {/* Modal Rápido: Nuevo Producto */}
      <Modal
        opened={quickProductModal}
        onClose={() => setQuickProductModal(false)}
        title={
          <Group gap="xs">
            <PackagePlus size={16} color="#4F46E5" />
            <Text fw={700} size="sm">
              Agregar Producto o Servicio
            </Text>
          </Group>
        }
        size="md"
        padding="sm"
        centered
      >
        <Box>
          <Grid gap="xs" mb="xs">
            <Grid.Col span={{ base: 12, sm: 5 }}>
              <TextInput
                label="Código Interno (Opcional)"
                size="xs"
                placeholder="Ej. CARB-002"
                value={qpCode}
                onChange={(e) => setQpCode(e.currentTarget.value.toUpperCase())}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 7 }}>
              <Select
                label="Unidad de Medida"
                size="xs"
                data={[
                  { value: "NIU", label: "NIU - Unidades" },
                  { value: "ZZ", label: "ZZ - Servicios" },
                  { value: "TNE", label: "TNE - Toneladas" },
                  { value: "KGM", label: "KGM - Kilos" },
                  { value: "LTR", label: "LTR - Litros" },
                ]}
                value={qpUnit}
                onChange={(val) => setQpUnit(val || "NIU")}
              />
            </Grid.Col>
          </Grid>
          <TextInput
            label="Descripción"
            size="xs"
            placeholder="Descripción del bien o servicio"
            value={qpDesc}
            onChange={(e) => setQpDesc(e.currentTarget.value.toUpperCase())}
            mb="xs"
            required
          />
          <NumberInput
            label="Valor Unitario"
            description={`IGV (18%): ${formatNumber(qpValue * 0.18)} • Importe Total: ${formatNumber(qpValue * 1.18)}`}
            size="xs"
            min={0}
            value={qpValue}
            onChange={(val) => {
              const v = Number(val) || 0;
              setQpValue(v);
            }}
            mb="xs"
          />
          <Paper
            withBorder
            p="xs"
            radius="md"
            mb="sm"
            style={{ backgroundColor: "#F8FAFC" }}
          >
            <Switch
              label="¿Sujeto a Detracción SUNAT?"
              size="xs"
              checked={qpHasDetraction}
              onChange={(e) => setQpHasDetraction(e.currentTarget.checked)}
              mb={qpHasDetraction ? "xs" : 0}
            />
            {qpHasDetraction && (
              <Grid gap="xs" mt="xs">
                <Grid.Col span={{ base: 12, sm: 8 }}>
                  <Select
                    label="Código Servicio"
                    size="xs"
                    searchable
                    data={detractionServices.map((d) => ({
                      value: d.code,
                      label: `${d.code} - ${d.name || d.description} (${d.default_percent || d.percent || 10}%)`,
                    }))}
                    value={qpDetractionCode}
                    onChange={(val) => {
                      setQpDetractionCode(val || "019");
                      const found = detractionServices.find(
                        (s) => s.code === val,
                      );
                      if (found)
                        setQpDetractionPercent(
                          found.default_percent || found.percent || 10,
                        );
                    }}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 4 }}>
                  <NumberInput
                    label="% Detracción"
                    size="xs"
                    value={qpDetractionPercent}
                    onChange={(val) =>
                      setQpDetractionPercent(Number(val) || 10)
                    }
                  />
                </Grid.Col>
              </Grid>
            )}
          </Paper>
          <Group justify="flex-end" gap="xs">
            <Button
              size="xs"
              variant="default"
              onClick={() => setQuickProductModal(false)}
            >
              Cancelar
            </Button>
            <Button
              size="xs"
              color="indigo"
              loading={qpSaving}
              onClick={handleQuickProductSave}
            >
              Guardar y Agregar
            </Button>
          </Group>
        </Box>
      </Modal>
    </Box>
  );
};
