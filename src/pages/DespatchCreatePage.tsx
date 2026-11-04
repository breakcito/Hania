import React, { useState, useEffect } from "react";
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
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { UbigeoSelector, resolveUbigeoFromEntity } from "../components/UbigeoSelector";

export const DespatchCreatePage: React.FC = () => {
  const { activeCompany, isTestMode, setIsTestMode } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editGreId = searchParams.get("editGreId");

  const [replacingGreNumber, setReplacingGreNumber] = useState<string | null>(null);

  const [typeCode, setTypeCode] = useState<string>("09"); // 09=GRE Remitente, 31=GRE Transportista
  const [series, setSeries] = useState<string>("T001");
  const [availableSeries, setAvailableSeries] = useState<any[]>([]);
  const [issueDate, setIssueDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [transferDate, setTransferDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [deliveryDate, setDeliveryDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [transferReason, setTransferReason] = useState<string>("07"); // 07=Transformación, 02=Compra, 04=Entre establecimientos, 01=Venta
  const [transportMode, setTransportMode] = useState<string>("01"); // 01=Público, 02=Privado

  // Peso, peso referencial y observaciones
  const [totalWeight, setTotalWeight] = useState<number>(30);
  const [weightUnit, setWeightUnit] = useState<string>("TNE");
  const [isReferentialWeight, setIsReferentialWeight] = useState<boolean>(false);
  const [observations, setObservations] = useState<string>("");

  // Destinatario
  const [recipientRuc, setRecipientRuc] = useState<string>("");
  const [recipientName, setRecipientName] = useState<string>("");
  const [recipientAddress, setRecipientAddress] = useState<string>("");
  const [isSearchingRecipient, setIsSearchingRecipient] = useState<boolean>(false);

  // Proveedor y Facturas de Compra Sustentatorias (cuando motivo = 02 Compra u otros)
  const [supplierRuc, setSupplierRuc] = useState<string>("");
  const [supplierName, setSupplierName] = useState<string>("");
  const [isSearchingSupplier, setIsSearchingSupplier] = useState<boolean>(false);
  const [availablePurchases, setAvailablePurchases] = useState<any[]>([]);
  const [syncingPurchases, setSyncingPurchases] = useState<boolean>(false);
  const [relatedDocuments, setRelatedDocuments] = useState<any[]>([]);
  const [manualDocSeries, setManualDocSeries] = useState<string>("F001");
  const [manualDocCorr, setManualDocCorr] = useState<string>("");

  // Partida y Llegada + Establecimientos
  const [originUbigeo, setOriginUbigeo] = useState<string>(() =>
    resolveUbigeoFromEntity(activeCompany),
  );
  const [originAddress, setOriginAddress] = useState<string>(
    () => activeCompany?.address || "",
  );
  const [destUbigeo, setDestUbigeo] = useState<string>("150101");
  const [destAddress, setDestAddress] = useState<string>("");

  const [companyEstablishments, setCompanyEstablishments] = useState<any[]>([]);
  const [clientEstablishments, setClientEstablishments] = useState<any[]>([]);

  // Datos Transporte Público (Transportista)
  const [carrierRuc, setCarrierRuc] = useState<string>("");
  const [carrierName, setCarrierName] = useState<string>("");
  const [carrierMtc, setCarrierMtc] = useState<string>("");
  const [isSearchingCarrier, setIsSearchingCarrier] = useState<boolean>(false);
  const [selectedCarrierId, setSelectedCarrierId] = useState<string | null>(null);

  // Datos Vehículo y Conductor (Obligatorio en Privado 02, Opcional en Público 01)
  const [driverDni, setDriverDni] = useState<string>("");
  const [driverName, setDriverName] = useState<string>("");
  const [driverLicense, setDriverLicense] = useState<string>("");
  const [isSearchingDriver, setIsSearchingDriver] = useState<boolean>(false);
  const [vehiclePlate, setVehiclePlate] = useState<string>("");
  const [secondaryPlate, setSecondaryPlate] = useState<string>("");
  const [vehicleCertificate, setVehicleCertificate] = useState<string>(""); // TUCE o Certificado de Habilitación Vehicular

  // Maestros frecuentes
  const [clients, setClients] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [nextCorrelativePreview, setNextCorrelativePreview] = useState<string>("");

  // Ítems trasladados (por defecto: "Mineral en bruto sin procesar")
  const [items, setItems] = useState<any[]>([
    {
      internal_code: "",
      description: "Mineral en bruto sin procesar",
      unit_code: "TNE",
      quantity: 30,
    },
  ]);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Cargar maestros generales (clientes, choferes, vehículos)
  useEffect(() => {
    async function loadMasterCatalogs() {
      try {
        const [cList, eList, vList] = await Promise.all([
          apiRequest("/clients").catch(() => []),
          apiRequest("/employees").catch(() => []),
          apiRequest("/vehicles").catch(() => []),
        ]);
        setClients(cList || []);
        setDrivers(eList || []);
        setVehicles(vList || []);
      } catch (e) {
        console.error("Error loading master data for GRE:", e);
      }
    }
    loadMasterCatalogs();
  }, []);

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

  // Cargar establecimientos de la empresa activa y prellenar partida
  useEffect(() => {
    if (!activeCompany) return;
    if (!editGreId) {
      setOriginUbigeo(resolveUbigeoFromEntity(activeCompany));
      if (activeCompany.address) setOriginAddress(activeCompany.address);
    }
    apiRequest(
      `/establishments?entity_type=company&entity_id=${activeCompany.id}`,
    )
      .then((ests) => {
        if (Array.isArray(ests)) {
          setCompanyEstablishments(ests);
          const primary = ests.find((e) => e.is_primary) || ests[0];
          if (primary && !editGreId) {
            if (primary.address) setOriginAddress(primary.address);
            setOriginUbigeo(resolveUbigeoFromEntity(primary));
          }
        }
      })
      .catch(() => setCompanyEstablishments([]));
  }, [activeCompany, editGreId]);

  // Si el motivo es traslado entre establecimientos de la misma empresa (04), autocompletar destinatario con la misma empresa
  useEffect(() => {
    if (transferReason === "04" && activeCompany && !editGreId) {
      setRecipientRuc(activeCompany.ruc);
      setRecipientName(activeCompany.business_name);
    }
  }, [transferReason, activeCompany, editGreId]);

  // Cargar compras registradas cuando motivo es Compra (02)
  const loadPurchases = async () => {
    if (!activeCompany) return;
    try {
      const list = await apiRequest(`/purchases?company_id=${activeCompany.id}`);
      setAvailablePurchases(Array.isArray(list) ? list : []);
    } catch {
      setAvailablePurchases([]);
    }
  };

  useEffect(() => {
    if (transferReason === "02" && activeCompany) {
      loadPurchases();
    }
  }, [transferReason, activeCompany]);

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
        if (gre.recipient) {
          setRecipientRuc(gre.recipient.doc_number || "");
          setRecipientName(gre.recipient.name || "");
          setRecipientAddress(gre.recipient.address || "");
        }
        if (gre.carrier) {
          setCarrierRuc(gre.carrier.doc_number || "");
          setCarrierName(gre.carrier.name || "");
          setCarrierMtc(gre.carrier.mtc || "");
        }
        if (gre.driver) {
          setDriverDni(gre.driver.doc_number || "");
          setDriverName(gre.driver.name || "");
          setDriverLicense(gre.driver.license || "");
        }
        if (gre.vehicle) {
          setVehiclePlate(gre.vehicle.plate || "");
          setSecondaryPlate(gre.vehicle.secondary_plate || "");
          setVehicleCertificate(
            gre.vehicle_certificate || gre.vehicle.tuce || gre.vehicle.certificate || "",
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

  // Jalar destinatario y sus establecimientos
  const handleSelectRecipient = async (clientId: string | null) => {
    setSelectedClientId(clientId);
    if (!clientId) {
      setRecipientRuc("");
      setRecipientName("");
      setRecipientAddress("");
      setClientEstablishments([]);
      return;
    }
    const c = clients.find((x) => x.id.toString() === clientId);
    if (!c) return;
    setRecipientRuc(c.doc_number);
    setRecipientName(c.name);
    if (c.address) {
      setRecipientAddress(c.address);
      setDestAddress(c.address);
    }
    setDestUbigeo(resolveUbigeoFromEntity(c));

    try {
      const ests = await apiRequest(
        `/establishments?entity_type=client&entity_id=${c.id}`,
      );
      if (Array.isArray(ests) && ests.length > 0) {
        setClientEstablishments(ests);
        const primary = ests.find((e) => e.is_primary) || ests[0];
        if (primary) {
          setDestAddress(primary.address);
          setDestUbigeo(resolveUbigeoFromEntity(primary));
        }
      } else {
        setClientEstablishments([]);
      }
    } catch {
      setClientEstablishments([]);
    }
  };

  // Jalar transportista desde catálogo de clientes
  const handleSelectCarrier = (clientId: string | null) => {
    setSelectedCarrierId(clientId);
    if (!clientId) {
      setCarrierRuc("");
      setCarrierName("");
      return;
    }
    const c = clients.find((x) => x.id.toString() === clientId);
    if (!c) return;
    setCarrierRuc(c.doc_number);
    setCarrierName(c.name);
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
    setDriverDni(d.document_number);
    setDriverName(d.full_name);
    setDriverLicense(d.license_number || "");
  };

  // Buscar DNI del conductor en RENIEC (o en el padrón de choferes registrados)
  const handleLookupDriverDni = async () => {
    const cleanDni = driverDni.trim();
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
    if (v.mtc_authorization) setVehicleCertificate(v.mtc_authorization);
  };

  const handleLookupRecipient = async () => {
    const ruc = recipientRuc.trim();
    if (!ruc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el RUC del destinatario",
        color: "orange",
      });
      return;
    }
    const localClient = clients.find((c) => c.doc_number === ruc);
    if (localClient) {
      await handleSelectRecipient(localClient.id.toString());
    }
    setIsSearchingRecipient(true);
    try {
      const res = await apiRequest(`/services/ruc/${ruc}`);
      const d = res?.data || res;
      if (d) {
        setRecipientName(d.razon_social || "");
        setRecipientAddress(d.direccion || "");
        if (d.direccion && !destAddress) setDestAddress(d.direccion);
        if (d.ubigeo && d.ubigeo.length === 6) setDestUbigeo(d.ubigeo);
        notifications.show({
          title: "SUNAT",
          message: `Destinatario verificado: ${d.razon_social || ruc}`,
          color: "teal",
        });
      }
    } catch (err: any) {
      if (!localClient) {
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

  const handleLookupSupplier = async () => {
    if (!supplierRuc.trim()) return;
    setIsSearchingSupplier(true);
    try {
      const res = await apiRequest(`/services/ruc/${supplierRuc.trim()}`);
      const d = res?.data || res;
      if (d) {
        setSupplierName(d.razon_social || "");
        if (d.direccion && transferReason === "02") {
          setOriginAddress(d.direccion);
        }
        if (d.ubigeo && transferReason === "02") {
          setOriginUbigeo(d.ubigeo);
        }
        notifications.show({
          title: "Proveedor Identificado",
          message: d.razon_social,
          color: "teal",
        });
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

  const handleLookupCarrier = async () => {
    const ruc = carrierRuc.trim();
    if (!ruc) {
      notifications.show({
        title: "Atención",
        message: "Ingrese el RUC de la empresa transportista",
        color: "orange",
      });
      return;
    }
    const localClient = clients.find((c) => c.doc_number === ruc);
    if (localClient) {
      setSelectedCarrierId(localClient.id.toString());
      setCarrierName(localClient.name);
    }
    setIsSearchingCarrier(true);
    try {
      const res = await apiRequest(`/services/ruc/${ruc}`);
      const d = res?.data || res;
      if (d) {
        setCarrierName(d.razon_social || "");
        notifications.show({
          title: "Transportista Identificado",
          message: d.razon_social,
          color: "teal",
        });
      }
    } catch (err: any) {
      if (!localClient) {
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

  const handleSyncPurchasesFromFactos = async () => {
    if (!activeCompany) return;
    setSyncingPurchases(true);
    try {
      await apiRequest(`/purchases/sync-factos?company_id=${activeCompany.id}`, {
        method: "POST",
      });
      await loadPurchases();
      notifications.show({
        title: "Compras Sincronizadas",
        message: "Se actualizaron las facturas de proveedores desde Factos",
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Aviso",
        message: err.message || "No se pudo sincronizar con Factos",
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
        description: it.description || p.goods_description || "Mineral en bruto sin procesar",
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

  const handleAddManualPurchaseDoc = () => {
    if (!manualDocSeries.trim() || !manualDocCorr.trim()) {
      notifications.show({
        title: "Datos incompletos",
        message: "Ingrese serie y correlativo de la factura del proveedor",
        color: "orange",
      });
      return;
    }
    const num = `${manualDocSeries.trim().toUpperCase()}-${manualDocCorr.trim()}`;
    setRelatedDocuments([
      ...relatedDocuments,
      {
        type_code: "01",
        series: manualDocSeries.trim().toUpperCase(),
        correlative: manualDocCorr.trim(),
        number: num,
        supplier_ruc: supplierRuc.trim() || undefined,
        supplier_name: supplierName.trim() || undefined,
      },
    ]);
    setManualDocCorr("");
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        internal_code: "",
        description: "Mineral en bruto sin procesar",
        unit_code: "TNE",
        quantity: 1,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!activeCompany) return;
    if (!recipientRuc || !recipientName) {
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
        message: "Complete el Ubigeo y Dirección tanto de Partida como de Llegada",
        color: "red",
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
      const payload: any = {
        company_id: activeCompany.id,
        is_test_mode: isTestMode,
        type_code: typeCode,
        series: series,
        issue_date: issueDate,
        transfer_date: transferDate,
        delivery_date: deliveryDate || transferDate,
        transport_mode: transportMode,
        transfer_reason: transferReason,
        total_weight: totalWeight,
        weight_unit: weightUnit,
        is_referential_weight: isReferentialWeight,
        observations: observations.trim() || undefined,
        vehicle_certificate: vehicleCertificate.trim() || undefined,
        previous_despatch_id_to_void: editGreId ? Number(editGreId) : undefined,
        packages_count: 1,
        recipient: {
          doc_type: "6",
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

      if (transportMode === "01") {
        payload.carrier = {
          doc_type: "6",
          doc_number: carrierRuc.trim(),
          name: carrierName.trim(),
          mtc: carrierMtc.trim() || undefined,
        };
      }

      if (driverDni.trim() && driverName.trim()) {
        payload.driver = {
          doc_type: "1",
          doc_number: driverDni.trim(),
          name: driverName.trim(),
          license: driverLicense.trim(),
        };
      }

      if (vehiclePlate.trim()) {
        payload.vehicle = {
          plate: vehiclePlate.trim().toUpperCase(),
          secondary_plate: secondaryPlate.trim().toUpperCase() || undefined,
          tuce: vehicleCertificate.trim() || undefined,
        };
      }

      const res = await apiRequest("/despatches", {
        method: "POST",
        body: JSON.stringify(payload),
      });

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

      navigate("/guias-remision");
    } catch (err: any) {
      if (pdfTab) {
        pdfTab.close();
      }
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
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            {editGreId
              ? `Corregir / Reemplazar Guía (${replacingGreNumber || ""})`
              : typeCode === "31"
                ? "Guía Electrónica — Transportista"
                : "Guía Electrónica — Remitente"}
          </Title>
        </div>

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
          1. Datos de la Operación, Modalidad y Fechas del Traslado
        </Title>
        <Grid>
          <Grid.Col span={{ base: 12, sm: 2.5 }}>
            <Select
              label="Tipo de Guía"
              value={typeCode}
              onChange={(val) => val && setTypeCode(val)}
              data={[
                { value: "09", label: "09 - GRE Remitente" },
                { value: "31", label: "31 - GRE Transportista" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 1.5 }}>
            <TextInput
              label="Serie"
              value={series}
              onChange={(e) => setSeries(e.currentTarget.value.toUpperCase())}
              maxLength={4}
              description={
                nextCorrelativePreview ? (
                  <Text component="span" size="xs" fw={700} c="teal.7">
                    Próximo: {series}-{nextCorrelativePreview}
                  </Text>
                ) : undefined
              }
              inputWrapperOrder={["label", "input", "description", "error"]}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 2 }}>
            <TextInput
              label="Fecha Emisión"
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.currentTarget.value)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <TextInput
              label="Fecha Entrega al Transportista"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.currentTarget.value)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <TextInput
              label="Fecha Inicio de Traslado"
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.currentTarget.value)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <Select
              label="Modalidad de Transporte"
              value={transportMode}
              onChange={(val) => val && setTransportMode(val)}
              data={[
                { value: "01", label: "01 - Transporte Público" },
                { value: "02", label: "02 - Transporte Privado" },
              ]}
              allowDeselect={false}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8 }}>
            <Select
              label="Motivo del Traslado (Catálogo SUNAT)"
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
        </Grid>
      </Paper>

      {/* Sección especial cuando Motivo = 02 (Compra): Proveedor y Facturas Sustentatorias */}
      {transferReason === "02" && (
        <Paper
          withBorder
          p="md"
          radius="md"
          mb="md"
          style={{ backgroundColor: "#F0F9FF", borderColor: "#BAE6FD" }}
        >
          <Group justify="space-between" mb="xs">
            <div>
              <Title order={5} style={{ color: "#0369A1" }}>
                Datos del Proveedor y Facturas de Compra que Sustentan la Carga
              </Title>
              <Text size="xs" c="dimmed">
                Identifique al proveedor y asocie una o varias facturas de compra para recuperar sus datos e ítems
              </Text>
            </div>
            <Button
              size="xs"
              variant="light"
              color="blue"
              leftSection={<RefreshCw size={14} />}
              loading={syncingPurchases}
              onClick={handleSyncPurchasesFromFactos}
            >
              Sincronizar Compras desde Factos
            </Button>
          </Group>

          <Grid mb="sm">
            <Grid.Col span={{ base: 12, sm: 3.5 }}>
              <TextInput
                label="RUC del Proveedor"
                size="xs"
                placeholder="20XXXXXXXXX"
                value={supplierRuc}
                onChange={(e) => setSupplierRuc(e.currentTarget.value)}
                rightSection={
                  <ActionIcon
                    size="sm"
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
            <Grid.Col span={{ base: 12, sm: 4.5 }}>
              <TextInput
                label="Razón Social del Proveedor"
                size="xs"
                placeholder="Nombre del proveedor"
                value={supplierName}
                onChange={(e) => setSupplierName(e.currentTarget.value)}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <Select
                label="Seleccionar Factura de Compra Registrada"
                size="xs"
                placeholder="Elegir factura para jalar proveedor e ítems..."
                searchable
                clearable
                data={availablePurchases.map((p) => ({
                  value: String(p.id),
                  label: `${p.series}-${p.correlative} | ${p.supplier_name} (${p.currency} ${Number(p.total).toFixed(2)})`,
                }))}
                onChange={handleSelectPurchaseInvoice}
              />
            </Grid.Col>
          </Grid>

          <Group align="flex-end" gap="xs" mb="xs">
            <TextInput
              label="Serie Factura Proveedor"
              size="xs"
              placeholder="F001"
              value={manualDocSeries}
              onChange={(e) =>
                setManualDocSeries(e.currentTarget.value.toUpperCase())
              }
              style={{ width: 120 }}
            />
            <TextInput
              label="Correlativo"
              size="xs"
              placeholder="00001234"
              value={manualDocCorr}
              onChange={(e) => setManualDocCorr(e.currentTarget.value)}
              style={{ width: 140 }}
            />
            <Button
              size="xs"
              variant="outline"
              color="blue"
              leftSection={<FilePlus size={14} />}
              onClick={handleAddManualPurchaseDoc}
            >
              Asociar Factura Sustentatoria
            </Button>
          </Group>

          {relatedDocuments.length > 0 && (
            <Group gap="xs" mt="xs">
              <Text size="xs" fw={700} c="blue.9">
                Facturas asociadas a la guía:
              </Text>
              {relatedDocuments.map((rd, idx) => (
                <Badge
                  key={idx}
                  color="blue"
                  variant="filled"
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="blue"
                      variant="transparent"
                      onClick={() =>
                        setRelatedDocuments(
                          relatedDocuments.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      ×
                    </ActionIcon>
                  }
                >
                  Factura {rd.number || `${rd.series}-${rd.correlative}`}
                </Badge>
              ))}
            </Group>
          )}
        </Paper>
      )}

      {/* 2. Destinatario */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="sm">
          <Title order={5} style={{ color: "#0F172A" }}>
            2. Datos del Destinatario
          </Title>
          <Select
            placeholder="Seleccionar destinatario registrado..."
            size="xs"
            clearable
            searchable
            nothingFoundMessage="No se encontraron clientes"
            data={clients.map((c) => ({
              value: c.id.toString(),
              label: `${c.doc_number} - ${c.name}`,
            }))}
            value={selectedClientId}
            onChange={handleSelectRecipient}
            style={{ width: 340 }}
          />
        </Group>
        <Grid>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <TextInput
              label="RUC Destinatario"
              placeholder="Ej. 20100070970"
              value={recipientRuc}
              onChange={(e) => setRecipientRuc(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookupRecipient();
                }
              }}
              rightSection={
                <Tooltip label="Buscar RUC en SUNAT / Clientes">
                  <ActionIcon
                    variant="filled"
                    color="amber"
                    style={{ backgroundColor: "#D97706" }}
                    onClick={handleLookupRecipient}
                    loading={isSearchingRecipient}
                    size="sm"
                  >
                    <Search size={14} />
                  </ActionIcon>
                </Tooltip>
              }
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8 }}>
            <TextInput
              label="Razón Social Destinatario"
              placeholder="Nombre o Razón Social del destinatario"
              value={recipientName}
              onChange={(e) => setRecipientName(e.currentTarget.value)}
            />
          </Grid.Col>
        </Grid>
      </Paper>

      {/* 3. Puntos de Partida y Llegada con Ubigeo Asistido y Establecimientos */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Title order={5} mb="sm" style={{ color: "#0F172A" }}>
          3. Puntos de Partida y Llegada
        </Title>

        {/* Punto de Partida */}
        <Box
          p="sm"
          mb="sm"
          style={{
            backgroundColor: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #E2E8F0",
          }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dark.8">
              PUNTO DE PARTIDA
            </Text>
            {companyEstablishments.length > 0 && (
              <Select
                size="xs"
                placeholder="Autocompletar con establecimiento de la empresa..."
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
                style={{ width: 360 }}
              />
            )}
          </Group>
          <UbigeoSelector
            value={originUbigeo}
            onChange={(code) => setOriginUbigeo(code)}
            size="xs"
          />
          <TextInput
            mt="xs"
            size="xs"
            label="Punto de Partida"
            value={originAddress}
            onChange={(e) => setOriginAddress(e.currentTarget.value)}
            placeholder="Ej. SECTOR CHagapampa Km. 18 Carabamba - Julcán"
          />
        </Box>

        {/* Punto de Llegada */}
        <Box
          p="sm"
          style={{
            backgroundColor: "#F8FAFC",
            borderRadius: 8,
            border: "1px solid #E2E8F0",
          }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dark.8">
              PUNTO DE LLEGADA
            </Text>
            {(clientEstablishments.length > 0 ||
              (transferReason === "04" && companyEstablishments.length > 0)) && (
              <Select
                size="xs"
                placeholder="Autocompletar con establecimiento de destino..."
                data={(transferReason === "04"
                  ? companyEstablishments
                  : clientEstablishments
                ).map((est) => ({
                  value: String(est.id),
                  label: `${est.description || est.code} - ${est.address} (${resolveUbigeoFromEntity(est)})`,
                }))}
                onChange={(val) => {
                  const source =
                    transferReason === "04"
                      ? companyEstablishments
                      : clientEstablishments;
                  const found = source.find((e) => String(e.id) === val);
                  if (found) {
                    setDestAddress(found.address);
                    setDestUbigeo(resolveUbigeoFromEntity(found));
                  }
                }}
                style={{ width: 360 }}
              />
            )}
          </Group>
          <UbigeoSelector
            value={destUbigeo}
            onChange={(code) => setDestUbigeo(code)}
            size="xs"
          />
          <TextInput
            mt="xs"
            size="xs"
            label="Punto de Llegada"
            value={destAddress}
            onChange={(e) => setDestAddress(e.currentTarget.value)}
            placeholder="Ej. CAR. PANAMERICANA NORTE KM. 558"
          />
        </Box>
      </Paper>

      {/* 4. Datos del Transporte, Vehículo (con TUCE) y Conductor */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="sm">
          <div>
            <Title order={5} style={{ color: "#0F172A" }}>
              4. Datos del{" "}
              {transportMode === "01"
                ? "Transportista Público, Vehículo y Conductor"
                : "Vehículo y Conductor (Transporte Privado)"}
            </Title>
            <Text size="xs" c="dimmed">
              {transportMode === "01"
                ? "Consigne los datos de la empresa de transporte público y, cuando corresponda, el vehículo (con TUCE) y conductor asignados"
                : "Seleccione o digite el vehículo (placa y TUCE/Certificado de Habilitación) y conductor"}
            </Text>
          </div>
          {transportMode === "01" && (
            <Select
              placeholder="Seleccionar transportista registrado..."
              size="xs"
              clearable
              searchable
              nothingFoundMessage="No se encontraron empresas"
              data={clients
                .filter((c) => c.doc_type === "6" || String(c.doc_number || "").length === 11)
                .map((c) => ({
                  value: c.id.toString(),
                  label: `${c.doc_number} - ${c.name}`,
                }))}
              value={selectedCarrierId}
              onChange={handleSelectCarrier}
              style={{ width: 340 }}
            />
          )}
        </Group>

        {transportMode === "01" && (
          <>
            <Grid mb="sm">
              <Grid.Col span={{ base: 12, sm: 4 }}>
                <TextInput
                  label="RUC Empresa Transportista"
                  value={carrierRuc}
                  onChange={(e) => setCarrierRuc(e.currentTarget.value)}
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
                        size="sm"
                      >
                        <Search size={14} />
                      </ActionIcon>
                    </Tooltip>
                  }
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 5 }}>
                <TextInput
                  label="Razón Social del Transportista"
                  value={carrierName}
                  onChange={(e) => setCarrierName(e.currentTarget.value)}
                  placeholder="Ej. EMPRESA DE TRANSPORTES ..."
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 3 }}>
                <TextInput
                  label="N° Registro MTC"
                  value={carrierMtc}
                  onChange={(e) => setCarrierMtc(e.currentTarget.value)}
                  placeholder="Ej. 1518229CNG"
                />
              </Grid.Col>
            </Grid>
            <Divider
              my="xs"
              label="Datos del Vehículo y Conductor (Activa indicador SUNAT de registro de vehículos y conductores)"
              labelPosition="left"
            />
          </>
        )}

        <Group justify="flex-end" mb="xs" gap="xs">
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
            style={{ width: 300 }}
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
            style={{ width: 240 }}
          />
        </Group>

        <Grid>
          <Grid.Col span={{ base: 6, sm: 2 }}>
            <TextInput
              label="Placa Principal"
              value={vehiclePlate}
              onChange={(e) =>
                setVehiclePlate(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. T6M809"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 2 }}>
            <TextInput
              label="Placa Carreta (Opc.)"
              value={secondaryPlate}
              onChange={(e) =>
                setSecondaryPlate(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. A1B999"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 3.5 }}>
            <TextInput
              label="N° de TUCE o Cert. Habilitación Vehicular"
              value={vehicleCertificate}
              onChange={(e) =>
                setVehicleCertificate(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. 151822921"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 2 }}>
            <TextInput
              label="DNI Conductor"
              value={driverDni}
              onChange={(e) => setDriverDni(e.currentTarget.value)}
              placeholder="8 dígitos"
              maxLength={8}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookupDriverDni();
                }
              }}
              rightSection={
                <Tooltip label="Buscar nombres del conductor por DNI">
                  <ActionIcon
                    variant="filled"
                    color="amber"
                    style={{ backgroundColor: "#D97706" }}
                    onClick={handleLookupDriverDni}
                    loading={isSearchingDriver}
                    size="sm"
                  >
                    <Search size={14} />
                  </ActionIcon>
                </Tooltip>
              }
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 2.5 }}>
            <TextInput
              label="N° Licencia Conducir"
              value={driverLicense}
              onChange={(e) =>
                setDriverLicense(e.currentTarget.value.toUpperCase())
              }
              placeholder="Ej. D45892314"
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 12 }}>
            <TextInput
              label="Nombres y Apellidos del Conductor"
              value={driverName}
              onChange={(e) => setDriverName(e.currentTarget.value)}
              placeholder="Nombre completo del chofer"
            />
          </Grid.Col>
        </Grid>
      </Paper>

      {/* 5. Bienes Transportados, Peso Referencial y Observaciones */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="sm">
          <div>
            <Title order={5} style={{ color: "#0F172A" }}>
              5. Bienes Transportados y Peso de la Carga
            </Title>
            <Text size="xs" c="dimmed">
              El bien por defecto es «Mineral en bruto sin procesar». Puede agregar múltiples ítems con código opcional.
            </Text>
          </div>
          <Group align="flex-end">
            <Switch
              label="El peso es referencial"
              checked={isReferentialWeight}
              onChange={(e) =>
                handleReferentialWeightToggle(e.currentTarget.checked)
              }
              color="orange"
              mb={6}
            />
            <NumberInput
              label="Peso Bruto Total"
              value={totalWeight}
              onChange={(val) => setTotalWeight(Number(val))}
              min={0.01}
              decimalScale={3}
              size="xs"
              style={{ width: 130 }}
            />
            <Select
              label="Unidad Peso"
              value={weightUnit}
              onChange={(val) => val && setWeightUnit(val)}
              data={[
                { value: "TNE", label: "TNE (Toneladas)" },
                { value: "KGM", label: "KGM (Kilogramos)" },
              ]}
              size="xs"
              style={{ width: 140 }}
              allowDeselect={false}
            />
            <Button
              size="xs"
              variant="light"
              color="amber"
              leftSection={<Plus size={14} />}
              onClick={handleAddItem}
            >
              Agregar Bien
            </Button>
          </Group>
        </Group>

        <Table verticalSpacing="xs" striped withTableBorder withColumnBorders mb="md">
          <Table.Thead>
            <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
              <Table.Th style={{ width: "18%" }}>Código (Opc)</Table.Th>
              <Table.Th style={{ width: "47%" }}>Descripción</Table.Th>
              <Table.Th style={{ width: "15%" }}>Unidad</Table.Th>
              <Table.Th style={{ width: "15%" }}>Cantidad</Table.Th>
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
                    }}
                    data={[
                      { value: "TNE", label: "TNE (Toneladas)" },
                      { value: "KGM", label: "KGM (Kilos)" },
                      { value: "NIU", label: "NIU (Unidades)" },
                    ]}
                    allowDeselect={false}
                  />
                </Table.Td>
                <Table.Td>
                  <NumberInput
                    size="xs"
                    min={0.001}
                    decimalScale={3}
                    value={it.quantity}
                    onChange={(val) => {
                      const updated = [...items];
                      updated[idx].quantity = Number(val);
                      setItems(updated);
                    }}
                  />
                </Table.Td>
                <Table.Td>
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

        <Textarea
          label="Observaciones de la Guía de Remisión"
          placeholder="Observaciones adicionales del traslado (Si el peso es referencial, se consigna 'EL PESO ES REFERENCIAL')"
          rows={2}
          value={observations}
          onChange={(e) => setObservations(e.currentTarget.value)}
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
    </Box>
  );
};
