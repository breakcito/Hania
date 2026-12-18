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
  Box,
  Divider,
  ActionIcon,
  Table,
  Checkbox,
  Badge,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Send, Search, Plus, Trash2, ArrowLeft } from "lucide-react";
import { apiRequest } from "../api/client";
import { formatLocalIsoDate, addDaysLocalIso } from "../utils/date";
import { useApp } from "../context/AppContext";
import { playSunatSound } from "../utils/sounds";
import { warnIfRucNotActiveOrHabido } from "../utils/rucValidation";
import { formatNumber } from "../utils/formatNumber";

interface NoteItemRow {
  selected: boolean;
  internal_code: string;
  description: string;
  unit_code: string;
  original_quantity: number;
  quantity: number;
  original_unit_value: number;
  unit_value: number;
  discount_amount: number;
  igv_type: string;
}

interface NoteInstallmentRow {
  number: number;
  due_date: string;
  amount: number;
}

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

const getIgvRate = (igvType?: string): number => {
  const code = String(igvType || "10").trim();
  return code === "10" || code === "17" ? 0.18 : 0;
};

const isFreeIgvType = (igvType?: string): boolean =>
  FREE_IGV_TYPES.has(String(igvType || "10").trim());

export const CreditDebitNotePage: React.FC = () => {
  const { activeCompany, isTestMode, setHasUnsavedChanges } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [noteType, setNoteType] = useState<string>("07"); // 07=Nota de Crédito, 08=Nota de Débito
  const [series, setSeries] = useState<string>("FC01");
  const [issueDate, setIssueDate] = useState<string>(() =>
    formatLocalIsoDate(),
  );
  const [currency, setCurrency] = useState<string>("PEN");

  // Documento afectado
  const [availableDocs, setAvailableDocs] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [affectedType, setAffectedType] = useState<string>("01"); // 01=Factura, 03=Boleta
  const [affectedSeries, setAffectedSeries] = useState<string>("F001");
  const [affectedCorrelative, setAffectedCorrelative] = useState<number>(1);
  const [reasonCode, setReasonCode] = useState<string>("01");
  const [reasonDesc, setReasonDesc] = useState<string>(
    "Anulación de la operación",
  );

  // Campos para motivo 03: Corrección por error en la descripción ("Dice" / "Debe decir")
  const [diceText, setDiceText] = useState<string>("");
  const [debeDecirText, setDebeDecirText] = useState<string>("");

  // Campos para motivo 02: Anulación por error en el RUC (Número de la nueva factura)
  const [newInvoiceSeries, setNewInvoiceSeries] = useState<string>("");
  const [newInvoiceCorrelative, setNewInvoiceCorrelative] =
    useState<string>("");

  // Ítems para motivos 07 (Devolución por ítem), 05 (Descuento por ítem) y 13 (Ajustes)
  const [noteItems, setNoteItems] = useState<NoteItemRow[]>([]);

  // Cuotas para motivo 13 (Ajustes - montos y/o fechas de pago)
  const [originalCreditAmount, setOriginalCreditAmount] = useState<number>(0);
  const [noteInstallments, setNoteInstallments] = useState<
    NoteInstallmentRow[]
  >([
    {
      number: 1,
      due_date: addDaysLocalIso(30),
      amount: 0,
    },
  ]);

  const [observations, setObservations] = useState<string>("");

  // Catálogos SUNAT
  const [creditReasons, setCreditReasons] = useState<any[]>([]);
  const [debitReasons, setDebitReasons] = useState<any[]>([]);

  // Cliente
  const [clientDocType, setClientDocType] = useState<string>("6");
  const [clientDocNumber, setClientDocNumber] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");

  // Monto ajustado (usado en motivos globales: 01, 02, 03, 04, 06, 08, 09, 10, ND)
  const [amount, setAmount] = useState<number>(0);
  const [standardIgvType, setStandardIgvType] = useState<string>("10");
  const [description, setDescription] = useState<string>(
    "Por anulación del comprobante",
  );

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSearchingClient, setIsSearchingClient] = useState<boolean>(false);

  const isCreditNote = noteType === "07";
  const isItemReturnMode = isCreditNote && reasonCode === "07";
  const isItemDiscountMode = isCreditNote && reasonCode === "05";
  const isValueDecreaseMode = isCreditNote && reasonCode === "09";
  const isPaymentAdjustMode = isCreditNote && reasonCode === "13";
  const isDescriptionCorrectionMode = isCreditNote && reasonCode === "03";
  const isRucErrorMode = isCreditNote && reasonCode === "02";

  const currencySymbol = currency === "PEN" ? "S/" : "$";

  const lastLookedUpClientRef = React.useRef<string>("");

  const handleSearchClient = async (overrideDoc?: unknown) => {
    const doc = (typeof overrideDoc === "string" ? overrideDoc : clientDocNumber).trim();
    if (!doc) return;
    setIsSearchingClient(true);
    try {
      if (doc.length === 11) {
        const res = await apiRequest(`/services/ruc/${doc}`);
        const d = res?.data || res;
        if (d && d.razon_social) {
          setClientName(d.razon_social);
          setClientDocType("6");
          const statusCheck = warnIfRucNotActiveOrHabido(d, doc);
          if (!statusCheck.hasWarning) {
            notifications.show({
              title: "RUC Encontrado",
              message: d.razon_social,
              color: "teal",
            });
          }
        }
      } else if (doc.length === 8) {
        const res = await apiRequest(`/services/dni/${doc}`);
        const d = res?.data || res;
        const fullName =
          d?.nombre_completo ||
          `${d?.nombres || ""} ${d?.apellido_paterno || ""}`.trim();
        if (fullName) {
          setClientName(fullName);
          setClientDocType("1");
          notifications.show({
            title: "DNI Encontrado",
            message: fullName,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "Consulta Fallida",
        message: err.message || "No se encontraron datos",
        color: "orange",
      });
    } finally {
      setIsSearchingClient(false);
    }
  };

  // Auto-búsqueda al completar 11 dígitos (RUC) o 8 dígitos (DNI)
  useEffect(() => {
    const clean = clientDocNumber.trim();
    const expectedLen = clientDocType === "6" ? 11 : clientDocType === "1" ? 8 : 0;
    if (expectedLen > 0 && clean.length === expectedLen && /^\d+$/.test(clean)) {
      const key = `${clientDocType}:${clean}`;
      if (lastLookedUpClientRef.current !== key) {
        lastLookedUpClientRef.current = key;
        handleSearchClient(clean);
      }
    }
  }, [clientDocNumber, clientDocType]);

  // Marcar proceso en curso para advertencia al salir
  useEffect(() => {
    const dirty = Boolean(selectedDocId || clientDocNumber.trim() || amount > 0);
    setHasUnsavedChanges(dirty);
    return () => setHasUnsavedChanges(false);
  }, [selectedDocId, clientDocNumber, amount, setHasUnsavedChanges]);

  // Cargar catálogos SUNAT
  useEffect(() => {
    async function loadCatalogs() {
      try {
        const cat = await apiRequest("/catalogs/sunat");
        setCreditReasons(cat.credit_note_reasons || []);
        setDebitReasons(cat.debit_note_reasons || []);
      } catch (err) {
        console.error("Error loading catalogs:", err);
      }
    }
    loadCatalogs();
  }, []);

  // Cargar comprobantes emitidos
  useEffect(() => {
    async function loadExistingDocs() {
      if (!activeCompany) return;
      try {
        const q = new URLSearchParams({
          company_id: String(activeCompany.id),
          is_test_mode: isTestMode ? "true" : "false",
        });
        const docs = await apiRequest(`/documents?${q.toString()}`);
        if (Array.isArray(docs)) {
          setAvailableDocs(
            docs.filter(
              (d) =>
                (d.type_code === "01" || d.type_code === "03") &&
                d.status !== "voided",
            ),
          );
        }
      } catch (err) {
        console.error("Error loading existing documents:", err);
      }
    }
    loadExistingDocs();
  }, [activeCompany, isTestMode]);

  const applySelectedDocument = (doc: any) => {
    const docTypeClient = doc.client_doc_type || (doc.type_code === "01" ? "6" : "1");
    lastLookedUpClientRef.current = `${docTypeClient}:${(doc.client_doc_number || "").trim()}`;
    setSelectedDocId(String(doc.id));
    setAffectedType(doc.type_code);
    setAffectedSeries(doc.series);
    setAffectedCorrelative(Number(doc.correlative));
    setNewInvoiceSeries(doc.series || "F001");
    setCurrency(doc.currency || "PEN");
    setClientDocType(
      doc.client_doc_type || (doc.type_code === "01" ? "6" : "1"),
    );
    setClientDocNumber(doc.client_doc_number || "");
    setClientName(doc.client_name || "");

    const taxable = Number(doc.total_taxable) || 0;
    const exonerated = Number(doc.total_exonerated) || 0;
    const unaffected = Number(doc.total_unaffected) || 0;
    const exportation = Number(doc.total_exportation) || 0;
    const itemsSum = Array.isArray(doc.items)
      ? doc.items.reduce(
          (acc: number, it: any) =>
            acc + (Number(it.unit_value) || 0) * (Number(it.quantity) || 0),
          0,
        )
      : 0;
    const knownBase = taxable + exonerated + unaffected + exportation;
    const baseAmt =
      knownBase > 0
        ? Number(knownBase.toFixed(2))
        : itemsSum > 0
          ? Number(itemsSum.toFixed(2))
          : Number(doc.total_igv) > 0
            ? Number((Number(doc.total || 0) / 1.18).toFixed(2))
            : Number(doc.total || 0);

    const detectedIgvType =
      doc.items?.[0]?.igv_type ||
      (exonerated > 0 && taxable === 0
        ? "20"
        : unaffected > 0 && taxable === 0
          ? "30"
          : exportation > 0 && taxable === 0
            ? "40"
            : "10");
    setStandardIgvType(detectedIgvType);
    setAmount(isCreditNote && reasonCode === "03" ? 0 : baseAmt);

    // Mapear ítems del comprobante original
    const mappedItems: NoteItemRow[] = Array.isArray(doc.items)
      ? doc.items.map((it: any) => ({
          selected: true,
          internal_code: it.internal_code || "",
          description: it.description || "",
          unit_code: it.unit_code || "NIU",
          original_quantity: Number(it.quantity) || 1,
          quantity: Number(it.quantity) || 1,
          original_unit_value: Number(it.unit_value) || 0,
          unit_value: Number(it.unit_value) || 0,
          discount_amount: 0,
          igv_type: it.igv_type || detectedIgvType,
        }))
      : [];
    setNoteItems(mappedItems);

    // Mapear cuotas del comprobante original para motivo 13
    if (Array.isArray(doc.installments) && doc.installments.length > 0) {
      const mappedInsts = doc.installments.map((inst: any, idx: number) => ({
        number: Number(inst.number) || idx + 1,
        due_date: inst.due_date || addDaysLocalIso(30),
        amount: Number(inst.amount) || 0,
      }));
      const sumInsts = mappedInsts.reduce(
        (acc: number, i: NoteInstallmentRow) => acc + i.amount,
        0,
      );
      setOriginalCreditAmount(Number(sumInsts.toFixed(2)));
      setNoteInstallments(mappedInsts);
    } else {
      const origTotal = Number(doc.total || 0);
      setOriginalCreditAmount(origTotal);
      setNoteInstallments([
        {
          number: 1,
          due_date: doc.due_date || addDaysLocalIso(30),
          amount: origTotal,
        },
      ]);
    }

    const firstItemDesc = doc.items?.[0]?.description || "";
    if (firstItemDesc) {
      setDiceText(firstItemDesc);
    }
    setDescription(
      `Ajuste de operación correspondiente a ${doc.series}-${String(doc.correlative).padStart(8, "0")}`,
    );
  };

  // Cargar parámetros de URL si viene desde el listado de comprobantes
  useEffect(() => {
    const docIdParam = searchParams.get("docId");
    const aType = searchParams.get("affectedType");
    const aSeries = searchParams.get("affectedSeries");
    const aCorr = searchParams.get("affectedCorr");
    const cDoc = searchParams.get("clientDoc");
    const cName = searchParams.get("clientName");
    const amt = searchParams.get("amount");
    const curr = searchParams.get("currency");
    const reasonParam = searchParams.get("reasonCode");

    if (reasonParam) {
      setNoteType("07");
      setReasonCode(reasonParam);
      if (reasonParam === "01") {
        setReasonDesc("Anulación de la operación");
      }
    }
    if (docIdParam) setSelectedDocId(docIdParam);
    if (aType) {
      setAffectedType(aType);
      setClientDocType(aType === "01" ? "6" : "1");
    }
    if (aSeries) {
      setAffectedSeries(aSeries);
      setNewInvoiceSeries(aSeries);
    }
    if (aCorr) setAffectedCorrelative(Number(aCorr));
    if (cDoc) setClientDocNumber(cDoc);
    if (cName) setClientName(cName);
    if (curr) setCurrency(curr);
    if (amt) {
      setAmount(Number(amt));
      setDescription(
        `Ajuste de operación correspondiente a ${aSeries || "F001"}-${String(aCorr || "1").padStart(8, "0")}`,
      );
    }
  }, [searchParams]);

  // Si llegó docId por URL y ya cargaron los documentos, aplicar sus ítems y cuotas automáticamente
  useEffect(() => {
    const docIdParam = searchParams.get("docId");
    if (docIdParam && availableDocs.length > 0 && noteItems.length === 0) {
      const found = availableDocs.find((d) => String(d.id) === docIdParam);
      if (found) applySelectedDocument(found);
    }
  }, [availableDocs, searchParams]);

  useEffect(() => {
    if (noteType === "07") {
      setSeries(affectedType === "01" ? "FC01" : "BC01");
    } else {
      setSeries(affectedType === "01" ? "FD01" : "BD01");
    }
  }, [noteType, affectedType]);

  const currentReasonsList = noteType === "07" ? creditReasons : debitReasons;

  const handleReasonChange = (codeVal: string | null) => {
    if (!codeVal) return;
    setReasonCode(codeVal);
    if (noteType === "07" && codeVal === "03") {
      setAmount(0);
    }
    const found = currentReasonsList.find((r) => r.code === codeVal);
    if (found) setReasonDesc(found.name);
  };

  // Helpers para tabla de ítems (07, 05, 13)
  const handleAddManualNoteItem = () => {
    setNoteItems((prev) => [
      ...prev,
      {
        selected: true,
        internal_code: "",
        description: "",
        unit_code: "TNE",
        original_quantity: 1,
        quantity: 1,
        original_unit_value: 0,
        unit_value: 0,
        discount_amount: 0,
        igv_type: standardIgvType || "10",
      },
    ]);
  };

  const handleUpdateNoteItem = (
    idx: number,
    field: keyof NoteItemRow,
    value: any,
  ) => {
    setNoteItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleRemoveNoteItem = (idx: number) => {
    setNoteItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Helpers para cuotas (motivo 13)
  const handleAddInstallment = () => {
    setNoteInstallments((prev) => [
      ...prev,
      {
        number: prev.length + 1,
        due_date: addDaysLocalIso(30),
        amount: 0,
      },
    ]);
  };

  const handleUpdateInstallment = (
    idx: number,
    field: keyof NoteInstallmentRow,
    value: any,
  ) => {
    setNoteInstallments((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleRemoveInstallment = (idx: number) => {
    setNoteInstallments((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((row, i) => ({ ...row, number: i + 1 })),
    );
  };

  // Cálculos dinámicos según el motivo de la Nota (sin redondeo intermedio)
  const computedBaseAmount = (() => {
    if (isPaymentAdjustMode) {
      return 0;
    }
    if (isItemReturnMode) {
      return noteItems
        .filter((it) => it.selected)
        .reduce(
          (acc, it) =>
            acc + (Number(it.quantity) || 0) * (Number(it.unit_value) || 0),
          0,
        );
    }
    if (isItemDiscountMode) {
      return noteItems
        .filter((it) => it.selected)
        .reduce((acc, it) => acc + (Number(it.discount_amount) || 0), 0);
    }
    return Number(amount || 0);
  })();

  const computedIgv = (() => {
    if (isPaymentAdjustMode) {
      return 0;
    }
    if (isItemReturnMode) {
      return noteItems
        .filter((it) => it.selected)
        .reduce((acc, it) => {
          const base =
            (Number(it.quantity) || 0) * (Number(it.unit_value) || 0);
          return acc + base * getIgvRate(it.igv_type);
        }, 0);
    }
    if (isItemDiscountMode) {
      return noteItems
        .filter((it) => it.selected)
        .reduce(
          (acc, it) =>
            acc + (Number(it.discount_amount) || 0) * getIgvRate(it.igv_type),
          0,
        );
    }
    return computedBaseAmount * getIgvRate(standardIgvType);
  })();
  const computedTotal = computedBaseAmount + computedIgv;
  const adjustedCreditTotal = noteInstallments.reduce(
    (acc, i) => acc + (Number(i.amount) || 0),
    0,
  );

  const handleSubmit = async () => {
    if (!activeCompany) return;
    if (!clientDocNumber || !clientName) {
      notifications.show({
        title: "Datos incompletos",
        message: "Complete la información del cliente receptor",
        color: "orange",
      });
      return;
    }

    if (isCreditNote && reasonCode === "03") {
      if (!diceText.trim() || !debeDecirText.trim()) {
        notifications.show({
          title: "Complete corrección de descripción",
          message:
            "Para el motivo 03 (Corrección por error en la descripción), ingrese los textos «DICE» y «DEBE DECIR».",
          color: "orange",
        });
        return;
      }
    }

    if (isItemReturnMode) {
      const chosen = noteItems.filter(
        (it) => it.selected && it.quantity > 0 && it.unit_value > 0,
      );
      if (chosen.length === 0) {
        notifications.show({
          title: "Seleccione ítems a devolver",
          message:
            "Marque al menos un ítem con cantidad y valor unitario mayor a 0.",
          color: "orange",
        });
        return;
      }
    } else if (isItemDiscountMode) {
      const chosen = noteItems.filter(
        (it) => it.selected && it.discount_amount > 0,
      );
      if (chosen.length === 0) {
        notifications.show({
          title: "Ingrese descuento por ítem",
          message:
            "Marque al menos un ítem e indique el monto de descuento mayor a 0.",
          color: "orange",
        });
        return;
      }
    } else if (isPaymentAdjustMode) {
      const validInsts = noteInstallments.filter(
        (i) => i.due_date && Number(i.amount) > 0,
      );
      if (validInsts.length === 0) {
        notifications.show({
          title: "Cuotas requeridas",
          message:
            "Para el motivo 13 (Ajustes - montos y/o fechas de pago), ingrese al menos una cuota con fecha de vencimiento y monto mayor a 0.",
          color: "orange",
        });
        return;
      }
    } else if (!isDescriptionCorrectionMode && computedBaseAmount <= 0) {
      notifications.show({
        title: "Monto inválido",
        message: "El monto ajustado debe ser mayor a 0",
        color: "orange",
      });
      return;
    }

    const pdfTab = window.open("", "_blank");
    if (pdfTab) {
      pdfTab.document.write(
        "<html><head><title>Generando Nota PDF...</title></head><body style='font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#0f172a;'><div><h3 style='margin-bottom:8px;'>Generando representación impresa PDF...</h3><p style='color:#64748b;font-size:14px;'>Registrando nota y cargando documento...</p></div></body></html>",
      );
    }

    setIsSubmitting(true);
    try {
      let payloadItems: any[] = [];

      if (isItemReturnMode) {
        payloadItems = noteItems
          .filter((it) => it.selected && it.quantity > 0 && it.unit_value > 0)
          .map((it) => {
            const base = Number(it.quantity) * Number(it.unit_value);
            const igvType = it.igv_type || "10";
            const rate = getIgvRate(igvType);
            const itemIgv = base * rate;
            const itemTotal = isFreeIgvType(igvType) ? 0 : base + itemIgv;
            return {
              internal_code: it.internal_code.trim() || undefined,
              description: it.description.trim() || "Devolución por ítem",
              unit_code: it.unit_code || "NIU",
              quantity: Number(it.quantity),
              unit_value: Number(it.unit_value),
              unit_price: Number((Number(it.unit_value) * (1 + rate)).toFixed(6)),
              igv_type: igvType,
              igv_amount: Number(itemIgv.toFixed(6)),
              total: Number(itemTotal.toFixed(6)),
            };
          });
      } else if (isItemDiscountMode) {
        payloadItems = noteItems
          .filter((it) => it.selected && it.discount_amount > 0)
          .map((it) => {
            const disc = Number(it.discount_amount);
            const igvType = it.igv_type || "10";
            const rate = getIgvRate(igvType);
            const itemIgv = disc * rate;
            return {
              internal_code: it.internal_code.trim() || undefined,
              description: `Descuento por ítem: ${it.description.trim() || "Ítem"}`,
              unit_code: it.unit_code || "NIU",
              quantity: 1,
              unit_value: Number(disc.toFixed(6)),
              unit_price: Number((disc * (1 + rate)).toFixed(6)),
              igv_type: igvType,
              igv_amount: Number(itemIgv.toFixed(6)),
              total: Number((disc + itemIgv).toFixed(6)),
            };
          });
      } else if (isPaymentAdjustMode) {
        // SUNAT UBL 2.1 Motivo 13: montos tributarios en 0.00 y cuotas actualizadas en installments
        const refItems =
          noteItems.length > 0
            ? noteItems
            : [
                {
                  selected: true,
                  internal_code: "",
                  description:
                    description.trim() || "Ajuste de montos y/o fechas de pago",
                  unit_code: "ZZ",
                  original_quantity: 1,
                  quantity: 1,
                  original_unit_value: 0,
                  unit_value: 0,
                  discount_amount: 0,
                  igv_type: standardIgvType || "10",
                },
              ];
        payloadItems = refItems.map((it) => ({
          internal_code: it.internal_code.trim() || undefined,
          description:
            it.description.trim() || "Ajuste de montos y/o fechas de pago",
          unit_code: it.unit_code || "ZZ",
          quantity: Number(it.quantity) || 1,
          unit_value: 0,
          unit_price: 0,
          igv_type: it.igv_type || standardIgvType || "10",
          igv_amount: 0,
          total: 0,
        }));
      } else {
        const finalItemDescription =
          isCreditNote && reasonCode === "03"
            ? `CORRECCIÓN DE DESCRIPCIÓN — DICE: ${diceText.trim()} | DEBE DECIR: ${debeDecirText.trim()}`
            : description || reasonDesc;
        const igvType = standardIgvType || "10";
        const rate = getIgvRate(igvType);
        const itemIgv = computedBaseAmount * rate;
        const itemTotal = isFreeIgvType(igvType)
          ? 0
          : computedBaseAmount + itemIgv;
        payloadItems = [
          {
            description: finalItemDescription,
            unit_code: "ZZ",
            quantity: 1,
            unit_value: computedBaseAmount,
            unit_price: Number((computedBaseAmount * (1 + rate)).toFixed(4)),
            igv_type: igvType,
            igv_amount: Number(itemIgv.toFixed(6)),
            total: Number(itemTotal.toFixed(6)),
          },
        ];
      }

      const newInvoiceNumber =
        isRucErrorMode &&
        newInvoiceSeries.trim() &&
        newInvoiceCorrelative.trim()
          ? `${newInvoiceSeries.trim().toUpperCase()}-${newInvoiceCorrelative.trim()}`
          : undefined;

      const payload: any = {
        company_id: activeCompany.id,
        is_test_mode: isTestMode,
        type_code: noteType,
        series: series,
        issue_date: issueDate,
        currency: currency,
        payment_method: isPaymentAdjustMode ? "credito" : "contado",
        observations: observations.trim() || undefined,
        note: {
          affected_type: affectedType,
          affected_series: affectedSeries,
          affected_correlative: Number(affectedCorrelative),
          code: reasonCode,
          reason: reasonDesc,
          dice:
            isCreditNote && reasonCode === "03" ? diceText.trim() : undefined,
          debe_decir:
            isCreditNote && reasonCode === "03"
              ? debeDecirText.trim()
              : undefined,
          new_invoice_number: newInvoiceNumber,
        },
        client: {
          doc_type: clientDocType,
          doc_number: clientDocNumber.trim(),
          name: clientName.trim(),
        },
        items: payloadItems,
      };

      if (isPaymentAdjustMode) {
        payload.installments = noteInstallments
          .filter((i) => i.due_date && Number(i.amount) > 0)
          .map((i, idx) => ({
            number: idx + 1,
            due_date: i.due_date,
            amount: Number(Number(i.amount).toFixed(2)),
          }));
      }

      const res = await apiRequest("/documents", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setHasUnsavedChanges(false);
      playSunatSound("accepted");
      notifications.show({
        title: "Nota Emitida",
        message: `La ${noteType === "07" ? "Nota de Crédito" : "Nota de Débito"} ${res.series}-${res.correlative} fue emitida con éxito.`,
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

      navigate("/notas-credito-debito");
    } catch (err: any) {
      if (pdfTab) {
        pdfTab.close();
      }
      notifications.show({
        title: "Error al emitir",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box>
      <Group justify="space-between" mb="sm" wrap="wrap" gap="xs">
        <Group wrap="wrap">
          <Button
            size="xs"
            variant="subtle"
            leftSection={<ArrowLeft size={16} />}
            onClick={() => navigate("/notas-credito-debito")}
          >
            Volver al Listado
          </Button>
          <div>
            <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
              Emisión de Notas de Crédito / Débito
            </Title>
          </div>
        </Group>
      </Group>

      {/* <Alert
        icon={<Info size={18} />}
        color="amber"
        title="Normativa SUNAT y Trazabilidad de Comprobantes"
        mb="md"
        radius="md"
      >
        <Text size="xs">
          La Nota de Crédito mantiene trazabilidad con el comprobante original.
          Si anula (código 01) una factura que aplicó anticipos, el saldo del
          anticipo se restituye automáticamente.
        </Text>
      </Alert> */}

      <Grid gap="sm">
        {/* Panel Izquierdo: Configuración de la Nota y Documento Afectado */}
        <Grid.Col span={{ base: 12, lg: 6 }}>
          <Paper
            withBorder
            p="sm"
            radius="md"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <Title order={5} mb="xs" style={{ color: "#1E293B" }}>
              1. Datos de la Nota y Comprobante de Referencia
            </Title>

            {availableDocs.length > 0 && (
              <Select
                size="xs"
                label="Comprobante emitido en el Sistema"
                placeholder="Buscar por serie-correlativo o cliente..."
                searchable
                clearable
                mb="xs"
                value={selectedDocId}
                data={availableDocs.map((d) => ({
                  value: String(d.id),
                  label: `${d.series}-${String(d.correlative).padStart(8, "0")} | ${d.client_name} (${d.currency} ${formatNumber(d.total)})`,
                }))}
                onChange={(val) => {
                  setSelectedDocId(val);
                  const found = availableDocs.find((d) => String(d.id) === val);
                  if (found) applySelectedDocument(found);
                }}
              />
            )}

            <Grid gap="xs" mb="xs">
              <Grid.Col span={{ base: 12, sm: 12, md: 6, lg: 12, xl: 6 }}>
                <Select
                  size="xs"
                  label="Tipo de Nota"
                  data={[
                    { value: "07", label: "Nota de Crédito Electrónica (07)" },
                    { value: "08", label: "Nota de Débito Electrónica (08)" },
                  ]}
                  value={noteType}
                  onChange={(val) => setNoteType(val || "07")}
                  required
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 6, md: 3, lg: 5, xl: 2.5 }}>
                <TextInput
                  size="xs"
                  label="Serie Asignada"
                  value={series}
                  readOnly
                  styles={{
                    input: { fontWeight: 700, backgroundColor: "#F8FAFC" },
                  }}
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 6, md: 3, lg: 7, xl: 3.5 }}>
                <Select
                  size="xs"
                  label="Moneda"
                  value={currency}
                  onChange={(val) => setCurrency(val || "PEN")}
                  data={[
                    { value: "PEN", label: "Soles (PEN)" },
                    { value: "USD", label: "Dólares (USD)" },
                  ]}
                  allowDeselect={false}
                />
              </Grid.Col>
            </Grid>

            <Divider
              my="xs"
              label="Comprobante que se Modifica"
              labelPosition="center"
            />

            <Grid gap="xs" mb="xs">
              <Grid.Col span={{ base: 12, sm: 4, md: 4, lg: 5, xl: 4.5 }}>
                <Select
                  size="xs"
                  label="Tipo"
                  data={[
                    { value: "01", label: "Factura (01)" },
                    { value: "03", label: "Boleta (03)" },
                  ]}
                  value={affectedType}
                  onChange={(val) => {
                    setAffectedType(val || "01");
                    setAffectedSeries(val === "01" ? "F001" : "B001");
                    setClientDocType(val === "01" ? "6" : "1");
                  }}
                  required
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 4, md: 4, lg: 3.5, xl: 3 }}>
                <TextInput
                  size="xs"
                  label="Serie"
                  placeholder="F001 o B001"
                  value={affectedSeries}
                  onChange={(e) =>
                    setAffectedSeries(e.currentTarget.value.toUpperCase())
                  }
                  required
                />
              </Grid.Col>
              <Grid.Col span={{ base: 6, sm: 4, md: 4, lg: 3.5, xl: 4.5 }}>
                <NumberInput
                  size="xs"
                  label="Número"
                  placeholder="Ej. 101"
                  value={affectedCorrelative}
                  onChange={(val) => setAffectedCorrelative(Number(val) || 1)}
                  min={1}
                  required
                />
              </Grid.Col>
            </Grid>

            <Select
              size="xs"
              label="Motivo"
              placeholder="Seleccione el motivo normativo"
              data={currentReasonsList.map((r) => ({
                value: r.code,
                label: `${r.code} - ${r.name}`,
              }))}
              value={reasonCode}
              onChange={handleReasonChange}
              required
              mb="xs"
            />

            {/* Motivo 02: Anulación por error en el RUC -> Número de la Nueva Factura */}
            {isRucErrorMode && (
              <Paper
                withBorder
                p="xs"
                radius="sm"
                mb="xs"
                style={{ backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }}
              >
                <Text size="xs" fw={700} c="orange.9" mb={4}>
                  Número de la Nueva Factura Electrónica (Opcional)
                </Text>
                <Text size="11px" c="dimmed" mb="xs">
                  Consigne la nueva factura solo si ya fue emitida al receptor
                  (comprador) con el RUC correcto.
                </Text>
                <Grid gap="xs">
                  <Grid.Col span={{ base: 5, sm: 4, xl: 3.5 }}>
                    <TextInput
                      size="xs"
                      label="Serie Nueva"
                      placeholder="F001"
                      maxLength={4}
                      value={newInvoiceSeries}
                      onChange={(e) =>
                        setNewInvoiceSeries(e.currentTarget.value.toUpperCase())
                      }
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 7, sm: 8, xl: 8.5 }}>
                    <TextInput
                      size="xs"
                      label="Correlativo Nuevo"
                      placeholder="Ej. 600"
                      value={newInvoiceCorrelative}
                      onChange={(e) =>
                        setNewInvoiceCorrelative(
                          e.currentTarget.value.toUpperCase(),
                        )
                      }
                    />
                  </Grid.Col>
                </Grid>
              </Paper>
            )}

            {/* Motivo 03: Corrección por error en la descripción (Dice / Debe decir) */}
            {isCreditNote && reasonCode === "03" && (
              <Paper
                withBorder
                p="xs"
                radius="sm"
                mb="xs"
                style={{ backgroundColor: "#EFF6FF" }}
              >
                <Text size="xs" fw={700} c="blue.9" mb={6}>
                  Corrección por Error en la Descripción («Dice» / «Debe decir»)
                </Text>
                <Textarea
                  size="xs"
                  label="DICE (Descripción original consignada en el comprobante)"
                  placeholder="Ej. Mineral de cobre sin procesar - Liq. E109-430"
                  rows={2}
                  value={diceText}
                  onChange={(e) =>
                    setDiceText(e.currentTarget.value.toUpperCase())
                  }
                  mb="xs"
                  required
                />
                <Textarea
                  size="xs"
                  label="DEBE DECIR (Descripción corregida)"
                  placeholder="Ej. Mineral de cobre sin procesar - Liq. E109-431"
                  rows={2}
                  value={debeDecirText}
                  onChange={(e) =>
                    setDebeDecirText(e.currentTarget.value.toUpperCase())
                  }
                  required
                />
              </Paper>
            )}

            <Grid gap="xs" mb="xs">
              <Grid.Col span={{ base: 12, sm: 8, lg: 7.5, xl: 8 }}>
                <TextInput
                  size="xs"
                  label="Sustento / Descripción del Motivo"
                  placeholder="Detalle la razón de la nota"
                  value={reasonDesc}
                  onChange={(e) =>
                    setReasonDesc(e.currentTarget.value.toUpperCase())
                  }
                  required
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 4, lg: 4.5, xl: 4 }}>
                <TextInput
                  size="xs"
                  label="Fecha de Emisión"
                  type="date"
                  value={issueDate}
                  onChange={(e) =>
                    setIssueDate(e.currentTarget.value.toUpperCase())
                  }
                  required
                />
              </Grid.Col>
            </Grid>

            <Textarea
              size="xs"
              label="Observaciones Adicionales (Opcional)"
              placeholder="Observaciones para mostrar en el PDF de la Nota..."
              rows={2}
              value={observations}
              onChange={(e) =>
                setObservations(e.currentTarget.value.toUpperCase())
              }
            />
          </Paper>
        </Grid.Col>

        {/* Panel Derecho: Receptor y Detalle/Montos según Motivo */}
        <Grid.Col span={{ base: 12, lg: 6 }}>
          <Paper
            withBorder
            p="sm"
            radius="md"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <Title order={5} mb="xs" style={{ color: "#1E293B" }}>
              2. Cliente Receptor y Detalle del Ajuste
            </Title>

            <Grid gap="xs" mb="xs">
              <Grid.Col span={{ base: 12, sm: 4, lg: 4.5, xl: 4 }}>
                <Select
                  size="xs"
                  label="Doc. Identidad"
                  data={[
                    { value: "6", label: "RUC (6)" },
                    { value: "1", label: "DNI (1)" },
                  ]}
                  value={clientDocType}
                  onChange={(val) => setClientDocType(val || "6")}
                  required
                />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 8, lg: 7.5, xl: 8 }}>
                <TextInput
                  size="xs"
                  label="Número de Documento"
                  placeholder="20XXXXXXXXX"
                  value={clientDocNumber}
                  onChange={(e) =>
                    setClientDocNumber(e.currentTarget.value.toUpperCase())
                  }
                  required
                  rightSection={
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      color="amber"
                      onClick={handleSearchClient}
                      loading={isSearchingClient}
                      title="Consultar RUC / DNI"
                    >
                      <Search size={14} />
                    </ActionIcon>
                  }
                />
              </Grid.Col>
            </Grid>

            <TextInput
              size="xs"
              label="Razón Social / Nombre Completo"
              placeholder="Nombre del cliente"
              value={clientName}
              onChange={(e) =>
                setClientName(e.currentTarget.value.toUpperCase())
              }
              required
              mb="sm"
            />

            <Divider
              my="xs"
              label={
                isItemReturnMode
                  ? "Devolución por Ítem (Elegir ítems, Cantidad y Valor)"
                  : isItemDiscountMode
                    ? "Descuento por Ítem (Solo ingresar descuento)"
                    : isValueDecreaseMode
                      ? "Disminución en el Valor"
                      : isPaymentAdjustMode
                        ? "Ajustes de Montos y/o Fechas de Pago"
                        : "Valores Monetarios"
              }
              labelPosition="center"
            />

            {/* MODO 07: DEVOLUCIÓN POR ÍTEM */}
            {isItemReturnMode && (
              <Box mb="sm">
                <Group justify="space-between" mb="xs">
                  <Text size="xs" c="dimmed">
                    Marque los ítems a devolver y edite cantidad y valor
                    unitario:
                  </Text>
                  <Button
                    size="compact-xs"
                    variant="light"
                    leftSection={<Plus size={12} />}
                    onClick={handleAddManualNoteItem}
                  >
                    + Agregar Ítem
                  </Button>
                </Group>
                <Table.ScrollContainer minWidth={520}>
                  <Table
                    verticalSpacing={4}
                    striped
                    withTableBorder
                    withColumnBorders
                  >
                    <Table.Thead>
                      <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                        <Table.Th style={{ width: 32 }}></Table.Th>
                        <Table.Th>Descripción</Table.Th>
                        <Table.Th style={{ width: 88 }}>Cant. Dev.</Table.Th>
                        <Table.Th style={{ width: 96 }}>V. Unit.</Table.Th>
                        <Table.Th style={{ width: 88, textAlign: "right" }}>
                          Importe
                        </Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {noteItems.length === 0 ? (
                        <Table.Tr>
                          <Table.Td colSpan={5}>
                            <Text size="xs" c="dimmed" ta="center" py="xs">
                              Seleccione un comprobante emitido o agregue un
                              ítem manualmente.
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      ) : (
                        noteItems.map((it, idx) => {
                          const rowTotal =
                            (Number(it.quantity) || 0) *
                            (Number(it.unit_value) || 0) *
                            (1 + getIgvRate(it.igv_type));
                          return (
                            <Table.Tr key={idx}>
                              <Table.Td>
                                <Checkbox
                                  size="xs"
                                  checked={it.selected}
                                  onChange={(e) =>
                                    handleUpdateNoteItem(
                                      idx,
                                      "selected",
                                      e.currentTarget.checked,
                                    )
                                  }
                                />
                              </Table.Td>
                              <Table.Td>
                                <TextInput
                                  size="xs"
                                  value={it.description}
                                  onChange={(e) =>
                                    handleUpdateNoteItem(
                                      idx,
                                      "description",
                                      e.currentTarget.value,
                                    )
                                  }
                                />
                              </Table.Td>
                              <Table.Td>
                                <NumberInput
                                  size="xs"
                                  min={0.000001}
                                  value={it.quantity}
                                  disabled={!it.selected}
                                  onChange={(val) =>
                                    handleUpdateNoteItem(
                                      idx,
                                      "quantity",
                                      Number(val) || 0,
                                    )
                                  }
                                />
                              </Table.Td>
                              <Table.Td>
                                <NumberInput
                                  size="xs"
                                  min={0}
                                  value={it.unit_value}
                                  disabled={!it.selected}
                                  onChange={(val) =>
                                    handleUpdateNoteItem(
                                      idx,
                                      "unit_value",
                                      Number(val) || 0,
                                    )
                                  }
                                />
                              </Table.Td>
                              <Table.Td style={{ textAlign: "right" }}>
                                <Text size="xs" fw={600}>
                                  {currencySymbol} {formatNumber(rowTotal)}
                                </Text>
                              </Table.Td>
                            </Table.Tr>
                          );
                        })
                      )}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              </Box>
            )}

            {/* MODO 05: DESCUENTO POR ÍTEM */}
            {isItemDiscountMode && (
              <Box mb="sm">
                <Group justify="space-between" mb="xs">
                  <Text size="xs" c="dimmed">
                    Marque los ítems y digite únicamente el descuento por ítem
                    (sin IGV):
                  </Text>
                  <Button
                    size="compact-xs"
                    variant="light"
                    leftSection={<Plus size={12} />}
                    onClick={handleAddManualNoteItem}
                  >
                    + Agregar Ítem
                  </Button>
                </Group>
                <Table.ScrollContainer minWidth={500}>
                  <Table
                    verticalSpacing={4}
                    striped
                    withTableBorder
                    withColumnBorders
                  >
                    <Table.Thead>
                      <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                        <Table.Th style={{ width: 34 }}></Table.Th>
                        <Table.Th>Descripción (Solo lectura)</Table.Th>
                        <Table.Th style={{ width: 70 }}>Cant.</Table.Th>
                        <Table.Th style={{ width: 125 }}>
                          Descuento ({currencySymbol})
                        </Table.Th>
                        <Table.Th style={{ width: 95, textAlign: "right" }}>
                          c/ IGV
                        </Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {noteItems.length === 0 ? (
                        <Table.Tr>
                          <Table.Td colSpan={5}>
                            <Text size="xs" c="dimmed" ta="center" py="xs">
                              Seleccione un comprobante emitido para elegir los
                              ítems a descontar.
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      ) : (
                        noteItems.map((it, idx) => {
                          const discWithIgv =
                            (Number(it.discount_amount) || 0) *
                            (1 + getIgvRate(it.igv_type));
                          return (
                            <Table.Tr key={idx}>
                              <Table.Td>
                                <Checkbox
                                  size="xs"
                                  checked={it.selected}
                                  onChange={(e) =>
                                    handleUpdateNoteItem(
                                      idx,
                                      "selected",
                                      e.currentTarget.checked,
                                    )
                                  }
                                />
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" lineClamp={2}>
                                  {it.description || "Ítem sin descripción"}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" c="dimmed">
                                  {it.original_quantity} {it.unit_code}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                <NumberInput
                                  size="xs"
                                  min={0}
                                  value={it.discount_amount}
                                  disabled={!it.selected}
                                  onChange={(val) =>
                                    handleUpdateNoteItem(
                                      idx,
                                      "discount_amount",
                                      Number(val) || 0,
                                    )
                                  }
                                />
                              </Table.Td>
                              <Table.Td style={{ textAlign: "right" }}>
                                <Text size="xs" fw={600}>
                                  {currencySymbol} {formatNumber(discWithIgv)}
                                </Text>
                              </Table.Td>
                            </Table.Tr>
                          );
                        })
                      )}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              </Box>
            )}

            {/* MODO 13: AJUSTES - MONTOS Y/O FECHAS DE PAGO */}
            {isPaymentAdjustMode && (
              <Box mb="sm">
                <Paper
                  withBorder
                  p="xs"
                  radius="sm"
                  mb="xs"
                  style={{ backgroundColor: "#F0F9FF", borderColor: "#BAE6FD" }}
                >
                  <Group justify="space-between" mb="xs" wrap="wrap">
                    <Box>
                      <Text size="xs" fw={700} c="cyan.9">
                        Información de Crédito (Monto Neto Pendiente de Pago)
                      </Text>
                      <Group gap="md" mt={4}>
                        <Badge color="gray" variant="light">
                          Dice: {currencySymbol}{" "}
                          {formatNumber(originalCreditAmount)}
                        </Badge>
                        <Badge color="teal" variant="filled">
                          Debe Decir: {currencySymbol}{" "}
                          {formatNumber(adjustedCreditTotal)}
                        </Badge>
                      </Group>
                    </Box>
                    <Button
                      size="compact-xs"
                      color="cyan"
                      variant="light"
                      leftSection={<Plus size={12} />}
                      onClick={handleAddInstallment}
                    >
                      Agregar Cuota
                    </Button>
                  </Group>

                  <Table.ScrollContainer minWidth={420}>
                    <Table
                      verticalSpacing={4}
                      striped
                      withTableBorder
                      withColumnBorders
                    >
                      <Table.Thead>
                        <Table.Tr style={{ backgroundColor: "#E0F2FE" }}>
                          <Table.Th style={{ width: 65 }}>N° Cuota</Table.Th>
                          <Table.Th>Fecha de Vencimiento</Table.Th>
                          <Table.Th style={{ width: 130 }}>
                            Monto Cuota ({currencySymbol})
                          </Table.Th>
                          <Table.Th style={{ width: 42 }}></Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {noteInstallments.map((inst, idx) => (
                          <Table.Tr key={idx}>
                            <Table.Td>
                              <Text size="xs" fw={600}>
                                Cuota {inst.number}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <TextInput
                                size="xs"
                                type="date"
                                value={inst.due_date}
                                onChange={(e) =>
                                  handleUpdateInstallment(
                                    idx,
                                    "due_date",
                                    e.currentTarget.value,
                                  )
                                }
                              />
                            </Table.Td>
                            <Table.Td>
                              <NumberInput
                                size="xs"
                                min={0.01}
                                value={inst.amount}
                                onChange={(val) =>
                                  handleUpdateInstallment(
                                    idx,
                                    "amount",
                                    Number(val) || 0,
                                  )
                                }
                              />
                            </Table.Td>
                            <Table.Td style={{ textAlign: "center" }}>
                              <ActionIcon
                                color="red"
                                variant="subtle"
                                size="xs"
                                disabled={noteInstallments.length === 1}
                                onClick={() => handleRemoveInstallment(idx)}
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

                {noteItems.length > 0 && (
                  <Box>
                    <Text size="xs" fw={600} c="dimmed" mb={4}>
                      Ítems de referencia de la factura (puede eliminar ítems):
                    </Text>
                    <Table.ScrollContainer minWidth={400}>
                      <Table
                        verticalSpacing={4}
                        striped
                        withTableBorder
                        withColumnBorders
                      >
                        <Table.Thead>
                          <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                            <Table.Th>Descripción</Table.Th>
                            <Table.Th style={{ width: 80 }}>Cant.</Table.Th>
                            <Table.Th style={{ width: 42 }}></Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {noteItems.map((it, idx) => (
                            <Table.Tr key={idx}>
                              <Table.Td>
                                <Text size="xs">{it.description}</Text>
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs">
                                  {it.quantity} {it.unit_code}
                                </Text>
                              </Table.Td>
                              <Table.Td style={{ textAlign: "center" }}>
                                <ActionIcon
                                  color="red"
                                  variant="subtle"
                                  size="xs"
                                  onClick={() => handleRemoveNoteItem(idx)}
                                >
                                  <Trash2 size={14} />
                                </ActionIcon>
                              </Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </Table.ScrollContainer>
                  </Box>
                )}
              </Box>
            )}

            {/* MODO ESTÁNDAR Y MOTIVO 09 (DISMINUCIÓN EN EL VALOR) */}
            {!isItemReturnMode &&
              !isItemDiscountMode &&
              !isPaymentAdjustMode && (
                <>
                  <Grid gap="xs" mb="xs">
                    <Grid.Col span={{ base: 12, sm: 7, lg: 7, xl: 7.5 }}>
                      <NumberInput
                        size="xs"
                        label={
                          isValueDecreaseMode
                            ? `Monto de Disminución sin IGV (${currencySymbol})`
                            : isDescriptionCorrectionMode
                              ? `Base / Monto (${currencySymbol}) — 0.00 para corrección de descripción`
                              : `Base Imponible / Valor Venta (${currencySymbol})`
                        }
                        placeholder="0.00"
                        value={amount}
                        onChange={(val) => setAmount(Number(val) || 0)}
                        min={0}
                        required={!isDescriptionCorrectionMode}
                      />
                    </Grid.Col>
                    <Grid.Col span={{ base: 12, sm: 5, lg: 5, xl: 4.5 }}>
                      <Select
                        size="xs"
                        label="Afectación IGV"
                        value={standardIgvType}
                        onChange={(val) => setStandardIgvType(val || "10")}
                        data={[
                          { value: "10", label: "10 - Gravado (18%)" },
                          { value: "20", label: "20 - Exonerado (0%)" },
                          { value: "30", label: "30 - Inafecto (0%)" },
                          { value: "40", label: "40 - Exportación (0%)" },
                        ]}
                        allowDeselect={false}
                      />
                    </Grid.Col>
                  </Grid>

                  <TextInput
                    size="xs"
                    label="Descripción del Ítem a Ajustar"
                    placeholder={
                      isValueDecreaseMode
                        ? "Ej. Disminución en el valor de la operación"
                        : "Ej. Anulación total de la operación"
                    }
                    value={description}
                    onChange={(e) =>
                      setDescription(e.currentTarget.value.toUpperCase())
                    }
                    mb="sm"
                  />
                </>
              )}

            <Paper
              p="sm"
              radius="sm"
              style={{
                backgroundColor: "#F8FAFC",
                border: "1px solid #E2E8F0",
              }}
            >
              {isPaymentAdjustMode ? (
                <>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">
                      Importe Tributario NC (Norma SUNAT Motivo 13):
                    </Text>
                    <Text size="sm" fw={600}>
                      {currencySymbol} 0.00
                    </Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="sm" fw={700} c="dark.8">
                      Nuevo Monto Neto Pendiente (Cuotas):
                    </Text>
                    <Text size="lg" fw={800} c="teal.8">
                      {currencySymbol} {formatNumber(adjustedCreditTotal)}
                    </Text>
                  </Group>
                </>
              ) : (
                <>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">
                      {standardIgvType === "20"
                        ? "Valor Exonerado:"
                        : standardIgvType === "30"
                          ? "Valor Inafecto:"
                          : standardIgvType === "40"
                            ? "Valor Exportación:"
                            : "Base / Valor:"}
                    </Text>
                    <Text size="sm" fw={600}>
                      {currencySymbol} {formatNumber(computedBaseAmount)}
                    </Text>
                  </Group>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">
                      I.G.V. (
                      {computedIgv > 0 ||
                      standardIgvType === "10" ||
                      standardIgvType === "17"
                        ? "18%"
                        : "0%"}
                      ):
                    </Text>
                    <Text size="sm" fw={600}>
                      {currencySymbol} {formatNumber(computedIgv)}
                    </Text>
                  </Group>
                  <Divider my={4} />
                  <Group justify="space-between">
                    <Text size="sm" fw={700} c="dark.8">
                      Importe Total de la Nota:
                    </Text>
                    <Text size="lg" fw={800} c="amber.9">
                      {currencySymbol} {formatNumber(computedTotal)}
                    </Text>
                  </Group>
                </>
              )}
            </Paper>

            <Button
              fullWidth
              size="sm"
              mt="sm"
              leftSection={<Send size={16} />}
              color="amber"
              style={{ backgroundColor: "#D97706" }}
              onClick={handleSubmit}
              loading={isSubmitting}
            >
              Emitir {noteType === "07" ? "Nota de Crédito" : "Nota de Débito"}
            </Button>
          </Paper>
        </Grid.Col>
      </Grid>
    </Box>
  );
};
