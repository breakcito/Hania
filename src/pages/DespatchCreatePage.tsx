import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Paper,
  Title,
  Text,
  Group,
  Grid,
  Select,
  TextInput,
  Textarea,
  NumberInput,
  Button,
  Table,
  ActionIcon,
  Switch,
  Box,
  Alert,
  Badge,
  Divider,
  Tooltip,
  Modal,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Truck,
  Plus,
  Trash2,
  AlertTriangle,
  Search,
  Info,
  RefreshCw,
  FilePlus,
  Building2,
  ArrowLeft,
  Pencil,
} from "lucide-react";
import { ApiError, apiRequest } from "../api/client";
import { formatLocalIsoDate } from "../utils/date";
import { useApp } from "../context/AppContext";
import {
  UbigeoSelector,
  resolveUbigeoCode,
  resolveUbigeoFromEntity,
  type UbigeoDetails,
} from "../components/UbigeoSelector";
import { EstablishmentsModal } from "../components/EstablishmentsModal";
import { playSunatSound } from "../utils/sounds";
import { warnIfRucNotActiveOrHabido } from "../utils/rucValidation";
import { formatNumber } from "../utils/formatNumber";

const DEFAULT_CARRIER = {
  id: -1,
  ruc: "10458976053",
  name: "ROSA MARIA HENRIQUEZ ACOSTA",
  mtc_registration: "",
  is_default: true,
};

const COMMON_ORIGIN_POINTS = [
  {
    id: "shahuindo",
    label: "SHAHUINDO (060202 - Cajabamba, Cachachi)",
    ubigeo: "060202",
    address:
      "OTR. MINERA SHAHUINDO CODIGO UNICO 010000411L NRO. S/N OTR. SHAHUINDO CAJAMARCA - CAJABAMBA - CACHACHI",
  },
  {
    id: "sayapullo",
    label: "SAYAPULLO (131104 - Gran Chimú, Sayapullo)",
    ubigeo: "131104",
    address: "KM. 0 LOTE. 0 OTR. CATEDRAL LA LIBERTAD - GRAN CHIMU - SAYAPULLO",
  },
];

const DEFAULT_MILLS = [
  {
    id: -1,
    ruc: "20606320648",
    name: "IOLITE BUSINESS OF PERU S.A.C.",
    ubigeo: "130105",
    department: "LA LIBERTAD",
    province: "TRUJILLO",
    district: "LA ESPERANZA",
    address:
      "AV. 02 MZA. C13 LOTE. 2-3 URB. PARQUE INDUSTRIAL LA LIBERTAD - TRUJILLO - LA ESPERANZA",
  },
  {
    id: -2,
    ruc: "20482453237",
    name: "INVERSIONES ACEVEDO Y ABANTO S.A.C.",
    ubigeo: "130105",
    department: "LA LIBERTAD",
    province: "TRUJILLO",
    district: "LA ESPERANZA",
    address:
      "PARQUE INDUSTRIAL MZA. D' LOTE. 2 A.H. SOL NACIENTE (RECTA OFICINAS DE CHAVIMOCHIC) LA LIBERTAD - TRUJILLO - LA ESPERANZA",
  },
  {
    id: -3,
    ruc: "20600034660",
    name: "CORPORACION SERVATEC E.I.R.L.",
    ubigeo: "130105",
    department: "LA LIBERTAD",
    province: "TRUJILLO",
    district: "LA ESPERANZA",
    address:
      "MZA. C16 LOTE. 22 A.H. SOL NACIENTE LA LIBERTAD - TRUJILLO - LA ESPERANZA",
  },
  {
    id: -4,
    ruc: "20615853691",
    name: "CONSORCIO D ROMERO",
    ubigeo: "130104",
    department: "LA LIBERTAD",
    province: "TRUJILLO",
    district: "HUANCHACO",
    address:
      "CAL. 3 LOTE. 01 C.P. SECTOR SOL NACIENTE II EL MILAGRO HUANCHACO - TRUJILLO - LA LIBERTAD",
  },
];

const RELATED_DOC_TYPES = [
  { value: "01", label: "01 - Factura" },
  { value: "03", label: "03 - Boleta de Venta" },
  { value: "09", label: "09 - Guía Remisión Remitente" },
  { value: "31", label: "31 - Guía Remisión Transportista" },
  { value: "50", label: "50 - Declaración Aduanera (DAM)" },
];

export const DespatchCreatePage: React.FC = () => {
  const {
    activeCompany,
    isTestMode,
    setIsTestMode,
    setHasUnsavedChanges,
    confirmLeaveIfDirty,
  } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editGreId = searchParams.get("editGreId");

  const [replacingGreNumber, setReplacingGreNumber] = useState<string | null>(
    null,
  );

  const [typeCode, setTypeCode] = useState<string>("09"); // 09=GRE Remitente, 31=GRE Transportista
  const [series, setSeries] = useState<string>("T001");
  const [availableSeries, setAvailableSeries] = useState<any[]>([]);
  const [issueDate, setIssueDate] = useState<string>(() =>
    formatLocalIsoDate(),
  );
  const [transferDate, setTransferDate] = useState<string>(() =>
    formatLocalIsoDate(),
  );
  const [deliveryDate, setDeliveryDate] = useState<string>(() =>
    formatLocalIsoDate(),
  );
  const [transferReason, setTransferReason] = useState<string>("07"); // 07=Transformación, 02=Compra, 04=Entre establecimientos, 01=Venta
  const [transportMode, setTransportMode] = useState<string>("01"); // 01=Público, 02=Privado

  // Peso, bultos, peso referencial y observaciones
  const [totalWeight, setTotalWeight] = useState<number>(30);
  const [weightUnit, setWeightUnit] = useState<string>("TNE");
  const [packagesCount, setPackagesCount] = useState<number>(1);
  const [isReferentialWeight, setIsReferentialWeight] = useState<boolean>(true);
  const [observations, setObservations] = useState<string>(
    "EL PESO ES REFERENCIAL",
  );

  // Remitente / Shipper (exclusivo GRE 31 - Transportista)
  const [shipperDocType, setShipperDocType] = useState<string>("6");
  const [shipperDocNumber, setShipperDocNumber] = useState<string>("");
  const [shipperName, setShipperName] = useState<string>("");
  const [shipperAddress, setShipperAddress] = useState<string>("");
  const [isSearchingShipper, setIsSearchingShipper] = useState<boolean>(false);

  // Datos específicos GRE 31 (Transportista)
  const [freightPayer, setFreightPayer] = useState<string>("remitente");
  const [indicatorM1L, setIndicatorM1L] = useState<boolean>(false);
  const [isSubcontracted, setIsSubcontracted] = useState<boolean>(false);
  const [subcontractorRuc, setSubcontractorRuc] = useState<string>("");
  const [subcontractorName, setSubcontractorName] = useState<string>("");
  const [isSearchingSubcontractor, setIsSearchingSubcontractor] =
    useState<boolean>(false);

  // Destinatario
  const [recipientDocType, setRecipientDocType] = useState<string>("6");
  const [recipientRuc, setRecipientRuc] = useState<string>("");
  const [recipientName, setRecipientName] = useState<string>("");
  const [recipientAddress, setRecipientAddress] = useState<string>("");
  const [isSearchingRecipient, setIsSearchingRecipient] =
    useState<boolean>(false);

  // Proveedor y Documentos Relacionados a la Guía
  const [supplierRuc, setSupplierRuc] = useState<string>("");
  const [supplierName, setSupplierName] = useState<string>("");
  const [isSearchingSupplier, setIsSearchingSupplier] =
    useState<boolean>(false);
  const [availablePurchases, setAvailablePurchases] = useState<any[]>([]);
  const [syncingPurchases, setSyncingPurchases] = useState<boolean>(false);
  const [relatedDocuments, setRelatedDocuments] = useState<any[]>([]);
  const [manualDocType, setManualDocType] = useState<string>("01");
  const [manualDocSeries, setManualDocSeries] = useState<string>("F001");
  const [manualDocCorr, setManualDocCorr] = useState<string>("");
  const [manualDocIssuerRuc, setManualDocIssuerRuc] = useState<string>("");
  const [editingRelatedDocIndex, setEditingRelatedDocIndex] = useState<
    number | null
  >(null);
  const [fetchingSunatItems, setFetchingSunatItems] = useState<boolean>(false);
  const xmlFileInputRef = useRef<HTMLInputElement | null>(null);
  const relatedDocFormRef = useRef<HTMLDivElement | null>(null);

  // Partida y Llegada + Establecimientos + Molinos (Punto de llegada VACÍO por defecto)
  const [originUbigeo, setOriginUbigeo] = useState<string>(() =>
    resolveUbigeoFromEntity(activeCompany),
  );
  const [originAddress, setOriginAddress] = useState<string>(
    () => activeCompany?.address || "",
  );
  const [destUbigeo, setDestUbigeo] = useState<string>("");
  const [destAddress, setDestAddress] = useState<string>("");

  const [companyEstablishments, setCompanyEstablishments] = useState<any[]>([]);
  const [establishmentsModalOpened, setEstablishmentsModalOpened] =
    useState<boolean>(false);

  // Catálogo independiente de Destinatarios y Catálogo de Molinos
  const [recipients, setRecipients] = useState<any[]>([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(
    null,
  );
  const [mills, setMills] = useState<any[]>(DEFAULT_MILLS);
  const [selectedMillId, setSelectedMillId] = useState<string | null>(null);

  // Modal rápido: Nuevo Destinatario
  const [newRecipientModal, setNewRecipientModal] = useState<boolean>(false);
  const [nrRuc, setNrRuc] = useState<string>("");
  const [nrName, setNrName] = useState<string>("");
  const [nrAddress, setNrAddress] = useState<string>("");
  const [nrUbigeo, setNrUbigeo] = useState<string>("");
  const [nrUbigeoDetails, setNrUbigeoDetails] = useState<UbigeoDetails | null>(
    null,
  );
  const [nrSearching, setNrSearching] = useState<boolean>(false);
  const [nrSaving, setNrSaving] = useState<boolean>(false);

  // Modal rápido: Nuevo Molino
  const [newMillModal, setNewMillModal] = useState<boolean>(false);
  const [nmRuc, setNmRuc] = useState<string>("");
  const [nmName, setNmName] = useState<string>("");
  const [nmAddress, setNmAddress] = useState<string>("");
  const [nmUbigeo, setNmUbigeo] = useState<string>("");
  const [nmUbigeoDetails, setNmUbigeoDetails] = useState<UbigeoDetails | null>(
    null,
  );
  const [nmSaving, setNmSaving] = useState<boolean>(false);

  // Datos Transporte Público (Transportista) — Por defecto ROSA MARIA HENRIQUEZ ACOSTA
  const [carriers, setCarriers] = useState<any[]>([DEFAULT_CARRIER]);
  const [carrierRuc, setCarrierRuc] = useState<string>(DEFAULT_CARRIER.ruc);
  const [carrierName, setCarrierName] = useState<string>(DEFAULT_CARRIER.name);
  const [carrierMtc, setCarrierMtc] = useState<string>("");
  const [isSearchingCarrier, setIsSearchingCarrier] = useState<boolean>(false);
  const [selectedCarrierId, setSelectedCarrierId] = useState<string | null>(
    String(DEFAULT_CARRIER.id),
  );

  // Modal rápido: Nuevo Transportista
  const [newCarrierModal, setNewCarrierModal] = useState<boolean>(false);
  const [ncRuc, setNcRuc] = useState<string>("");
  const [ncName, setNcName] = useState<string>("");
  const [ncMtc, setNcMtc] = useState<string>("");
  const [ncIsDefault, setNcIsDefault] = useState<boolean>(false);
  const [ncSearching, setNcSearching] = useState<boolean>(false);
  const [ncSaving, setNcSaving] = useState<boolean>(false);

  // Datos Vehículo y Conductor (Obligatorio en Privado 02 y GRE 31, Opcional en Público 01)
  const [driverDocType, setDriverDocType] = useState<string>("1");
  const [driverDni, setDriverDni] = useState<string>("");
  const [driverName, setDriverName] = useState<string>("");
  const [driverLicense, setDriverLicense] = useState<string>("");
  const [isSearchingDriver, setIsSearchingDriver] = useState<boolean>(false);
  const [vehiclePlate, setVehiclePlate] = useState<string>("");
  const [secondaryPlate, setSecondaryPlate] = useState<string>("");
  const [vehicleCertificate, setVehicleCertificate] = useState<string>(""); // TUCE o Certificado de Habilitación Vehicular

  // Maestros frecuentes
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(
    null,
  );
  const [nextCorrelativePreview, setNextCorrelativePreview] =
    useState<string>("");

  // Ítems trasladados (por defecto: "Mineral en bruto sin procesar")
  const [items, setItems] = useState<any[]>([
    {
      internal_code: "",
      description: "",
      unit_code: "TNE",
      quantity: 30,
    },
  ]);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Cargar maestros generales (destinatarios independientes, molinos, transportistas, choferes, vehículos)
  useEffect(() => {
    async function loadMasterCatalogs() {
      try {
        const [rList, mList, eList, vList, carList] = await Promise.all([
          apiRequest("/recipients").catch(() => []),
          apiRequest("/mills").catch(() => []),
          apiRequest("/employees").catch(() => []),
          apiRequest("/vehicles").catch(() => []),
          apiRequest("/carriers").catch(() => []),
        ]);
        setRecipients(Array.isArray(rList) ? rList : []);
        setMills(
          Array.isArray(mList) && mList.length > 0 ? mList : DEFAULT_MILLS,
        );
        setDrivers(eList || []);
        setVehicles(vList || []);

        const carriersData = Array.isArray(carList) ? carList : [];
        const hasDefault = carriersData.some(
          (c: any) => c.ruc === DEFAULT_CARRIER.ruc,
        );
        const mergedCarriers = hasDefault
          ? carriersData
          : [DEFAULT_CARRIER, ...carriersData];
        setCarriers(mergedCarriers);

        if (!editGreId) {
          const defCarrier =
            mergedCarriers.find((c: any) => c.ruc === DEFAULT_CARRIER.ruc) ||
            mergedCarriers.find((c: any) => c.is_default) ||
            mergedCarriers[0];
          if (defCarrier) {
            setSelectedCarrierId(String(defCarrier.id));
            setCarrierRuc(defCarrier.ruc || "");
            setCarrierName(defCarrier.name || "");
            setCarrierMtc(defCarrier.mtc_registration || "");
          }
        }
      } catch (e) {
        console.error("Error loading master data for GRE:", e);
      }
    }
    loadMasterCatalogs();
  }, [editGreId]);

  // Cargar series de la empresa activa
  useEffect(() => {
    if (!activeCompany?.id) return;
    apiRequest(`/series?company_id=${activeCompany.id}`)
      .then((sList) => {
        setAvailableSeries(Array.isArray(sList) ? sList : []);
      })
      .catch(() => setAvailableSeries([]));
  }, [activeCompany?.id]);

  // Actualizar serie según tipo de guía (09 Remitente vs 31 Transportista)
  useEffect(() => {
    const filtered = availableSeries.filter(
      (s) =>
        (s.document_type === typeCode || s.document_type_code === typeCode) &&
        (!activeCompany || s.company_id === activeCompany.id),
    );
    if (filtered.length > 0) {
      setSeries(filtered[0].series);
    } else {
      setSeries(typeCode === "31" ? "V001" : "T001");
    }
  }, [typeCode, availableSeries, activeCompany]);

  // Consultar próximo correlativo de la guía
  useEffect(() => {
    if (!activeCompany?.id || !series) return;
    apiRequest(
      `/series/next-correlative?company_id=${activeCompany.id}&document_type=${typeCode}&series=${series}`,
    )
      .then((res) => {
        if (res && res.formatted_number) {
          setNextCorrelativePreview(res.formatted_number);
        }
      })
      .catch(() => setNextCorrelativePreview(""));
  }, [activeCompany?.id, typeCode, series]);

  const loadCompanyEstablishments = async (companyId: number) => {
    try {
      const ests = await apiRequest(
        `/establishments?entity_type=company&entity_id=${companyId}`,
      );
      setCompanyEstablishments(Array.isArray(ests) ? ests : []);
    } catch {
      setCompanyEstablishments([]);
    }
  };

  // Cargar establecimientos de la empresa activa y prellenar destinatario + punto de partida con su domicilio fiscal
  useEffect(() => {
    if (!activeCompany) return;
    if (!editGreId) {
      if (typeCode === "09") {
        setRecipientDocType("6");
        setRecipientRuc(activeCompany.ruc || "");
        setRecipientName(activeCompany.business_name || "");
        setRecipientAddress(activeCompany.address || "");
        setSelectedRecipientId("__company__");
      }
      setOriginUbigeo(resolveUbigeoFromEntity(activeCompany));
      setOriginAddress(activeCompany.address || "");
    }
    loadCompanyEstablishments(activeCompany.id);
  }, [activeCompany, editGreId]);

  // Si el motivo es traslado entre establecimientos de la misma empresa (04) en GRE 09, asegurar destinatario = empresa emisora
  useEffect(() => {
    if (
      typeCode === "09" &&
      transferReason === "04" &&
      activeCompany &&
      !editGreId
    ) {
      setRecipientDocType("6");
      setRecipientRuc(activeCompany.ruc);
      setRecipientName(activeCompany.business_name);
      setRecipientAddress(activeCompany.address || "");
      setSelectedRecipientId("__company__");
    }
  }, [typeCode, transferReason, activeCompany, editGreId]);

  // Cargar compras registradas cuando motivo es Compra (02) en GRE 09
  const loadPurchases = async () => {
    if (!activeCompany) return;
    try {
      const list = await apiRequest(
        `/purchases?company_id=${activeCompany.id}`,
      );
      setAvailablePurchases(Array.isArray(list) ? list : []);
    } catch {
      setAvailablePurchases([]);
    }
  };

  useEffect(() => {
    if (typeCode === "09" && transferReason === "02" && activeCompany) {
      loadPurchases();
    }
  }, [typeCode, transferReason, activeCompany]);

  // Cargar datos si estamos corrigiendo/reemplazando una guía existente (editGreId)
  useEffect(() => {
    if (!editGreId) return;
    async function loadExistingGre() {
      try {
        const gre = await apiRequest(`/despatches/${editGreId}`);
        setReplacingGreNumber(
          gre.despatch_number || `${gre.series}-${gre.correlative}`,
        );
        setTypeCode(gre.type_code || "09");
        setSeries(gre.series || "T001");
        setTransferReason(gre.transfer_reason || "07");
        setTransportMode(gre.transport_mode || "01");
        setTotalWeight(Number(gre.total_weight) || 30);
        setWeightUnit(gre.weight_unit || "TNE");
        setPackagesCount(Math.max(1, Number(gre.packages_count) || 1));
        setIsReferentialWeight(Boolean(gre.is_referential_weight));
        setObservations(gre.observations || "");
        if (gre.transfer_date) setTransferDate(gre.transfer_date);
        if (gre.delivery_date) setDeliveryDate(gre.delivery_date);

        if (gre.origin) {
          setOriginUbigeo(gre.origin.ubigeo || "");
          setOriginAddress(gre.origin.address || "");
        }
        if (gre.destination) {
          setDestUbigeo(gre.destination.ubigeo || "");
          setDestAddress(gre.destination.address || "");
        }
        if (gre.shipper) {
          setShipperDocType(gre.shipper.doc_type || "6");
          setShipperDocNumber(gre.shipper.doc_number || "");
          setShipperName(gre.shipper.name || "");
          setShipperAddress(gre.shipper.address || "");
        }
        if (gre.freight_payer) {
          setFreightPayer(gre.freight_payer);
        }
        const loadedMtc = gre.mtc ?? gre.carrier_mtc ?? gre.carrier?.mtc ?? "";
        if (loadedMtc) {
          setCarrierMtc(loadedMtc);
        }
        if (Array.isArray(gre.indicators)) {
          setIndicatorM1L(
            gre.indicators.includes("SUNAT_Envio_IndicadorTrasladoVehiculoM1L"),
          );
          setIsSubcontracted(
            gre.indicators.includes(
              "SUNAT_Envio_IndicadorTransporteSubcontratado",
            ) || Boolean(gre.subcontractor),
          );
        } else if (gre.indicators && typeof gre.indicators === "object") {
          setIndicatorM1L(Boolean(gre.indicators.m1_or_l));
          setIsSubcontracted(Boolean(gre.indicators.subcontracted));
        }
        if (gre.subcontractor) {
          setSubcontractorRuc(gre.subcontractor.doc_number || "");
          setSubcontractorName(gre.subcontractor.name || "");
        }
        if (gre.recipient) {
          setRecipientDocType(gre.recipient.doc_type || "6");
          setRecipientRuc(gre.recipient.doc_number || "");
          setRecipientName(gre.recipient.name || "");
          setRecipientAddress(gre.recipient.address || "");
        }
        if (gre.carrier) {
          setCarrierRuc(gre.carrier.doc_number || "");
          setCarrierName(gre.carrier.name || "");
          if (gre.carrier.mtc) {
            setCarrierMtc(gre.carrier.mtc);
          }
        }
        if (gre.driver) {
          setDriverDocType(gre.driver.doc_type || "1");
          setDriverDni(gre.driver.doc_number || "");
          setDriverName(gre.driver.name || "");
          setDriverLicense(gre.driver.license || "");
        }
        if (gre.vehicle) {
          setVehiclePlate(gre.vehicle.plate || "");
          setSecondaryPlate(gre.vehicle.secondary_plate || "");
          setVehicleCertificate(
            gre.vehicle_certificate ||
              gre.vehicle.tuce ||
              gre.vehicle.certificate ||
              "",
          );
        } else if (gre.vehicle_certificate) {
          setVehicleCertificate(gre.vehicle_certificate);
        }
        if (Array.isArray(gre.related_documents)) {
          setRelatedDocuments(gre.related_documents);
          if (gre.related_documents[0]?.supplier_ruc) {
            setSupplierRuc(gre.related_documents[0].supplier_ruc);
            setSupplierName(gre.related_documents[0].supplier_name || "");
          }
        }
        if (Array.isArray(gre.items) && gre.items.length > 0) {
          setItems(
            gre.items.map((it: any) => ({
              internal_code: it.internal_code || "",
              description: it.description || "Mineral en bruto sin procesar",
              unit_code: it.unit_code || "TNE",
              quantity: Number(it.quantity) || 1,
            })),
          );
        }
      } catch (err: any) {
        notifications.show({
          title: "Error al cargar guía",
          message: err.message || "No se pudo recuperar la guía a corregir",
          color: "red",
        });
      }
    }
    loadExistingGre();
  }, [editGreId]);

  // Toggle de peso referencial -> agrega/actualiza "EL PESO ES REFERENCIAL" en observaciones
  const handleReferentialWeightToggle = (checked: boolean) => {
    setIsReferentialWeight(checked);
    if (checked) {
      if (!observations.toUpperCase().includes("EL PESO ES REFERENCIAL")) {
        setObservations((prev) =>
          prev.trim()
            ? `${prev.trim()} - EL PESO ES REFERENCIAL`
            : "EL PESO ES REFERENCIAL",
        );
      }
    } else {
      setObservations((prev) =>
        prev
          .replace(/\s*-\s*EL PESO ES REFERENCIAL/gi, "")
          .replace(/EL PESO ES REFERENCIAL/gi, "")
          .trim(),
      );
    }
  };

  // Seleccionar destinatario independiente (o la misma empresa emisora) y llenar punto de partida con su domicilio fiscal
  const handleSelectRecipient = (recipientVal: string | null) => {
    setSelectedRecipientId(recipientVal);
    if (!recipientVal) {
      setRecipientRuc("");
      setRecipientName("");
      setRecipientAddress("");
      return;
    }
    if (recipientVal === "__company__" && activeCompany) {
      setRecipientDocType("6");
      setRecipientRuc(activeCompany.ruc || "");
      setRecipientName(activeCompany.business_name || "");
      setRecipientAddress(activeCompany.address || "");
      if (activeCompany.address) setOriginAddress(activeCompany.address);
      setOriginUbigeo(resolveUbigeoFromEntity(activeCompany));
      return;
    }
    const r = recipients.find((x) => x.id.toString() === recipientVal);
    if (!r) return;
    setRecipientDocType(r.doc_type || "6");
    setRecipientRuc(r.doc_number);
    setRecipientName(r.name);
    setRecipientAddress(r.address || "");
    if (r.address) {
      setOriginAddress(r.address);
    }
    const ub = resolveUbigeoFromEntity(r);
    if (ub) {
      setOriginUbigeo(ub);
    }
  };

  const closeNewRecipientModal = () => {
    newRecipientLookupSeqRef.current += 1;
    setNewRecipientModal(false);
    setNrRuc("");
    setNrName("");
    setNrAddress("");
    setNrUbigeo("");
    setNrUbigeoDetails(null);
    setNrSearching(false);
    lastNewRecipientLookupRef.current = "";
  };

  const closeNewCarrierModal = () => {
    setNewCarrierModal(false);
    setNcRuc("");
    setNcName("");
    setNcMtc("");
    setNcIsDefault(false);
    setNcSearching(false);
    lastNewCarrierLookupRef.current = "";
  };

  // Guardar nuevo destinatario independiente
  const handleSaveNewRecipient = async () => {
    if (!nrRuc.trim() || !nrName.trim()) {
      notifications.show({
        title: "Datos requeridos",
        message: "Ingrese RUC/DNI y Razón Social del destinatario",
        color: "orange",
      });
      return;
    }
    setNrSaving(true);
    try {
      const saved = await apiRequest("/recipients", {
        method: "POST",
        body: JSON.stringify({
          doc_type: nrRuc.trim().length === 8 ? "1" : "6",
          doc_number: nrRuc.trim(),
          name: nrName.trim(),
          address: nrAddress.trim() || undefined,
          ubigeo: nrUbigeo.trim() || undefined,
          department: nrUbigeoDetails?.department,
          province: nrUbigeoDetails?.province,
          district: nrUbigeoDetails?.district,
        }),
      });
      setRecipients((prev) => {
        const filtered = prev.filter((x) => x.id !== saved.id);
        return [...filtered, saved];
      });
      const savedDocType =
        saved.doc_type || (saved.doc_number?.length === 8 ? "1" : "6");
      lastRecipientLookupRef.current = `${savedDocType}:${(saved.doc_number || "").trim()}`;
      setSelectedRecipientId(String(saved.id));
      setRecipientDocType(savedDocType);
      setRecipientRuc(saved.doc_number);
      setRecipientName(saved.name);
      setRecipientAddress(saved.address || "");
      if (saved.address) setOriginAddress(saved.address);
      if (saved.ubigeo && saved.ubigeo.length === 6)
        setOriginUbigeo(saved.ubigeo);
      closeNewRecipientModal();
      notifications.show({
        title: "Destinatario registrado",
        message: `${saved.name} agregado al catálogo de destinatarios`,
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message || "No se pudo guardar el destinatario",
        color: "red",
      });
    } finally {
      setNrSaving(false);
    }
  };

  // Buscar RUC/DNI para Nuevo Destinatario
  const handleLookupNewRecipient = async (overrideDoc?: unknown) => {
    const doc = (typeof overrideDoc === "string" ? overrideDoc : nrRuc).trim();
    if (!/^\d{8}$/.test(doc) && !/^\d{11}$/.test(doc)) {
      notifications.show({
        title: "Atención",
        message: "Ingrese un DNI (8 dígitos) o RUC (11 dígitos) válido",
        color: "orange",
      });
      return;
    }
    newRecipientLookupSeqRef.current += 1;
    const seq = newRecipientLookupSeqRef.current;
    setNrSearching(true);
    try {
      if (doc.length === 11) {
        const res = await apiRequest(`/services/ruc/${doc}`);
        if (newRecipientLookupSeqRef.current !== seq) return;
        const d = res?.data || res;
        if (d) {
          setNrName(d.razon_social || "");
          if (d.direccion) {
            setNrAddress(d.direccion);
          }
          const rawUbigeo = String(d.ubigeo || "").trim();
          const resolved = /^\d{6}$/.test(rawUbigeo)
            ? resolveUbigeoCode(rawUbigeo)
            : null;
          if (/^\d{6}$/.test(rawUbigeo)) {
            setNrUbigeo(rawUbigeo);
          }
          if (resolved || d.departamento || d.provincia || d.distrito) {
            setNrUbigeoDetails({
              ubigeo: rawUbigeo,
              department: resolved?.department || d.departamento || "",
              province: resolved?.province || d.provincia || "",
              district: resolved?.district || d.distrito || "",
            });
          }
          const statusCheck = warnIfRucNotActiveOrHabido(d, doc);
          if (!statusCheck.hasWarning) {
            notifications.show({
              title: "SUNAT",
              message: `Destinatario verificado: ${d.razon_social || doc}`,
              color: "teal",
            });
          }
        }
      } else {
        const res = await apiRequest(`/services/dni/${doc}`);
        if (newRecipientLookupSeqRef.current !== seq) return;
        const d = res?.data || res;
        if (d) {
          const fullName =
            [d.nombres, d.apellido_paterno, d.apellido_materno]
              .filter(Boolean)
              .join(" ")
              .trim() ||
            d.nombre_completo ||
            "";
          if (fullName) {
            setNrName(fullName);
            notifications.show({
              title: "RENIEC",
              message: `Destinatario verificado: ${fullName}`,
              color: "teal",
            });
          }
        }
      }
    } catch (err: unknown) {
      if (newRecipientLookupSeqRef.current !== seq) return;
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo consultar el documento";
      notifications.show({
        title: "No encontrado",
        message: msg,
        color: "red",
      });
    } finally {
      if (newRecipientLookupSeqRef.current === seq) {
        setNrSearching(false);
      }
    }
  };

  // Buscar RUC en SUNAT para Nuevo Transportista
  const handleLookupNewCarrierRuc = async (overrideRuc?: unknown) => {
    const ruc = (typeof overrideRuc === "string" ? overrideRuc : ncRuc).trim();
    if (!/^\d{11}$/.test(ruc)) {
      notifications.show({
        title: "Atención",
        message: "Ingrese un RUC válido de 11 dígitos",
        color: "orange",
      });
      return;
    }
    setNcSearching(true);
    try {
      const res = await apiRequest(`/services/ruc/${ruc}`);
      const d = res?.data || res;
      if (d) {
        setNcName(d.razon_social || "");
        const statusCheck = warnIfRucNotActiveOrHabido(d, ruc);
        if (!statusCheck.hasWarning) {
          notifications.show({
            title: "SUNAT",
            message: `Transportista verificado: ${d.razon_social || ruc}`,
            color: "teal",
          });
        }
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo consultar el RUC en SUNAT";
      notifications.show({
        title: "No encontrado",
        message: msg,
        color: "red",
      });
    } finally {
      setNcSearching(false);
    }
  };

  // Guardar nuevo transportista en catálogo
  const handleSaveNewCarrier = async () => {
    const cleanRuc = ncRuc.trim();
    const cleanName = ncName.trim();
    if (!/^\d{11}$/.test(cleanRuc) || !cleanName) {
      notifications.show({
        title: "Datos requeridos",
        message:
          "Ingrese un RUC de 11 dígitos y Razón Social del transportista",
        color: "orange",
      });
      return;
    }
    setNcSaving(true);
    try {
      const saved = await apiRequest("/carriers", {
        method: "POST",
        body: JSON.stringify({
          ruc: cleanRuc,
          name: cleanName,
          mtc_registration: ncMtc.trim() || null,
          is_default: ncIsDefault,
        }),
      });
      setCarriers((prev) => {
        const normalizedPrev = saved.is_default
          ? prev.map((c) => ({ ...c, is_default: false }))
          : prev;
        const existsIdx = normalizedPrev.findIndex(
          (c) => c.id === saved.id || c.ruc === saved.ruc,
        );
        if (existsIdx >= 0) {
          return normalizedPrev.map((c, idx) =>
            idx === existsIdx ? saved : c,
          );
        }
        return [saved, ...normalizedPrev];
      });
      lastCarrierLookupRef.current = (saved.ruc || "").trim();
      setSelectedCarrierId(String(saved.id));
      setCarrierRuc(saved.ruc || "");
      setCarrierName(saved.name || "");
      setCarrierMtc(saved.mtc_registration || "");
      closeNewCarrierModal();
      notifications.show({
        title: "Transportista registrado",
        message: `${saved.name} agregado al catálogo de transportistas`,
        color: "teal",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo guardar el transportista";
      notifications.show({
        title: "Error",
        message: msg,
        color: "red",
      });
    } finally {
      setNcSaving(false);
    }
  };

  // Guardar nuevo molino en catálogo
  const handleSaveNewMill = async () => {
    if (
      !nmRuc.trim() ||
      !nmName.trim() ||
      !nmAddress.trim() ||
      nmUbigeo.trim().length !== 6
    ) {
      notifications.show({
        title: "Datos incompletos",
        message:
          "Complete RUC, Razón Social, Ubigeo (6 dígitos) y Dirección del molino",
        color: "orange",
      });
      return;
    }
    setNmSaving(true);
    try {
      const saved = await apiRequest("/mills", {
        method: "POST",
        body: JSON.stringify({
          ruc: nmRuc.trim(),
          name: nmName.trim(),
          address: nmAddress.trim(),
          ubigeo: nmUbigeo.trim(),
          department: nmUbigeoDetails?.department,
          province: nmUbigeoDetails?.province,
          district: nmUbigeoDetails?.district,
        }),
      });
      setMills((prev) => [...prev, saved]);
      setSelectedMillId(String(saved.id));
      setDestUbigeo(saved.ubigeo);
      setDestAddress(saved.address);
      setNewMillModal(false);
      setNmRuc("");
      setNmName("");
      setNmAddress("");
      setNmUbigeo("");
      notifications.show({
        title: "Molino registrado",
        message: `${saved.name} agregado al catálogo de molinos`,
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message || "No se pudo guardar el molino",
        color: "red",
      });
    } finally {
      setNmSaving(false);
    }
  };

  // Jalar transportista desde tabla independiente de transportistas
  const handleSelectCarrier = (carrierId: string | null) => {
    setSelectedCarrierId(carrierId);
    if (!carrierId) {
      setCarrierRuc("");
      setCarrierName("");
      setCarrierMtc("");
      return;
    }
    const c = carriers.find((x) => String(x.id) === carrierId);
    if (!c) return;
    lastCarrierLookupRef.current = (c.ruc || "").trim();
    setCarrierRuc(c.ruc || "");
    setCarrierName(c.name || "");
    setCarrierMtc(c.mtc_registration || "");
  };

  // Jalar chofer
  const handleSelectDriver = (driverId: string | null) => {
    setSelectedDriverId(driverId);
    if (!driverId) {
      setDriverDni("");
      setDriverName("");
      setDriverLicense("");
      return;
    }
    const d = drivers.find((x) => x.id.toString() === driverId);
    if (!d) return;
    lastDriverLookupRef.current = (d.document_number || "").trim();
    setDriverDocType(d.document_type || "1");
    setDriverDni(d.document_number);
    setDriverName(d.full_name);
    setDriverLicense(d.license_number || d.document_number || "");
  };

  // Refs para auto-búsqueda sin duplicados
  const lastDriverLookupRef = React.useRef<string>("");
  const lastRecipientLookupRef = React.useRef<string>("");
  const lastShipperLookupRef = React.useRef<string>("");
  const lastSupplierLookupRef = React.useRef<string>("");
  const lastCarrierLookupRef = React.useRef<string>(DEFAULT_CARRIER.ruc);
  const lastSubcontractorLookupRef = React.useRef<string>("");
  const lastNewRecipientLookupRef = React.useRef<string>("");
  const newRecipientLookupSeqRef = React.useRef<number>(0);
  const lastNewCarrierLookupRef = React.useRef<string>("");

  // Marcar proceso en curso para advertencia al salir
  useEffect(() => {
    const dirty = Boolean(
      destAddress.trim() ||
      shipperDocNumber.trim() ||
      driverDni.trim() ||
      vehiclePlate.trim() ||
      observations.trim() ||
      relatedDocuments.length > 0,
    );
    setHasUnsavedChanges(dirty);
    return () => setHasUnsavedChanges(false);
  }, [
    destAddress,
    shipperDocNumber,
    driverDni,
    vehiclePlate,
    observations,
    relatedDocuments.length,
    setHasUnsavedChanges,
  ]);

  // Autocompletar licencia con el DNI y auto-buscar conductor al completar 8 dígitos (solo cuando es DNI)
  useEffect(() => {
    if (driverDocType !== "1") return;
    const clean = driverDni.trim();
    if (clean.length === 8 && /^\d+$/.test(clean)) {
      if (!driverLicense.trim() || /^\d{8}$/.test(driverLicense.trim())) {
        setDriverLicense(clean);
      }
      if (lastDriverLookupRef.current !== clean) {
        lastDriverLookupRef.current = clean;
        handleLookupDriverDni(clean);
      }
    }
  }, [driverDni, driverDocType]);

  // Auto-buscar RUC/DNI de destinatario, remitente (GRE 31), proveedor, transportista y subcontratista
  useEffect(() => {
    const clean = recipientRuc.trim();
    const expectedLen =
      recipientDocType === "6" ? 11 : recipientDocType === "1" ? 8 : 0;
    if (
      expectedLen > 0 &&
      clean.length === expectedLen &&
      /^\d+$/.test(clean) &&
      lastRecipientLookupRef.current !== `${recipientDocType}:${clean}`
    ) {
      if (
        recipientDocType === "6" &&
        activeCompany &&
        clean === activeCompany.ruc
      ) {
        lastRecipientLookupRef.current = `${recipientDocType}:${clean}`;
        return;
      }
      lastRecipientLookupRef.current = `${recipientDocType}:${clean}`;
      handleLookupRecipient(clean, recipientDocType);
    }
  }, [recipientRuc, recipientDocType, activeCompany]);

  useEffect(() => {
    if (typeCode !== "31") return;
    const clean = shipperDocNumber.trim();
    const expectedLen =
      shipperDocType === "6" ? 11 : shipperDocType === "1" ? 8 : 0;
    if (
      expectedLen > 0 &&
      clean.length === expectedLen &&
      /^\d+$/.test(clean) &&
      lastShipperLookupRef.current !== `${shipperDocType}:${clean}`
    ) {
      lastShipperLookupRef.current = `${shipperDocType}:${clean}`;
      handleLookupShipper(clean, shipperDocType);
    }
  }, [typeCode, shipperDocNumber, shipperDocType]);

  useEffect(() => {
    const clean = supplierRuc.trim();
    if (
      clean.length === 11 &&
      /^\d+$/.test(clean) &&
      lastSupplierLookupRef.current !== clean
    ) {
      lastSupplierLookupRef.current = clean;
      handleLookupSupplier(clean);
    }
  }, [supplierRuc]);

  useEffect(() => {
    if (typeCode !== "09" || transportMode !== "01") return;
    const clean = carrierRuc.trim();
    if (
      clean.length === 11 &&
      /^\d+$/.test(clean) &&
      lastCarrierLookupRef.current !== clean
    ) {
      lastCarrierLookupRef.current = clean;
      handleLookupCarrier(clean);
    }
  }, [carrierRuc, typeCode, transportMode]);

  useEffect(() => {
    if (typeCode !== "31" || !isSubcontracted) return;
    const clean = subcontractorRuc.trim();
    if (
      clean.length === 11 &&
      /^\d+$/.test(clean) &&
      lastSubcontractorLookupRef.current !== clean
    ) {
      lastSubcontractorLookupRef.current = clean;
      handleLookupSubcontractor(clean);
    }
  }, [subcontractorRuc, typeCode, isSubcontracted]);

  useEffect(() => {
    if (!newRecipientModal) {
      lastNewRecipientLookupRef.current = "";
      return;
    }
    const clean = nrRuc.trim();
    if (!/^\d+$/.test(clean)) return;

    if (clean.length === 11) {
      if (lastNewRecipientLookupRef.current !== clean) {
        lastNewRecipientLookupRef.current = clean;
        handleLookupNewRecipient(clean);
      }
      return;
    }

    if (clean.length === 8) {
      const timer = window.setTimeout(() => {
        if (lastNewRecipientLookupRef.current !== clean) {
          lastNewRecipientLookupRef.current = clean;
          handleLookupNewRecipient(clean);
        }
      }, 500);
      return () => window.clearTimeout(timer);
    }
  }, [nrRuc, newRecipientModal]);

  useEffect(() => {
    if (!newCarrierModal) {
      lastNewCarrierLookupRef.current = "";
      return;
    }
    const clean = ncRuc.trim();
    if (
      clean.length === 11 &&
      /^\d+$/.test(clean) &&
      lastNewCarrierLookupRef.current !== clean
    ) {
      lastNewCarrierLookupRef.current = clean;
      handleLookupNewCarrierRuc(clean);
    }
  }, [ncRuc, newCarrierModal]);

  // Buscar DNI del conductor en RENIEC (o en el padrón de choferes registrados)
  const handleLookupDriverDni = async (overrideDni?: unknown) => {
    const cleanDni = (
      typeof overrideDni === "string" ? overrideDni : driverDni
    ).trim();
    if (!cleanDni) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el número de DNI del conductor (8 dígitos)",
        color: "orange",
      });
      return;
    }

    const localDriver = drivers.find((d) => d.document_number === cleanDni);
    if (localDriver) {
      setSelectedDriverId(localDriver.id.toString());
      setDriverName(localDriver.full_name);
      if (localDriver.license_number) {
        setDriverLicense(localDriver.license_number);
      } else if (!driverLicense.trim()) {
        setDriverLicense(cleanDni);
      }
      notifications.show({
        title: "Conductor Registrado",
        message: `Identificado: ${localDriver.full_name}`,
        color: "teal",
      });
      return;
    }

    setIsSearchingDriver(true);
    try {
      const res = await apiRequest(`/services/dni/${cleanDni}`);
      const d = res?.data || res;
      if (d) {
        const fullName =
          `${d.nombres || ""} ${d.apellido_paterno || ""} ${d.apellido_materno || ""}`.trim() ||
          d.nombre_completo ||
          "";
        if (fullName) {
          setDriverName(fullName);
          if (!driverLicense.trim()) {
            setDriverLicense(cleanDni);
          }
          notifications.show({
            title: "RENIEC",
            message: `DNI verificado: ${fullName}`,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "No encontrado",
        message: err.message || "No se pudo consultar el DNI en RENIEC",
        color: "red",
      });
    } finally {
      setIsSearchingDriver(false);
    }
  };

  // Jalar vehículo (incluyendo su TUCE / Certificado de habilitación vehicular)
  const handleSelectVehicle = (vehicleId: string | null) => {
    setSelectedVehicleId(vehicleId);
    if (!vehicleId) return;
    const v = vehicles.find((x) => x.id.toString() === vehicleId);
    if (!v) return;
    setVehiclePlate(v.plate_number);
    if (v.secondary_plate) setSecondaryPlate(v.secondary_plate);
    if (v.tuce || v.mtc_authorization) {
      setVehicleCertificate(v.tuce || v.mtc_authorization);
    }
  };

  const handleLookupRecipient = async (
    overrideDoc?: unknown,
    overrideDocType?: string,
  ) => {
    const doc = (
      typeof overrideDoc === "string" ? overrideDoc : recipientRuc
    ).trim();
    const docType = overrideDocType ?? recipientDocType;
    if (!doc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el número de documento del destinatario",
        color: "orange",
      });
      return;
    }
    const localRecipient = recipients.find((r) => r.doc_number === doc);
    if (localRecipient) {
      handleSelectRecipient(localRecipient.id.toString());
    }
    if (docType !== "6" && docType !== "1") return;
    setIsSearchingRecipient(true);
    try {
      if (docType === "6") {
        const res = await apiRequest(`/services/ruc/${doc}`);
        const d = res?.data || res;
        if (d) {
          setRecipientName(d.razon_social || "");
          setRecipientAddress(d.direccion || "");
          if (typeCode === "09") {
            if (d.direccion) setOriginAddress(d.direccion);
            if (d.ubigeo && d.ubigeo.length === 6) setOriginUbigeo(d.ubigeo);
          }
          const statusCheck = warnIfRucNotActiveOrHabido(d, doc);
          if (!statusCheck.hasWarning) {
            notifications.show({
              title: "SUNAT",
              message: `Destinatario verificado: ${d.razon_social || doc}`,
              color: "teal",
            });
          }
        }
      } else if (docType === "1") {
        const res = await apiRequest(`/services/dni/${doc}`);
        const d = res?.data || res;
        if (d) {
          const fullName =
            `${d.nombres || ""} ${d.apellido_paterno || ""} ${d.apellido_materno || ""}`.trim() ||
            d.nombre_completo ||
            "";
          if (fullName) {
            setRecipientName(fullName);
            notifications.show({
              title: "RENIEC",
              message: `Destinatario verificado: ${fullName}`,
              color: "teal",
            });
          }
        }
      }
    } catch (err: any) {
      if (!localRecipient) {
        notifications.show({
          title: "No encontrado",
          message: err.message,
          color: "red",
        });
      }
    } finally {
      setIsSearchingRecipient(false);
    }
  };

  const handleLookupShipper = async (
    overrideDoc?: unknown,
    overrideDocType?: string,
  ) => {
    const doc = (
      typeof overrideDoc === "string" ? overrideDoc : shipperDocNumber
    ).trim();
    const docType = overrideDocType ?? shipperDocType;
    if (!doc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el número de documento del remitente",
        color: "orange",
      });
      return;
    }
    if (docType !== "6" && docType !== "1") return;
    setIsSearchingShipper(true);
    try {
      if (docType === "6") {
        const res = await apiRequest(`/services/ruc/${doc}`);
        const d = res?.data || res;
        if (d) {
          setShipperName(d.razon_social || "");
          setShipperAddress(d.direccion || "");
          const statusCheck = warnIfRucNotActiveOrHabido(d, doc);
          if (!statusCheck.hasWarning) {
            notifications.show({
              title: "SUNAT",
              message: `Remitente verificado: ${d.razon_social || doc}`,
              color: "teal",
            });
          }
        }
      } else if (docType === "1") {
        const res = await apiRequest(`/services/dni/${doc}`);
        const d = res?.data || res;
        if (d) {
          const fullName =
            `${d.nombres || ""} ${d.apellido_paterno || ""} ${d.apellido_materno || ""}`.trim() ||
            d.nombre_completo ||
            "";
          if (fullName) {
            setShipperName(fullName);
            notifications.show({
              title: "RENIEC",
              message: `Remitente verificado: ${fullName}`,
              color: "teal",
            });
          }
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "No encontrado",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSearchingShipper(false);
    }
  };

  const handleLookupSubcontractor = async (overrideRuc?: unknown) => {
    const ruc = (
      typeof overrideRuc === "string" ? overrideRuc : subcontractorRuc
    ).trim();
    if (!ruc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el RUC del subcontratista",
        color: "orange",
      });
      return;
    }
    setIsSearchingSubcontractor(true);
    try {
      const res = await apiRequest(`/services/ruc/${ruc}`);
      const d = res?.data || res;
      if (d) {
        setSubcontractorName(d.razon_social || "");
        const statusCheck = warnIfRucNotActiveOrHabido(d, ruc);
        if (!statusCheck.hasWarning) {
          notifications.show({
            title: "Subcontratista Identificado",
            message: d.razon_social,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "No encontrado",
        message: err.message,
        color: "orange",
      });
    } finally {
      setIsSearchingSubcontractor(false);
    }
  };

  const handleLookupSupplier = async (overrideRuc?: unknown) => {
    const ruc = (
      typeof overrideRuc === "string" ? overrideRuc : supplierRuc
    ).trim();
    if (!ruc) return;
    setIsSearchingSupplier(true);
    try {
      const res = await apiRequest(`/services/ruc/${ruc}`);
      const d = res?.data || res;
      if (d) {
        setSupplierName(d.razon_social || "");
        if (d.direccion && transferReason === "02") {
          setOriginAddress(d.direccion);
        }
        if (d.ubigeo && transferReason === "02") {
          setOriginUbigeo(d.ubigeo);
        }
        const statusCheck = warnIfRucNotActiveOrHabido(d, ruc);
        if (!statusCheck.hasWarning) {
          notifications.show({
            title: "Proveedor Identificado",
            message: d.razon_social,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "No encontrado",
        message: err.message,
        color: "orange",
      });
    } finally {
      setIsSearchingSupplier(false);
    }
  };

  const handleLookupCarrier = async (overrideRuc?: unknown) => {
    const ruc = (
      typeof overrideRuc === "string" ? overrideRuc : carrierRuc
    ).trim();
    if (!ruc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el RUC de la empresa transportista",
        color: "orange",
      });
      return;
    }
    const localCarrier = carriers.find((c) => c.ruc === ruc);
    if (localCarrier) {
      setSelectedCarrierId(String(localCarrier.id));
      setCarrierName(localCarrier.name);
      if (localCarrier.mtc_registration) {
        setCarrierMtc(localCarrier.mtc_registration);
      }
    }
    setIsSearchingCarrier(true);
    try {
      const res = await apiRequest(`/services/ruc/${ruc}`);
      const d = res?.data || res;
      if (d) {
        setCarrierName(d.razon_social || "");
        const statusCheck = warnIfRucNotActiveOrHabido(d, ruc);
        if (!statusCheck.hasWarning) {
          notifications.show({
            title: "Transportista Identificado",
            message: d.razon_social,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      if (!localCarrier) {
        notifications.show({
          title: "No encontrado",
          message: err.message,
          color: "orange",
        });
      }
    } finally {
      setIsSearchingCarrier(false);
    }
  };

  const handleSyncPurchasesFromHaniafacs = async () => {
    if (!activeCompany) return;
    setSyncingPurchases(true);
    try {
      await apiRequest(
        `/purchases/sync-haniafacs?company_id=${activeCompany.id}`,
        {
          method: "POST",
        },
      );
      await loadPurchases();
      notifications.show({
        title: "Compras Sincronizadas",
        message: "Se actualizaron las facturas de proveedores desde Haniafacs",
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Aviso",
        message: err.message || "No se pudo sincronizar con Haniafacs",
        color: "orange",
      });
    } finally {
      setSyncingPurchases(false);
    }
  };

  const handleSelectPurchaseInvoice = (purchaseId: string | null) => {
    if (!purchaseId) return;
    const p = availablePurchases.find((x) => String(x.id) === purchaseId);
    if (!p) return;

    setSupplierRuc(p.supplier_doc_number || "");
    setSupplierName(p.supplier_name || "");

    const docNum = `${p.series}-${p.correlative}`;
    if (!relatedDocuments.some((r) => r.number === docNum)) {
      setRelatedDocuments([
        ...relatedDocuments,
        {
          type_code: p.type_code || "01",
          series: p.series,
          correlative: String(p.correlative),
          number: docNum,
          supplier_ruc: p.supplier_doc_number,
          supplier_name: p.supplier_name,
        },
      ]);
    }

    // Agregar ítems de la factura de compra a la guía
    const rawItems = Array.isArray(p.items) ? p.items : p.items_data;
    if (Array.isArray(rawItems) && rawItems.length > 0) {
      const mappedItems = rawItems.map((it: any) => ({
        internal_code: it.internal_code || docNum,
        description:
          it.description ||
          p.goods_description ||
          "Mineral en bruto sin procesar",
        unit_code: it.unit_code || "TNE",
        quantity: Number(it.quantity) || 1,
      }));
      setItems((prev) => {
        const isDefaultSingle =
          prev.length === 1 &&
          prev[0].description === "Mineral en bruto sin procesar" &&
          !prev[0].internal_code;
        return isDefaultSingle ? mappedItems : [...prev, ...mappedItems];
      });
    } else if (p.goods_description) {
      setItems((prev) => [
        ...prev,
        {
          internal_code: docNum,
          description: p.goods_description,
          unit_code: "TNE",
          quantity: 1,
        },
      ]);
    }
  };

  const handleAddRelatedDoc = async () => {
    if (!manualDocSeries.trim() || !manualDocCorr.trim()) {
      notifications.show({
        title: "Datos incompletos",
        message: "Ingrese serie y número del documento a asociar",
        color: "orange",
      });
      return;
    }

    const cleanType = manualDocType || "01";
    const cleanSeries = manualDocSeries.trim().toUpperCase();
    const cleanCorr = manualDocCorr.trim();
    const num = `${cleanSeries}-${cleanCorr}`;
    const typeObj = RELATED_DOC_TYPES.find((t) => t.value === cleanType);
    const isCompra = typeCode === "09" && transferReason === "02";
    const issuerRuc =
      manualDocIssuerRuc.trim() ||
      (isCompra ? supplierRuc.trim() : activeCompany?.ruc || "");
    const existingSupplierName =
      editingRelatedDocIndex !== null
        ? relatedDocuments[editingRelatedDocIndex]?.supplier_name
        : undefined;
    const resolvedSupplierName =
      isCompra &&
      supplierName.trim() &&
      (!manualDocIssuerRuc.trim() || issuerRuc === supplierRuc.trim())
        ? supplierName.trim()
        : existingSupplierName;

    const nextDoc = {
      type_code: cleanType,
      type_name: typeObj
        ? typeObj.label.replace(/^\d+\s*-\s*/, "")
        : "Documento",
      series: cleanSeries,
      correlative: cleanCorr,
      number: num,
      supplier_ruc: issuerRuc || undefined,
      supplier_name: resolvedSupplierName || undefined,
    };

    const wasEditing = editingRelatedDocIndex !== null;
    if (wasEditing) {
      setRelatedDocuments((prev) =>
        prev.map((doc, i) => (i === editingRelatedDocIndex ? nextDoc : doc)),
      );
      setEditingRelatedDocIndex(null);
    } else {
      setRelatedDocuments((prev) => {
        const dupIdx = prev.findIndex((r) => {
          const existingType = String(r.type_code || "01").trim();
          const existingNum =
            String(r.number || "").trim() ||
            `${String(r.series || "")
              .trim()
              .toUpperCase()}-${String(r.correlative || "").trim()}`;
          return existingType === cleanType && existingNum === num;
        });
        if (dupIdx >= 0) {
          return prev.map((r, i) => (i === dupIdx ? { ...r, ...nextDoc } : r));
        }
        return [...prev, nextDoc];
      });
    }

    setManualDocCorr("");
    setManualDocIssuerRuc("");

    const canLookupSunat =
      Boolean(activeCompany?.id) &&
      ["01", "03", "07", "08"].includes(cleanType) &&
      /^\d{11}$/.test(issuerRuc);

    if (canLookupSunat) {
      await handleFetchSunatItems({
        typeCode: cleanType,
        series: cleanSeries,
        correlative: cleanCorr,
        issuerRuc,
      });
    }
  };

  const handleEditRelatedDoc = (idx: number) => {
    const rd = relatedDocuments[idx];
    if (!rd) return;
    setManualDocType(String(rd.type_code || "01"));
    setManualDocSeries(String(rd.series || "F001"));
    setManualDocCorr(String(rd.correlative || ""));
    setManualDocIssuerRuc(String(rd.supplier_ruc || ""));
    setEditingRelatedDocIndex(idx);
    relatedDocFormRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  const applyParsedInvoiceToDespatch = (data: {
    supplier_ruc?: string;
    supplier_name?: string;
    supplier?: { doc_number?: string; name?: string };
    type_code?: string;
    series?: string;
    correlative?: string | number;
    number?: string;
    items?: Array<{
      internal_code?: string | null;
      description?: string | null;
      unit_code?: string | null;
      quantity?: number | string | null;
    }>;
  }): number => {
    const parsedSupplierRuc = String(
      data?.supplier_ruc || data?.supplier?.doc_number || "",
    ).trim();
    const parsedSupplierName = String(
      data?.supplier_name || data?.supplier?.name || "",
    ).trim();

    if (parsedSupplierRuc) {
      if (transferReason === "02" || !supplierRuc.trim()) {
        if (parsedSupplierName) {
          lastSupplierLookupRef.current = parsedSupplierRuc;
        }
        setSupplierRuc(parsedSupplierRuc);
      }
      setManualDocIssuerRuc(parsedSupplierRuc);
    }
    if (
      parsedSupplierName &&
      (transferReason === "02" || !supplierName.trim())
    ) {
      setSupplierName(parsedSupplierName);
    }

    const docTypeCode = String(data?.type_code || manualDocType || "01").trim();
    const docSeries = String(data?.series || manualDocSeries || "")
      .trim()
      .toUpperCase();
    const docCorrelative = String(
      data?.correlative ?? manualDocCorr ?? "",
    ).trim();
    const docNumber =
      String(data?.number || "").trim() ||
      (docSeries && docCorrelative ? `${docSeries}-${docCorrelative}` : "");

    if (docNumber) {
      const typeObj = RELATED_DOC_TYPES.find((t) => t.value === docTypeCode);
      setRelatedDocuments((prev) => {
        const existingIdx = prev.findIndex((r) => {
          const existingType = String(r.type_code || "01").trim();
          const existingNum =
            String(r.number || "").trim() ||
            `${String(r.series || "")
              .trim()
              .toUpperCase()}-${String(r.correlative || "").trim()}`;
          return existingType === docTypeCode && existingNum === docNumber;
        });
        if (existingIdx >= 0) {
          return prev.map((r, i) =>
            i === existingIdx
              ? {
                  ...r,
                  supplier_ruc: parsedSupplierRuc || r.supplier_ruc,
                  supplier_name: parsedSupplierName || r.supplier_name,
                }
              : r,
          );
        }
        return [
          ...prev,
          {
            type_code: docTypeCode,
            type_name: typeObj
              ? typeObj.label.replace(/^\d+\s*-\s*/, "")
              : "Documento",
            series: docSeries || undefined,
            correlative: docCorrelative || undefined,
            number: docNumber,
            supplier_ruc: parsedSupplierRuc || undefined,
            supplier_name: parsedSupplierName || undefined,
          },
        ];
      });
    }

    const rawItems = Array.isArray(data?.items) ? data.items : [];
    const mappedItems = rawItems.map((it) => ({
      internal_code: it?.internal_code ? String(it.internal_code).trim() : "",
      description: it?.description
        ? String(it.description).trim()
        : "Mineral en bruto sin procesar",
      unit_code: it?.unit_code ? String(it.unit_code).trim() : "NIU",
      quantity: Number(it?.quantity) > 0 ? Number(it.quantity) : 1,
    }));

    if (mappedItems.length > 0) {
      const isPlaceholderOnly =
        items.length === 0 ||
        (items.length === 1 &&
          !String(items[0]?.internal_code || "").trim() &&
          (!String(items[0]?.description || "").trim() ||
            items[0]?.description === "Mineral en bruto sin procesar"));

      const nextItems = isPlaceholderOnly
        ? mappedItems
        : [...items, ...mappedItems];
      setItems(nextItems);
      syncTotalWeightFromItems(nextItems);
    }

    return mappedItems.length;
  };

  const handleFetchSunatItems = async (override?: {
    typeCode?: string;
    series?: string;
    correlative?: string;
    issuerRuc?: string;
  }) => {
    const docSeries = (override?.series ?? manualDocSeries)
      .trim()
      .toUpperCase();
    const docCorrelative = (override?.correlative ?? manualDocCorr).trim();
    const docTypeCode = override?.typeCode || manualDocType || "01";
    const docSupplierRuc = (
      override?.issuerRuc ??
      (manualDocIssuerRuc.trim() || supplierRuc.trim())
    ).trim();

    if (!activeCompany?.id) {
      notifications.show({
        title: "Empresa no seleccionada",
        message: "Seleccione una empresa activa antes de consultar en SUNAT.",
        color: "red",
      });
      return;
    }
    if (!/^\d{11}$/.test(docSupplierRuc)) {
      notifications.show({
        title: "RUC emisor requerido",
        message:
          "Ingrese un RUC válido de 11 dígitos en 'RUC Emisor' o 'RUC del Proveedor'.",
        color: "orange",
      });
      return;
    }
    if (!docSeries || !docCorrelative) {
      notifications.show({
        title: "Datos incompletos",
        message:
          "Ingrese serie y número del comprobante para traer los ítems desde SUNAT.",
        color: "orange",
      });
      return;
    }

    setFetchingSunatItems(true);
    try {
      const res = await apiRequest("/services/received-invoice", {
        method: "POST",
        body: JSON.stringify({
          company_id: activeCompany.id,
          supplier_ruc: docSupplierRuc,
          type_code: docTypeCode,
          series: docSeries,
          correlative: docCorrelative,
          strategy: "auto",
        }),
      });
      const parsed = res?.data ?? res;
      if (!parsed || typeof parsed !== "object") {
        throw new Error(
          "Respuesta inválida al consultar comprobante en SUNAT.",
        );
      }

      const normalized = {
        ...parsed,
        type_code: parsed.type_code || docTypeCode,
        series: parsed.series || docSeries,
        correlative: parsed.correlative ?? docCorrelative,
        supplier_ruc: parsed.supplier_ruc || docSupplierRuc,
      };
      const itemCount = applyParsedInvoiceToDespatch(normalized);
      const strategyUsed = parsed?.strategy_used || res?.strategy_used;

      if (itemCount > 0) {
        notifications.show({
          title: "Ítems importados desde SUNAT",
          message: `Se cargaron ${itemCount} ítem(s) de ${docSeries}-${docCorrelative}${strategyUsed ? ` (${strategyUsed})` : ""}.`,
          color: "green",
        });
      } else {
        notifications.show({
          title: "Comprobante consultado sin ítems",
          message: `Se asoció ${docSeries}-${docCorrelative}, pero no se devolvieron ítems detallados${strategyUsed ? ` (${strategyUsed})` : ""}.`,
          color: "orange",
        });
      }
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null;
      const errMsg = err instanceof Error ? err.message : "";
      const status = apiErr?.status;
      const errData = (apiErr?.data ?? {}) as {
        code?: string;
        detail?: string | { code?: string };
      };
      const detailText =
        typeof errData.detail === "string"
          ? errData.detail
          : typeof errData.detail === "object" && errData.detail !== null
            ? JSON.stringify(errData.detail)
            : "";
      const isCaptcha =
        status === 423 ||
        errData.code === "captcha_required" ||
        (typeof errData.detail === "object" &&
          errData.detail?.code === "captcha_required") ||
        /captcha/i.test(errMsg) ||
        /captcha/i.test(detailText);

      if (isCaptcha) {
        notifications.show({
          title: "SUNAT solicitó CAPTCHA",
          message:
            'SUNAT requiere CAPTCHA para esta consulta. Descarga el XML o ZIP desde SUNAT/correo y usa el botón "Importar XML/ZIP".',
          color: "orange",
          autoClose: 8000,
        });
      } else if (status === 404) {
        notifications.show({
          title: "Comprobante no encontrado",
          message:
            errMsg ||
            'No se encontró el comprobante en SUNAT. Verifica los datos o usa "Importar XML/ZIP".',
          color: "orange",
        });
      } else if (status === 401) {
        notifications.show({
          title: "No autorizado en SUNAT",
          message:
            errMsg ||
            'Verifica las credenciales SOL de la empresa o usa "Importar XML/ZIP".',
          color: "red",
        });
      } else {
        notifications.show({
          title: "Error al traer ítems desde SUNAT",
          message:
            errMsg ||
            'No se pudieron obtener los ítems desde SUNAT. Puedes usar "Importar XML/ZIP".',
          color: "red",
        });
      }
    } finally {
      setFetchingSunatItems(false);
    }
  };

  const handleImportXmlZipFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () =>
          reject(new Error("No se pudo leer el archivo XML/ZIP seleccionado."));
        reader.readAsDataURL(file);
      });
      const base64Content = dataUrl.includes(",")
        ? dataUrl.split(",", 2)[1]
        : dataUrl.replace(/^data:.*;base64,/, "");

      const res = await apiRequest("/services/parse-invoice-xml", {
        method: "POST",
        body: JSON.stringify({
          content: base64Content,
          is_base64: true,
        }),
      });
      const parsed = res?.data ?? res;
      if (!parsed || typeof parsed !== "object") {
        throw new Error("No se pudo interpretar el contenido del XML/ZIP.");
      }

      const itemCount = applyParsedInvoiceToDespatch(parsed);
      if (itemCount > 0) {
        notifications.show({
          title: "Archivo XML/ZIP importado",
          message: `Se cargaron ${itemCount} ítem(s) desde ${file.name}.`,
          color: "green",
        });
      } else {
        notifications.show({
          title: "XML/ZIP procesado sin ítems",
          message: `Se leyó ${file.name}, pero no se encontraron ítems para cargar.`,
          color: "orange",
        });
      }
    } catch (err: unknown) {
      notifications.show({
        title: "Error al importar XML/ZIP",
        message:
          (err instanceof Error && err.message) ||
          "No se pudo procesar el archivo XML/ZIP seleccionado.",
        color: "red",
      });
    }
  };

  const syncTotalWeightFromItems = (nextItems: any[]) => {
    if (
      nextItems.length > 0 &&
      nextItems.every((it) => it.unit_code === "KGM" || it.unit_code === "TNE")
    ) {
      const sum = nextItems.reduce((acc, it) => {
        const q = Number(it.quantity) || 0;
        if (weightUnit === "KGM") {
          return acc + (it.unit_code === "TNE" ? q * 1000 : q);
        }
        return acc + (it.unit_code === "KGM" ? q / 1000 : q);
      }, 0);
      if (sum > 0) {
        setTotalWeight(Number(sum.toFixed(3)));
      }
    }
  };

  const handleAddItem = () => {
    const next = [
      ...items,
      {
        internal_code: "",
        description: "Mineral en bruto sin procesar",
        unit_code: weightUnit === "KGM" ? "KGM" : "TNE",
        quantity: 1,
      },
    ];
    setItems(next);
    syncTotalWeightFromItems(next);
  };

  const handleRemoveItem = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    setItems(next);
    syncTotalWeightFromItems(next);
  };

  const handleSubmit = async () => {
    if (!activeCompany) return;
    const cleanSeries = series.trim().toUpperCase();
    if (typeCode === "09" && !/^T[A-Z0-9]{3}$/.test(cleanSeries)) {
      notifications.show({
        title: "Serie inválida",
        message:
          "La serie de GRE Remitente (09) debe iniciar con T y tener 4 caracteres (ej. T001).",
        color: "red",
      });
      return;
    }
    if (typeCode === "31" && !/^V[A-Z0-9]{3}$/.test(cleanSeries)) {
      notifications.show({
        title: "Serie inválida",
        message:
          "La serie de GRE Transportista (31) debe iniciar con V y tener 4 caracteres (ej. V001).",
        color: "red",
      });
      return;
    }
    if (
      typeCode === "31" &&
      (!shipperDocNumber.trim() || !shipperName.trim())
    ) {
      notifications.show({
        title: "Faltan datos",
        message: "Ingrese los datos del remitente (cargador)",
        color: "red",
      });
      return;
    }
    if (!recipientRuc.trim() || !recipientName.trim()) {
      notifications.show({
        title: "Faltan datos",
        message: "Ingrese los datos del destinatario",
        color: "red",
      });
      return;
    }
    if (!originUbigeo || !originAddress || !destUbigeo || !destAddress) {
      notifications.show({
        title: "Ruta incompleta",
        message:
          "Complete el Ubigeo y Dirección tanto de Partida como de Llegada",
        color: "red",
      });
      return;
    }
    if (
      typeCode === "09" &&
      transportMode === "01" &&
      (!carrierRuc.trim() || !carrierName.trim())
    ) {
      notifications.show({
        title: "Faltan datos del transportista",
        message:
          "Ingrese el RUC y Razón Social de la empresa de transporte público",
        color: "red",
      });
      return;
    }
    if ((typeCode === "09" && transportMode === "02") || typeCode === "31") {
      if (!driverDni.trim() || !driverName.trim() || !driverLicense.trim()) {
        notifications.show({
          title: "Faltan datos del conductor",
          message:
            "Ingrese el número de documento, nombres y N° de licencia del conductor",
          color: "red",
        });
        return;
      }
      if (!vehiclePlate.trim()) {
        notifications.show({
          title: "Falta placa vehicular",
          message: "Ingrese la placa principal del vehículo",
          color: "red",
        });
        return;
      }
    }
    if (
      typeCode === "31" &&
      isSubcontracted &&
      (!subcontractorRuc.trim() || !subcontractorName.trim())
    ) {
      notifications.show({
        title: "Falta Subcontratista",
        message:
          "Ingrese el RUC y Razón Social del subcontratista o desactive la opción Subcontratación",
        color: "orange",
      });
      return;
    }

    const pdfTab = window.open("", "_blank");
    if (pdfTab) {
      pdfTab.document.write(
        "<html><head><title>Generando Guía de Remisión PDF...</title></head><body style='font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#0f172a;'><div><h3 style='margin-bottom:8px;'>Generando Guía de Remisión Electrónica PDF...</h3><p style='color:#64748b;font-size:14px;'>Registrando guía y cargando documento...</p></div></body></html>",
      );
    }

    setIsSubmitting(true);
    try {
      const cargoWeightSum = items.reduce(
        (acc, it) => acc + (Number(it.quantity) || 0),
        0,
      );
      const computedWeight =
        Number(totalWeight) > 0
          ? Number(Number(totalWeight).toFixed(3))
          : cargoWeightSum > 0
            ? Number(cargoWeightSum.toFixed(3))
            : 1;

      const payload: any = {
        company_id: activeCompany.id,
        is_test_mode: isTestMode,
        type_code: typeCode,
        series: cleanSeries,
        issue_date: issueDate,
        transfer_date: transferDate,
        total_weight: computedWeight,
        weight_unit: weightUnit || "TNE",
        is_referential_weight: isReferentialWeight,
        observations: observations.trim() || undefined,
        vehicle_certificate: vehicleCertificate.trim() || undefined,
        previous_despatch_id_to_void: editGreId ? Number(editGreId) : undefined,
        packages_count: Math.max(1, Math.floor(Number(packagesCount) || 1)),
        recipient: {
          doc_type: recipientDocType || "6",
          doc_number: recipientRuc.trim(),
          name: recipientName.trim(),
          address: recipientAddress.trim() || destAddress.trim(),
        },
        origin: {
          ubigeo: originUbigeo.trim(),
          address: originAddress.trim(),
        },
        destination: {
          ubigeo: destUbigeo.trim(),
          address: destAddress.trim(),
        },
        related_documents:
          relatedDocuments.length > 0 ? relatedDocuments : undefined,
        items: items.map((it) => ({
          internal_code: it.internal_code ? it.internal_code.trim() : undefined,
          description: it.description || "Mineral en bruto sin procesar",
          unit_code: it.unit_code,
          quantity: Number(it.quantity),
        })),
      };

      if (typeCode === "09") {
        payload.delivery_date = deliveryDate || transferDate;
        payload.transport_mode = transportMode;
        payload.transfer_reason = transferReason;
        if (
          transferReason === "02" &&
          supplierRuc.trim() &&
          supplierName.trim()
        ) {
          payload.supplier = {
            doc_type: "6",
            doc_number: supplierRuc.trim(),
            name: supplierName.trim(),
          };
        }
        if (indicatorM1L) {
          payload.indicators = ["SUNAT_Envio_IndicadorTrasladoVehiculoM1L"];
        }
        if (transportMode === "01") {
          payload.carrier = {
            doc_type: "6",
            doc_number: carrierRuc.trim(),
            name: carrierName.trim(),
            mtc: carrierMtc.trim() || undefined,
          };
        }
      } else if (typeCode === "31") {
        const indicatorsList: string[] = [];
        if (isSubcontracted) {
          indicatorsList.push("SUNAT_Envio_IndicadorTransporteSubcontratado");
        }
        payload.shipper = {
          doc_type: shipperDocType || "6",
          doc_number: shipperDocNumber.trim(),
          name: shipperName.trim(),
          address: shipperAddress.trim() || undefined,
        };
        payload.freight_payer = freightPayer;
        payload.mtc = carrierMtc.trim() || undefined;
        payload.indicators =
          indicatorsList.length > 0 ? indicatorsList : undefined;
        if (isSubcontracted && subcontractorRuc.trim()) {
          payload.subcontractor = {
            doc_type: "6",
            doc_number: subcontractorRuc.trim(),
            name: subcontractorName.trim(),
          };
        }
      }

      if (driverDni.trim() && driverName.trim()) {
        payload.driver = {
          doc_type: driverDocType || "1",
          doc_number: driverDni.trim(),
          name: driverName.trim(),
          license: driverLicense.trim(),
        };
      }

      if (vehiclePlate.trim()) {
        const cleanCert = vehicleCertificate.trim() || undefined;
        payload.vehicle = {
          plate: vehiclePlate.trim().toUpperCase(),
          secondary_plate: secondaryPlate.trim().toUpperCase() || undefined,
          certificate: cleanCert,
          tuce: cleanCert,
        };
      }

      const res = await apiRequest("/despatches", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setHasUnsavedChanges(false);
      playSunatSound("accepted");
      notifications.show({
        title: editGreId
          ? "Guía Corregida y Emitida"
          : "Guía de Remisión Emitida",
        message: editGreId
          ? `Se dio de baja la guía anterior (${replacingGreNumber}) y se emitió la nueva guía ${res.series}-${res.correlative}.`
          : `Guía ${res.series}-${res.correlative} generada. El PDF está listo para imprimir.`,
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

      navigate("/guias");
    } catch (err: any) {
      if (pdfTab) {
        pdfTab.close();
      }
      playSunatSound("error");
      notifications.show({
        title: "Error al emitir guía",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box>
      <Group justify="space-between" mb="md">
        <Group wrap="wrap">
          <Button
            variant="subtle"
            leftSection={<ArrowLeft size={16} />}
            onClick={() => {
              confirmLeaveIfDirty(() => navigate("/guias"));
            }}
          >
            Volver al Historial
          </Button>
          <div>
            <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
              {editGreId
                ? `Corregir / Reemplazar Guía (${replacingGreNumber || ""})`
                : typeCode === "31"
                  ? "Guía Electrónica — Transportista"
                  : "Guía Electrónica — Remitente"}
            </Title>
          </div>
        </Group>

        <Box
          p="xs"
          style={{
            backgroundColor: isTestMode ? "#FEF3C7" : "#F8FAFC",
            borderRadius: 8,
            border: isTestMode ? "1px solid #F59E0B" : "1px solid #E2E8F0",
          }}
        >
          <Group gap="xs">
            {isTestMode ? (
              <AlertTriangle size={18} color="#D97706" />
            ) : (
              <Info size={18} color="#64748B" />
            )}
            <div>
              <Text size="xs" fw={700} c={isTestMode ? "orange.9" : "dark.8"}>
                {isTestMode ? "MODO DE PRUEBA ACTIVO" : "MODO PRODUCCIÓN REAL"}
              </Text>
              <Text size="10px" c="dimmed">
                {isTestMode
                  ? "GRE simulada sin validez SUTRAN/SUNAT"
                  : "Declaración formal a SUNAT y SUTRAN"}
              </Text>
            </div>
            <Switch
              checked={isTestMode}
              onChange={(e) => setIsTestMode(e.currentTarget.checked)}
              color="orange"
            />
          </Group>
        </Box>
      </Group>

      {editGreId && (
        <Alert
          color="orange"
          title="Procedimiento Automático de Baja y Emisión de Nueva Guía"
          icon={<AlertTriangle size={18} />}
          mb="md"
        >
          <Text size="xs">
            Está editando los datos de la guía <b>{replacingGreNumber}</b>. Al
            confirmar la emisión, el sistema dará de baja automáticamente la
            guía anterior y emitirá una nueva guía con los datos corregidos.
          </Text>
        </Alert>
      )}

      {/* 1. Datos de la Operación y Traslado */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Title order={5} mb="sm" style={{ color: "#0F172A" }}>
          {typeCode === "31"
            ? "1. Datos de la Operación, Flete y Fechas del Traslado"
            : "1. Datos de la Operación, Modalidad y Fechas del Traslado"}
        </Title>
        <Grid>
          <Grid.Col
            span={
              typeCode === "09"
                ? { base: 12, sm: 6, md: 4, lg: 3, xl: 1.8 }
                : { base: 12, sm: 6, md: 3, lg: 2.5, xl: 2.2 }
            }
          >
            <Select
              label="Tipo de Guía"
              size="xs"
              value={typeCode}
              onChange={(val) => val && setTypeCode(val)}
              data={[
                { value: "09", label: "09 - GRE Remitente" },
                { value: "31", label: "31 - GRE Transportista" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col
            span={
              typeCode === "09"
                ? { base: 6, sm: 6, md: 2, lg: 2, xl: 1.2 }
                : { base: 6, sm: 6, md: 2, lg: 1.5, xl: 1.4 }
            }
          >
            <TextInput
              label="Serie"
              size="xs"
              value={series}
              onChange={(e) => setSeries(e.currentTarget.value.toUpperCase())}
              maxLength={4}
              description={
                nextCorrelativePreview ? (
                  <Text component="span" size="xs" fw={700} c="teal.7">
                    Próx: {nextCorrelativePreview}
                  </Text>
                ) : undefined
              }
              inputWrapperOrder={["label", "input", "description", "error"]}
            />
          </Grid.Col>
          <Grid.Col
            span={
              typeCode === "09"
                ? { base: 6, sm: 4, md: 3, lg: 2, xl: 1.5 }
                : { base: 6, sm: 4, md: 2.5, lg: 2.5, xl: 2.2 }
            }
          >
            <TextInput
              label="Fecha Emisión"
              size="xs"
              type="date"
              value={issueDate}
              onChange={(e) =>
                setIssueDate(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>
          {typeCode === "09" && (
            <Grid.Col span={{ base: 6, sm: 4, md: 3, lg: 2, xl: 1.5 }}>
              <TextInput
                label="F. Entrega al Transportista"
                size="xs"
                type="date"
                value={deliveryDate}
                onChange={(e) =>
                  setDeliveryDate(e.currentTarget.value.toUpperCase())
                }
              />
            </Grid.Col>
          )}
          <Grid.Col
            span={
              typeCode === "09"
                ? { base: 6, sm: 4, md: 3, lg: 3, xl: 1.5 }
                : { base: 6, sm: 4, md: 2.5, lg: 2.5, xl: 2.2 }
            }
          >
            <TextInput
              label="F. Inicio de Traslado"
              size="xs"
              type="date"
              value={transferDate}
              onChange={(e) =>
                setTransferDate(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>
          {typeCode === "09" ? (
            <>
              <Grid.Col span={{ base: 12, sm: 6, md: 4, lg: 5, xl: 1.8 }}>
                <Select
                  label="Modalidad de Transporte"
                  size="xs"
                  value={transportMode}
                  onChange={(val) => val && setTransportMode(val)}
                  data={[
                    { value: "01", label: "01 - Transporte Público" },
                    { value: "02", label: "02 - Transporte Privado" },
                  ]}
                  allowDeselect={false}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 6, md: 5, lg: 7, xl: 2.7 }}>
                <Select
                  label="Motivo del Traslado"
                  size="xs"
                  value={transferReason}
                  onChange={(val) => val && setTransferReason(val)}
                  data={[
                    {
                      value: "07",
                      label: "07 - Traslado de bienes para transformación",
                    },
                    { value: "02", label: "02 - Compra" },
                    {
                      value: "04",
                      label:
                        "04 - Traslado entre establecimientos de la misma empresa",
                    },
                    { value: "01", label: "01 - Venta" },
                    {
                      value: "14",
                      label: "14 - Venta sujeta a confirmación del comprador",
                    },
                    { value: "08", label: "08 - Importación" },
                    { value: "09", label: "09 - Exportación" },
                    { value: "13", label: "13 - Otros" },
                  ]}
                  allowDeselect={false}
                />
              </Grid.Col>
            </>
          ) : (
            <Grid.Col span={{ base: 12, sm: 4, md: 2, lg: 3, xl: 4 }}>
              <Select
                label="Pagador del Flete"
                size="xs"
                value={freightPayer}
                onChange={(val) => val && setFreightPayer(val)}
                data={[
                  { value: "remitente", label: "Remitente" },
                  { value: "subcontratador", label: "Subcontratador" },
                  { value: "tercero", label: "Tercero" },
                ]}
                allowDeselect={false}
              />
            </Grid.Col>
          )}
        </Grid>
      </Paper>

      {/* Remitente / Cargador (Solo para GRE Transportista 31) */}
      {typeCode === "31" && (
        <Paper
          withBorder
          p="md"
          radius="md"
          mb="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="sm" wrap="wrap" gap="xs">
            <div>
              <Title order={5} style={{ color: "#0F172A" }}>
                2A. Datos del Remitente
              </Title>
              <Text size="xs" c="dimmed">
                Persona o empresa que encarga el servicio de transporte de
                carga.
              </Text>
            </div>
          </Group>
          <Grid>
            <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2, xl: 1.5 }}>
              <Select
                label="Tipo Doc. Remitente"
                size="xs"
                value={shipperDocType}
                onChange={(val) => val && setShipperDocType(val)}
                data={[
                  { value: "6", label: "6 - RUC" },
                  { value: "1", label: "1 - DNI" },
                  { value: "4", label: "4 - Carnet de Extranjería" },
                  { value: "7", label: "7 - Pasaporte" },
                ]}
                allowDeselect={false}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 8, md: 3, lg: 2.5, xl: 2 }}>
              <TextInput
                label="N° Doc. Remitente"
                size="xs"
                placeholder={
                  shipperDocType === "6" ? "Ej. 20100070970" : "N° Documento"
                }
                value={shipperDocNumber}
                onChange={(e) =>
                  setShipperDocNumber(e.currentTarget.value.toUpperCase())
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleLookupShipper();
                  }
                }}
                rightSection={
                  (shipperDocType === "6" || shipperDocType === "1") && (
                    <Tooltip label="Buscar en SUNAT / RENIEC">
                      <ActionIcon
                        variant="filled"
                        color="amber"
                        style={{ backgroundColor: "#D97706" }}
                        onClick={() => handleLookupShipper()}
                        loading={isSearchingShipper}
                        size="xs"
                      >
                        <Search size={12} />
                      </ActionIcon>
                    </Tooltip>
                  )
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 6, lg: 3.5, xl: 4 }}>
              <TextInput
                label="Razón Social / Nombre del Remitente"
                size="xs"
                placeholder="Nombre o Razón Social del remitente"
                value={shipperName}
                onChange={(e) =>
                  setShipperName(e.currentTarget.value.toUpperCase())
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 12, lg: 4, xl: 4.5 }}>
              <TextInput
                label="Dirección del Remitente (Opcional)"
                size="xs"
                placeholder="Dirección fiscal o de referencia del remitente"
                value={shipperAddress}
                onChange={(e) =>
                  setShipperAddress(e.currentTarget.value.toUpperCase())
                }
              />
            </Grid.Col>
          </Grid>
        </Paper>
      )}

      {/* 2. Destinatario (Lista independiente de clientes, por defecto empresa emisora) */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group mb="sm" wrap="wrap" gap="md">
          <Title order={5} style={{ color: "#0F172A" }}>
            2. Datos del Destinatario
          </Title>
          <Group
            gap="xs"
            wrap="wrap"
            style={{ flex: "1 1 300px", minWidth: 0 }}
          >
            <Select
              placeholder="Seleccionar destinatario..."
              size="xs"
              clearable
              searchable
              nothingFoundMessage="No se encontraron destinatarios"
              data={[
                ...(activeCompany
                  ? [
                      {
                        value: "__company__",
                        label: `${activeCompany.ruc} - ${activeCompany.business_name} (Empresa emisora)`,
                      },
                    ]
                  : []),
                ...recipients.map((r) => ({
                  value: r.id.toString(),
                  label: `${r.doc_number} - ${r.name}`,
                })),
              ]}
              value={selectedRecipientId}
              onChange={handleSelectRecipient}
              w={{ base: "100%", sm: "auto" }}
              miw={{ sm: 240 }}
              maw={{ sm: 360 }}
              style={{ flex: "1 1 240px", minWidth: 0 }}
            />
            <Button
              size="xs"
              variant="light"
              color="teal"
              leftSection={<Plus size={14} />}
              onClick={() => setNewRecipientModal(true)}
            >
              Nuevo Destinatario
            </Button>
          </Group>
        </Group>
        <Grid>
          <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2, xl: 1.8 }}>
            <Select
              label="Tipo Doc."
              size="xs"
              value={recipientDocType}
              onChange={(val) => val && setRecipientDocType(val)}
              data={[
                { value: "6", label: "6 - RUC" },
                { value: "1", label: "1 - DNI" },
                { value: "4", label: "4 - Carnet de Extranjería" },
                { value: "7", label: "7 - Pasaporte" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8, md: 3, lg: 2.5, xl: 2.2 }}>
            <TextInput
              label="N° Documento"
              size="xs"
              placeholder={
                recipientDocType === "6" ? "Ej. 20100070970" : "N° Documento"
              }
              value={recipientRuc}
              onChange={(e) =>
                setRecipientRuc(e.currentTarget.value.toUpperCase())
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookupRecipient();
                }
              }}
              rightSection={
                (recipientDocType === "6" || recipientDocType === "1") && (
                  <Tooltip label="Buscar en SUNAT / RENIEC / Clientes">
                    <ActionIcon
                      variant="filled"
                      color="amber"
                      style={{ backgroundColor: "#D97706" }}
                      onClick={() => handleLookupRecipient()}
                      loading={isSearchingRecipient}
                      size="xs"
                    >
                      <Search size={12} />
                    </ActionIcon>
                  </Tooltip>
                )
              }
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 12, md: 6, lg: 7.5, xl: 8 }}>
            <TextInput
              label="Razón Social / Nombre Destinatario"
              size="xs"
              placeholder="Nombre o Razón Social del destinatario"
              value={recipientName}
              onChange={(e) =>
                setRecipientName(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>
        </Grid>
      </Paper>

      {/* 3. Puntos de Partida y Llegada con Ubigeo Asistido, Puntos Comunes, Molinos y Establecimientos */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group mb="sm" wrap="wrap" gap="md">
          <Title order={5} style={{ color: "#0F172A" }}>
            3. Puntos de Partida y Llegada
          </Title>
          {activeCompany && (
            <Button
              size="xs"
              variant="light"
              color="cyan"
              leftSection={<Building2 size={14} />}
              onClick={() => setEstablishmentsModalOpened(true)}
            >
              Catálogo de Establecimientos ({companyEstablishments.length})
            </Button>
          )}
        </Group>

        <Grid>
          {/* Punto de Partida (Izquierda) */}
          <Grid.Col span={{ base: 12, md: 6 }}>
            <Box
              p="sm"
              h="100%"
              style={{
                backgroundColor: "#F8FAFC",
                borderRadius: 8,
                border: "1px solid #E2E8F0",
              }}
            >
              <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
                <Text size="xs" fw={700} c="dark.8">
                  PUNTO DE PARTIDA
                </Text>
                <Group gap="xs" wrap="wrap" w="100%">
                  <Select
                    size="xs"
                    clearable
                    placeholder="Punto común (Shahuindo / Sayapullo)..."
                    data={COMMON_ORIGIN_POINTS.map((p) => ({
                      value: p.id,
                      label: p.label,
                    }))}
                    onChange={(val) => {
                      const found = COMMON_ORIGIN_POINTS.find(
                        (p) => p.id === val,
                      );
                      if (found) {
                        setOriginUbigeo(found.ubigeo);
                        setOriginAddress(found.address);
                      }
                    }}
                    style={{ flex: "1 1 190px", minWidth: 0 }}
                  />
                  {companyEstablishments.length > 0 && (
                    <Select
                      size="xs"
                      clearable
                      placeholder="Establecimiento de la empresa..."
                      data={companyEstablishments.map((est) => ({
                        value: String(est.id),
                        label: `${est.description || est.code} - ${est.address} (${resolveUbigeoFromEntity(est)})`,
                      }))}
                      onChange={(val) => {
                        const found = companyEstablishments.find(
                          (e) => String(e.id) === val,
                        );
                        if (found) {
                          setOriginAddress(found.address);
                          setOriginUbigeo(resolveUbigeoFromEntity(found));
                        }
                      }}
                      style={{ flex: "1 1 190px", minWidth: 0 }}
                    />
                  )}
                </Group>
              </Group>
              <Divider orientation="horizontal" mb={6} mt={14} />
              <UbigeoSelector
                value={originUbigeo}
                onChange={(code) => setOriginUbigeo(code)}
                size="xs"
              />
              <TextInput
                mt="xs"
                size="xs"
                label="Dirección de Partida"
                value={originAddress}
                onChange={(e) =>
                  setOriginAddress(e.currentTarget.value.toUpperCase())
                }
                placeholder="Dirección exacta del punto de partida"
              />
            </Box>
          </Grid.Col>

          {/* Punto de Llegada (Derecha - vacío por defecto; selector de Molinos + Establecimientos) */}
          <Grid.Col span={{ base: 12, md: 6 }}>
            <Box
              p="sm"
              h="100%"
              style={{
                backgroundColor: "#F8FAFC",
                borderRadius: 8,
                border: "1px solid #E2E8F0",
              }}
            >
              <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
                <Text size="xs" fw={700} c="dark.8">
                  PUNTO DE LLEGADA
                </Text>
                <Group gap="xs" wrap="wrap" w="100%">
                  <Select
                    size="xs"
                    clearable
                    placeholder="Mina / Punto común..."
                    data={COMMON_ORIGIN_POINTS.map((p) => ({
                      value: p.id,
                      label: p.label,
                    }))}
                    onChange={(val) => {
                      const found = COMMON_ORIGIN_POINTS.find(
                        (p) => p.id === val,
                      );
                      if (found) {
                        setSelectedMillId(null);
                        setDestUbigeo(found.ubigeo);
                        setDestAddress(found.address);
                      }
                    }}
                    style={{ flex: "1 1 170px", minWidth: 0 }}
                  />
                  {companyEstablishments.length > 0 && (
                    <Select
                      size="xs"
                      clearable
                      placeholder="Establecimiento..."
                      data={companyEstablishments.map((est) => ({
                        value: String(est.id),
                        label: `${est.description || est.code} - ${est.address} (${resolveUbigeoFromEntity(est)})`,
                      }))}
                      onChange={(val) => {
                        const found = companyEstablishments.find(
                          (e) => String(e.id) === val,
                        );
                        if (found) {
                          setSelectedMillId(null);
                          setDestAddress(found.address);
                          setDestUbigeo(resolveUbigeoFromEntity(found));
                        }
                      }}
                      style={{ flex: "1 1 170px", minWidth: 0 }}
                    />
                  )}
                  <Select
                    size="xs"
                    clearable
                    searchable
                    placeholder="Seleccionar Molino..."
                    value={selectedMillId}
                    data={mills.map((m) => ({
                      value: String(m.id),
                      label: `${m.name} (${m.ruc}) - ${m.ubigeo}`,
                    }))}
                    onChange={(val) => {
                      setSelectedMillId(val);
                      if (!val) return;
                      const found = mills.find((m) => String(m.id) === val);
                      if (found) {
                        setDestUbigeo(found.ubigeo);
                        setDestAddress(found.address);
                      }
                    }}
                    style={{ flex: "1 1 180px", minWidth: 0 }}
                  />
                  <Button
                    size="xs"
                    variant="light"
                    color="indigo"
                    leftSection={<Plus size={14} />}
                    onClick={() => setNewMillModal(true)}
                  >
                    Nuevo Molino
                  </Button>
                </Group>
              </Group>
              <Divider orientation="horizontal" mb={6} mt={14} />
              <UbigeoSelector
                value={destUbigeo}
                onChange={(code) => setDestUbigeo(code)}
                size="xs"
              />
              <TextInput
                mt="xs"
                size="xs"
                label="Dirección de Llegada"
                value={destAddress}
                onChange={(e) =>
                  setDestAddress(e.currentTarget.value.toUpperCase())
                }
                placeholder="Seleccione un molino/establecimiento o ingrese la dirección de llegada"
              />
            </Box>
          </Grid.Col>
        </Grid>
      </Paper>

      {/* 4. Datos del Transporte, Vehículo (con TUCE) y Conductor */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group gap="md" mb="sm" wrap="wrap">
          <Title order={5} style={{ color: "#0F172A" }}>
            {typeCode === "31"
              ? "4. Datos del Transportista Emisor, Vehículo y Conductor"
              : `4. Datos del ${
                  transportMode === "01"
                    ? "Transportista, Vehículo y Conductor"
                    : "Vehículo y Conductor"
                }`}
          </Title>
          {typeCode === "09" && transportMode === "01" && (
            <Group
              gap="xs"
              wrap="wrap"
              style={{ flex: "1 1 320px", minWidth: 0 }}
            >
              <Select
                placeholder="Seleccionar transportista registrado..."
                size="xs"
                clearable
                searchable
                nothingFoundMessage="No se encontraron transportistas"
                data={carriers.map((c) => ({
                  value: String(c.id),
                  label: `${c.name} - ${c.ruc}${c.mtc_registration ? ` (MTC: ${c.mtc_registration})` : ""}`,
                }))}
                value={selectedCarrierId}
                onChange={handleSelectCarrier}
                w={{ base: "100%", sm: "auto" }}
                miw={{ sm: 240 }}
                maw={{ sm: 380 }}
                style={{ flex: "1 1 240px", minWidth: 0 }}
              />
              <Button
                size="xs"
                variant="light"
                color="indigo"
                leftSection={<Plus size={14} />}
                onClick={() => setNewCarrierModal(true)}
              >
                Nuevo Transportista
              </Button>
              <Select
                placeholder="Seleccionar conductor registrado..."
                size="xs"
                clearable
                searchable
                nothingFoundMessage="No hay conductores registrados"
                data={drivers.map((d) => ({
                  value: d.id.toString(),
                  label: `${d.document_number ? `${d.document_number} - ` : ""}${d.full_name}${d.license_number ? ` (Lic. ${d.license_number})` : ""}`,
                }))}
                value={selectedDriverId}
                onChange={handleSelectDriver}
                w={{ base: "100%", sm: "auto" }}
                miw={{ sm: 220 }}
                maw={{ sm: 320 }}
                style={{ flex: "1 1 220px", minWidth: 0 }}
              />
              <Select
                placeholder="Seleccionar vehículo registrado..."
                size="xs"
                clearable
                searchable
                nothingFoundMessage="No hay vehículos registrados"
                data={vehicles.map((v) => ({
                  value: v.id.toString(),
                  label: `Placa: ${v.plate_number} ${v.brand ? `(${v.brand})` : ""}`,
                }))}
                value={selectedVehicleId}
                onChange={handleSelectVehicle}
                w={{ base: "100%", sm: "auto" }}
                miw={{ sm: 180 }}
                maw={{ sm: 260 }}
                style={{ flex: "1 1 180px", minWidth: 0 }}
              />
            </Group>
          )}
        </Group>

        {typeCode === "09" && (
          <>
            <Grid mb="sm">
              {transportMode === "01" && (
                <>
                  <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2.5, xl: 2 }}>
                    <TextInput
                      label="RUC Transportista"
                      size="xs"
                      value={carrierRuc}
                      onChange={(e) =>
                        setCarrierRuc(e.currentTarget.value.toUpperCase())
                      }
                      placeholder="20XXXXXXXXX"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleLookupCarrier();
                        }
                      }}
                      rightSection={
                        <Tooltip label="Buscar RUC del Transportista en SUNAT">
                          <ActionIcon
                            variant="filled"
                            color="amber"
                            style={{ backgroundColor: "#D97706" }}
                            onClick={handleLookupCarrier}
                            loading={isSearchingCarrier}
                            size="xs"
                          >
                            <Search size={12} />
                          </ActionIcon>
                        </Tooltip>
                      }
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 8, md: 5, lg: 4.5, xl: 4.5 }}>
                    <TextInput
                      label="Razón Social"
                      size="xs"
                      value={carrierName}
                      onChange={(e) =>
                        setCarrierName(e.currentTarget.value.toUpperCase())
                      }
                      placeholder="Ej. EMPRESA DE TRANSPORTES ..."
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6, md: 4, lg: 2.5, xl: 2.5 }}>
                    <TextInput
                      label="N° Registro MTC"
                      size="xs"
                      value={carrierMtc}
                      onChange={(e) =>
                        setCarrierMtc(e.currentTarget.value.toUpperCase())
                      }
                      placeholder="Ej. 1518229CNG"
                    />
                  </Grid.Col>
                </>
              )}
              {typeCode === "09" && (
                <Grid.Col span={{ base: 12, sm: 6, md: 12, lg: 2.5, xl: 3 }}>
                  <Switch
                    label="Traslado en vehículos M1 o L"
                    checked={indicatorM1L}
                    onChange={(e) => setIndicatorM1L(e.currentTarget.checked)}
                    color="amber"
                    mt={{ base: 4, lg: 22 }}
                  />
                </Grid.Col>
              )}
            </Grid>
          </>
        )}

        {typeCode === "31" && (
          <>
            <Grid mb="sm" align="flex-end">
              <Grid.Col span={{ base: 12, sm: 6, md: 3, lg: 2.5, xl: 2 }}>
                <TextInput
                  label="Registro MTC del Transportista"
                  size="xs"
                  value={carrierMtc}
                  onChange={(e) =>
                    setCarrierMtc(e.currentTarget.value.toUpperCase())
                  }
                  placeholder="Ej. 1518229CNG"
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 6, md: 3, lg: 2.5, xl: 2.5 }}>
                <Switch
                  label="Subcontratación de transporte"
                  checked={isSubcontracted}
                  onChange={(e) => setIsSubcontracted(e.currentTarget.checked)}
                  color="orange"
                  mb={6}
                />
              </Grid.Col>
              {isSubcontracted && (
                <>
                  <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2.5, xl: 2.2 }}>
                    <TextInput
                      label="RUC Subcontratista"
                      size="xs"
                      placeholder="20XXXXXXXXX"
                      value={subcontractorRuc}
                      onChange={(e) =>
                        setSubcontractorRuc(e.currentTarget.value.toUpperCase())
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleLookupSubcontractor();
                        }
                      }}
                      rightSection={
                        <Tooltip label="Buscar RUC del Subcontratista en SUNAT">
                          <ActionIcon
                            variant="filled"
                            color="amber"
                            style={{ backgroundColor: "#D97706" }}
                            onClick={() => handleLookupSubcontractor()}
                            loading={isSearchingSubcontractor}
                            size="xs"
                          >
                            <Search size={12} />
                          </ActionIcon>
                        </Tooltip>
                      }
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 8, md: 3, lg: 4.5, xl: 5.3 }}>
                    <TextInput
                      label="Razón Social del Subcontratista"
                      size="xs"
                      placeholder="Nombre o Razón Social del subcontratista"
                      value={subcontractorName}
                      onChange={(e) =>
                        setSubcontractorName(
                          e.currentTarget.value.toUpperCase(),
                        )
                      }
                    />
                  </Grid.Col>
                </>
              )}
            </Grid>
          </>
        )}

        <Grid>
          <Grid.Col span={{ base: 6, sm: 4, md: 3, lg: 3, xl: 1.3 }}>
            <TextInput
              label="Placa Principal"
              size="xs"
              value={vehiclePlate}
              onChange={(e) =>
                setVehiclePlate(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. T6M809"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 4, md: 3, lg: 3, xl: 1.3 }}>
            <TextInput
              label="Placa Carreta (Opc.)"
              size="xs"
              value={secondaryPlate}
              onChange={(e) =>
                setSecondaryPlate(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. A1B999"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 4, md: 6, lg: 6, xl: 2 }}>
            <TextInput
              label="TUCE o Cert. Habilitación Vehicular"
              size="xs"
              value={vehicleCertificate}
              onChange={(e) =>
                setVehicleCertificate(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. 151822921"
            />
          </Grid.Col>

          <Grid.Col span={{ base: 6, sm: 4, md: 2, lg: 2, xl: 1.4 }}>
            <Select
              label="Tipo Doc. Conductor"
              size="xs"
              value={driverDocType}
              onChange={(val) => val && setDriverDocType(val)}
              data={[
                { value: "1", label: "1 - DNI" },
                { value: "4", label: "4 - Carnet de Extranjería" },
                { value: "7", label: "7 - Pasaporte" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 4, md: 3, lg: 2.5, xl: 1.6 }}>
            <TextInput
              label="N° Doc. Conductor"
              size="xs"
              value={driverDni}
              onChange={(e) =>
                setDriverDni(e.currentTarget.value.toUpperCase())
              }
              placeholder={driverDocType === "1" ? "8 dígitos" : "N° Documento"}
              maxLength={driverDocType === "1" ? 8 : 15}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookupDriverDni();
                }
              }}
              rightSection={
                driverDocType === "1" && (
                  <Tooltip label="Buscar nombres del conductor por DNI">
                    <ActionIcon
                      variant="filled"
                      color="amber"
                      style={{ backgroundColor: "#D97706" }}
                      onClick={handleLookupDriverDni}
                      loading={isSearchingDriver}
                      size="xs"
                    >
                      <Search size={12} />
                    </ActionIcon>
                  </Tooltip>
                )
              }
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2.5, xl: 1.4 }}>
            <TextInput
              label="N° Licencia Conducir"
              size="xs"
              value={driverLicense}
              onChange={(e) =>
                setDriverLicense(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. D45892314"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 12, md: 4, lg: 5, xl: 3 }}>
            <TextInput
              label="Nombres y Apellidos del Conductor"
              size="xs"
              value={driverName}
              onChange={(e) =>
                setDriverName(e.currentTarget.value.toUpperCase())
              }
              placeholder="Nombre completo del chofer"
            />
          </Grid.Col>
        </Grid>
      </Paper>

      {/* Sección de Documentos Relacionados (disponible para todos los motivos; en Compra 02 de GRE 09 incluye Proveedor y Compras) */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{
          backgroundColor:
            typeCode === "09" && transferReason === "02"
              ? "#F0F9FF"
              : "#FFFFFF",
          borderColor:
            typeCode === "09" && transferReason === "02"
              ? "#BAE6FD"
              : undefined,
        }}
      >
        <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
          <Title
            order={5}
            style={{
              color:
                typeCode === "09" && transferReason === "02"
                  ? "#0369A1"
                  : "#0F172A",
            }}
          >
            {typeCode === "09" && transferReason === "02"
              ? "Datos del Proveedor y Documentos Relacionados (Compra)"
              : "Documentos Relacionados a la Guía (Opcional)"}
          </Title>
          {typeCode === "09" && transferReason === "02" && (
            <Button
              size="xs"
              variant="light"
              color="blue"
              leftSection={<RefreshCw size={14} />}
              loading={syncingPurchases}
              onClick={handleSyncPurchasesFromHaniafacs}
            >
              Sincronizar Compras desde Haniafacs
            </Button>
          )}
        </Group>

        {typeCode === "09" && transferReason === "02" && (
          <Grid mb="sm">
            <Grid.Col span={{ base: 12, sm: 5, md: 3.5 }}>
              <TextInput
                label="RUC del Proveedor"
                size="xs"
                placeholder="20XXXXXXXXX"
                value={supplierRuc}
                onChange={(e) =>
                  setSupplierRuc(e.currentTarget.value.toUpperCase())
                }
                rightSection={
                  <ActionIcon
                    size="xs"
                    variant="filled"
                    color="blue"
                    loading={isSearchingSupplier}
                    onClick={handleLookupSupplier}
                  >
                    <Search size={12} />
                  </ActionIcon>
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 7, md: 4.5 }}>
              <TextInput
                label="Razón Social del Proveedor"
                size="xs"
                placeholder="Nombre del proveedor"
                value={supplierName}
                onChange={(e) =>
                  setSupplierName(e.currentTarget.value.toUpperCase())
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 12, md: 4 }}>
              <Select
                label="Seleccionar Factura de Compra Registrada"
                size="xs"
                placeholder="Elegir factura para jalar proveedor e ítems..."
                searchable
                clearable
                data={availablePurchases.map((p) => ({
                  value: String(p.id),
                  label: `${p.series}-${p.correlative} | ${p.supplier_name} (${p.currency} ${formatNumber(p.total)})`,
                }))}
                onChange={handleSelectPurchaseInvoice}
              />
            </Grid.Col>
          </Grid>
        )}

        <Group
          ref={relatedDocFormRef}
          align="flex-end"
          gap="xs"
          mb="xs"
          wrap="wrap"
        >
          <Select
            label="Tipo Documento"
            size="xs"
            value={manualDocType}
            onChange={(val) => val && setManualDocType(val)}
            data={RELATED_DOC_TYPES}
            w={{ base: "100%", sm: 200 }}
            allowDeselect={false}
          />
          <TextInput
            label="Serie"
            size="xs"
            placeholder="F001"
            value={manualDocSeries}
            onChange={(e) =>
              setManualDocSeries(e.currentTarget.value.toUpperCase())
            }
            w={{ base: "45%", sm: 100 }}
          />
          <TextInput
            label="Número"
            size="xs"
            placeholder="00001234"
            value={manualDocCorr}
            onChange={(e) =>
              setManualDocCorr(e.currentTarget.value.toUpperCase())
            }
            w={{ base: "48%", sm: 130 }}
          />
          <TextInput
            label="RUC Emisor (Opc.)"
            size="xs"
            placeholder={activeCompany?.ruc || "20XXXXXXXXX"}
            value={manualDocIssuerRuc}
            onChange={(e) =>
              setManualDocIssuerRuc(e.currentTarget.value.toUpperCase())
            }
            w={{ base: "100%", sm: 140 }}
          />
          <Button
            size="xs"
            variant={editingRelatedDocIndex !== null ? "filled" : "outline"}
            color="blue"
            leftSection={<FilePlus size={14} />}
            loading={fetchingSunatItems}
            onClick={handleAddRelatedDoc}
          >
            {editingRelatedDocIndex !== null
              ? "Guardar Documento"
              : "Agregar Documento"}
          </Button>
          {editingRelatedDocIndex !== null && (
            <Button
              size="xs"
              variant="subtle"
              color="gray"
              onClick={() => {
                setEditingRelatedDocIndex(null);
                setManualDocCorr("");
                setManualDocIssuerRuc("");
              }}
            >
              Cancelar
            </Button>
          )}
          <input
            ref={xmlFileInputRef}
            type="file"
            accept=".xml,.zip"
            style={{ display: "none" }}
            onChange={handleImportXmlZipFile}
          />
        </Group>

        {relatedDocuments.length > 0 && (
          <Group gap="xs" mt="xs" wrap="wrap">
            <Text size="xs" fw={700} c="blue.9">
              Documentos asociados:
            </Text>
            {relatedDocuments.map((rd, idx) => {
              const issuerSummary =
                rd.supplier_name && rd.supplier_ruc
                  ? `${rd.supplier_ruc} - ${rd.supplier_name}`
                  : rd.supplier_name || rd.supplier_ruc || "";
              const badgeDisplayIssuer =
                rd.supplier_name || rd.supplier_ruc || "";
              return (
                <Tooltip
                  key={idx}
                  disabled={!issuerSummary}
                  label={issuerSummary}
                  withArrow
                >
                  <Badge
                    color={editingRelatedDocIndex === idx ? "indigo" : "blue"}
                    variant="filled"
                    size="lg"
                    style={{ textTransform: "none" }}
                    rightSection={
                      <Group gap={4} wrap="nowrap" ml={4}>
                        <ActionIcon
                          size="xs"
                          color="white"
                          variant="transparent"
                          title="Editar documento"
                          onClick={() => handleEditRelatedDoc(idx)}
                        >
                          <Pencil size={12} />
                        </ActionIcon>
                        <ActionIcon
                          size="xs"
                          color="white"
                          variant="transparent"
                          title="Quitar documento"
                          onClick={() => {
                            setRelatedDocuments((prev) =>
                              prev.filter((_, i) => i !== idx),
                            );
                            if (editingRelatedDocIndex === idx) {
                              setEditingRelatedDocIndex(null);
                            } else if (
                              editingRelatedDocIndex !== null &&
                              editingRelatedDocIndex > idx
                            ) {
                              setEditingRelatedDocIndex(
                                editingRelatedDocIndex - 1,
                              );
                            }
                          }}
                        >
                          ×
                        </ActionIcon>
                      </Group>
                    }
                  >
                    {rd.type_name || "Doc"}{" "}
                    {rd.number || `${rd.series}-${rd.correlative}`}
                    {badgeDisplayIssuer ? ` (${badgeDisplayIssuer})` : ""}
                  </Badge>
                </Tooltip>
              );
            })}
          </Group>
        )}
      </Paper>

      {/* 5. Bienes Transportados, Peso Referencial y Observaciones */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Title order={5} style={{ color: "#0F172A" }}>
          5. Bienes Transportados y Peso de la Carga
        </Title>

        <Grid mb="sm" align="flex-end">
          <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2, xl: 1.5 }}>
            <NumberInput
              label="Peso Bruto Total"
              size="xs"
              min={0.001}
              value={totalWeight}
              onChange={(val) => setTotalWeight(Number(val) || 0)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 4, md: 3, lg: 2.5, xl: 2 }}>
            <Select
              label="Unidad de Medida"
              size="xs"
              value={weightUnit}
              onChange={(val) => val && setWeightUnit(val)}
              data={[
                { value: "KGM", label: "KGM - Kilogramos" },
                { value: "TNE", label: "TNE - Toneladas" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 4, md: 2, lg: 2, xl: 1.5 }}>
            <NumberInput
              label="N° de Bultos"
              size="xs"
              min={1}
              allowDecimal={false}
              value={packagesCount}
              onChange={(val) =>
                setPackagesCount(Math.max(1, Math.floor(Number(val) || 1)))
              }
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 6, md: 2, lg: 3, xl: 2.5 }}>
            <Switch
              label="El peso es referencial"
              checked={isReferentialWeight}
              onChange={(e) =>
                handleReferentialWeightToggle(e.currentTarget.checked)
              }
              color="orange"
              mb={6}
            />
          </Grid.Col>

          <Grid.Col
            span={{ base: 6, sm: 6, md: "content" }}
            ml={{ md: "auto" }}
            style={{ display: "flex", justifyContent: "flex-end" }}
          >
            <Button
              size="xs"
              variant="light"
              color="amber"
              leftSection={<Plus size={14} />}
              onClick={handleAddItem}
            >
              Agregar Bien
            </Button>
          </Grid.Col>
        </Grid>

        <Table.ScrollContainer minWidth={680}>
          <Table verticalSpacing="xs" striped withTableBorder withColumnBorders>
            <Table.Thead>
              <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                <Table.Th style={{ width: "14%" }}>Código (Opc)</Table.Th>
                <Table.Th>Descripción</Table.Th>
                <Table.Th style={{ width: "14%" }}>Unidad</Table.Th>
                <Table.Th style={{ width: "14%" }}>Cantidad</Table.Th>
                <Table.Th style={{ width: "5%" }}></Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((it, idx) => (
                <Table.Tr key={idx}>
                  <Table.Td>
                    <TextInput
                      size="xs"
                      placeholder="Cód. / Factura"
                      value={it.internal_code || ""}
                      onChange={(e) => {
                        const updated = [...items];
                        updated[idx].internal_code = e.currentTarget.value;
                        setItems(updated);
                      }}
                    />
                  </Table.Td>
                  <Table.Td>
                    <TextInput
                      size="xs"
                      value={it.description}
                      onChange={(e) => {
                        const updated = [...items];
                        updated[idx].description = e.currentTarget.value;
                        setItems(updated);
                      }}
                    />
                  </Table.Td>
                  <Table.Td>
                    <Select
                      size="xs"
                      value={it.unit_code}
                      onChange={(val) => {
                        const updated = [...items];
                        updated[idx].unit_code = val || "TNE";
                        setItems(updated);
                        syncTotalWeightFromItems(updated);
                      }}
                      data={
                        ["TNE", "KGM", "NIU"].includes(it.unit_code) ||
                        !it.unit_code
                          ? [
                              { value: "TNE", label: "TNE (Toneladas)" },
                              { value: "KGM", label: "KGM (Kilos)" },
                              { value: "NIU", label: "NIU (Unidades)" },
                            ]
                          : [
                              { value: "TNE", label: "TNE (Toneladas)" },
                              { value: "KGM", label: "KGM (Kilos)" },
                              { value: "NIU", label: "NIU (Unidades)" },
                              { value: it.unit_code, label: it.unit_code },
                            ]
                      }
                      allowDeselect={false}
                    />
                  </Table.Td>
                  <Table.Td>
                    <NumberInput
                      size="xs"
                      min={0.001}
                      value={it.quantity}
                      onChange={(val) => {
                        const updated = [...items];
                        updated[idx].quantity = Number(val);
                        setItems(updated);
                        syncTotalWeightFromItems(updated);
                      }}
                    />
                  </Table.Td>
                  <Table.Td ta="center">
                    <ActionIcon
                      color="red"
                      variant="subtle"
                      size="sm"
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

        <Textarea
          label="Observaciones"
          size="xs"
          placeholder="Observaciones adicionales del traslado (Si el peso es referencial, se consigna 'EL PESO ES REFERENCIAL')"
          rows={2}
          value={observations}
          onChange={(e) => setObservations(e.currentTarget.value.toUpperCase())}
        />
      </Paper>

      {/* Botón de Emisión */}
      <Group justify="flex-end">
        <Button
          size="sm"
          color="amber"
          leftSection={<Truck size={18} />}
          onClick={handleSubmit}
          loading={isSubmitting}
          style={{ backgroundColor: "#D97706" }}
        >
          {editGreId
            ? "Dar de Baja Guía Anterior y Emitir Nueva Guía Corregida"
            : "Emitir Guía de Remisión Electrónica (GRE)"}
        </Button>
      </Group>

      {/* Modal: Catálogo de Establecimientos de la Empresa */}
      {activeCompany && (
        <EstablishmentsModal
          opened={establishmentsModalOpened}
          onClose={() => {
            setEstablishmentsModalOpened(false);
            loadCompanyEstablishments(activeCompany.id);
          }}
          entityType="company"
          entityId={activeCompany.id}
          entityName={activeCompany.business_name}
        />
      )}

      {/* Modal: Nuevo Destinatario (Catálogo independiente de clientes) */}
      <Modal
        opened={newRecipientModal}
        onClose={closeNewRecipientModal}
        title="Registrar Nuevo Destinatario"
        size="lg"
        centered
      >
        <Grid>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <TextInput
              label="RUC / DNI"
              size="xs"
              placeholder="20XXXXXXXXX"
              maxLength={11}
              value={nrRuc}
              onChange={(e) => setNrRuc(e.currentTarget.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookupNewRecipient();
                }
              }}
              rightSection={
                <Tooltip label="Buscar RUC / DNI en SUNAT / RENIEC">
                  <ActionIcon
                    size="xs"
                    variant="filled"
                    color="amber"
                    style={{ backgroundColor: "#D97706" }}
                    onClick={() => handleLookupNewRecipient()}
                    loading={nrSearching}
                  >
                    <Search size={12} />
                  </ActionIcon>
                </Tooltip>
              }
              required
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8 }}>
            <TextInput
              label="Razón Social / Nombre"
              size="xs"
              placeholder="Nombre completo o razón social"
              value={nrName}
              onChange={(e) => setNrName(e.currentTarget.value.toUpperCase())}
              required
            />
          </Grid.Col>
          <Grid.Col span={12}>
            <UbigeoSelector
              value={nrUbigeo}
              onChange={(code, details) => {
                setNrUbigeo(code);
                setNrUbigeoDetails(details || null);
              }}
              size="xs"
            />
          </Grid.Col>
          <Grid.Col span={12}>
            <TextInput
              label="Domicilio Fiscal / Dirección"
              size="xs"
              placeholder="Dirección fiscal del destinatario"
              value={nrAddress}
              onChange={(e) =>
                setNrAddress(e.currentTarget.value.toUpperCase())
              }
            />
          </Grid.Col>
        </Grid>
        <Group justify="flex-end" mt="md">
          <Button size="xs" variant="default" onClick={closeNewRecipientModal}>
            Cancelar
          </Button>
          <Button
            size="xs"
            color="teal"
            loading={nrSaving}
            onClick={handleSaveNewRecipient}
          >
            Guardar Destinatario
          </Button>
        </Group>
      </Modal>

      {/* Modal: Nuevo Transportista */}
      <Modal
        opened={newCarrierModal}
        onClose={closeNewCarrierModal}
        title="Registrar Nuevo Transportista"
        size="lg"
        centered
      >
        <Grid>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <TextInput
              label="RUC"
              size="xs"
              placeholder="20XXXXXXXXX"
              maxLength={11}
              value={ncRuc}
              onChange={(e) => setNcRuc(e.currentTarget.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookupNewCarrierRuc();
                }
              }}
              rightSection={
                <Tooltip label="Buscar RUC en SUNAT">
                  <ActionIcon
                    size="xs"
                    variant="filled"
                    color="amber"
                    style={{ backgroundColor: "#D97706" }}
                    onClick={() => handleLookupNewCarrierRuc()}
                    loading={ncSearching}
                  >
                    <Search size={12} />
                  </ActionIcon>
                </Tooltip>
              }
              required
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8 }}>
            <TextInput
              label="Razón Social"
              size="xs"
              placeholder="Razón social o nombre del transportista"
              value={ncName}
              onChange={(e) => setNcName(e.currentTarget.value.toUpperCase())}
              required
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 6 }}>
            <TextInput
              label="N° Registro MTC (Opcional)"
              size="xs"
              placeholder="Ej. 1518229CNG"
              value={ncMtc}
              onChange={(e) => setNcMtc(e.currentTarget.value.toUpperCase())}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 6 }}>
            <Switch
              label="Establecer como transportista por defecto"
              checked={ncIsDefault}
              onChange={(e) => setNcIsDefault(e.currentTarget.checked)}
              color="indigo"
              mt={{ base: 0, sm: 22 }}
            />
          </Grid.Col>
        </Grid>
        <Group justify="flex-end" mt="md">
          <Button size="xs" variant="default" onClick={closeNewCarrierModal}>
            Cancelar
          </Button>
          <Button
            size="xs"
            color="indigo"
            loading={ncSaving}
            onClick={handleSaveNewCarrier}
          >
            Guardar Transportista
          </Button>
        </Group>
      </Modal>

      {/* Modal: Nuevo Molino (Catálogo de Molinos) */}
      <Modal
        opened={newMillModal}
        onClose={() => setNewMillModal(false)}
        title="Registrar Nuevo Molino"
        size="lg"
        centered
      >
        <Grid>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <TextInput
              label="RUC del Molino"
              size="xs"
              placeholder="20XXXXXXXXX"
              value={nmRuc}
              onChange={(e) => setNmRuc(e.currentTarget.value.toUpperCase())}
              required
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8 }}>
            <TextInput
              label="Razón Social del Molino"
              size="xs"
              placeholder="Nombre o razón social del molino"
              value={nmName}
              onChange={(e) => setNmName(e.currentTarget.value.toUpperCase())}
              required
            />
          </Grid.Col>
          <Grid.Col span={12}>
            <UbigeoSelector
              value={nmUbigeo}
              onChange={(code, details) => {
                setNmUbigeo(code);
                setNmUbigeoDetails(details || null);
              }}
              size="xs"
            />
          </Grid.Col>
          <Grid.Col span={12}>
            <TextInput
              label="Dirección del Molino"
              size="xs"
              placeholder="Dirección exacta de llegada"
              value={nmAddress}
              onChange={(e) =>
                setNmAddress(e.currentTarget.value.toUpperCase())
              }
              required
            />
          </Grid.Col>
        </Grid>
        <Group justify="flex-end" mt="md">
          <Button
            size="xs"
            variant="default"
            onClick={() => setNewMillModal(false)}
          >
            Cancelar
          </Button>
          <Button
            size="xs"
            color="indigo"
            loading={nmSaving}
            onClick={handleSaveNewMill}
          >
            Guardar Molino
          </Button>
        </Group>
      </Modal>
    </Box>
  );
};
