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
  Alert,
  ActionIcon,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Send, Info, ArrowLeft, Search } from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

export const CreditDebitNotePage: React.FC = () => {
  const { activeCompany, isTestMode } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [noteType, setNoteType] = useState<string>("07"); // 07=Nota de Crédito, 08=Nota de Débito
  const [series, setSeries] = useState<string>("FC01");
  const [issueDate, setIssueDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [currency, setCurrency] = useState<string>("PEN");

  // Documento afectado
  const [availableDocs, setAvailableDocs] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [affectedType, setAffectedType] = useState<string>("01"); // 01=Factura, 03=Boleta
  const [affectedSeries, setAffectedSeries] = useState<string>("F001");
  const [affectedCorrelative, setAffectedCorrelative] = useState<number>(1);
  const [reasonCode, setReasonCode] = useState<string>("01");
  const [reasonDesc, setReasonDesc] = useState<string>("Anulación de la operación");

  // Campos para motivo 03: Corrección por error en la descripción ("Dice" / "Debe decir")
  const [diceText, setDiceText] = useState<string>("");
  const [debeDecirText, setDebeDecirText] = useState<string>("");
  const [observations, setObservations] = useState<string>("");

  // Catálogos SUNAT
  const [creditReasons, setCreditReasons] = useState<any[]>([]);
  const [debitReasons, setDebitReasons] = useState<any[]>([]);

  // Cliente
  const [clientDocType, setClientDocType] = useState<string>("6");
  const [clientDocNumber, setClientDocNumber] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");

  // Monto ajustado
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState<string>("Por anulación del comprobante");

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSearchingClient, setIsSearchingClient] = useState<boolean>(false);

  const handleSearchClient = async () => {
    const doc = clientDocNumber.trim();
    if (!doc) return;
    setIsSearchingClient(true);
    try {
      if (doc.length === 11) {
        const res = await apiRequest(`/services/ruc/${doc}`);
        const d = res?.data || res;
        if (d && d.razon_social) {
          setClientName(d.razon_social);
          setClientDocType("6");
          notifications.show({ title: "RUC Encontrado", message: d.razon_social, color: "teal" });
        }
      } else if (doc.length === 8) {
        const res = await apiRequest(`/services/dni/${doc}`);
        const d = res?.data || res;
        const fullName = d?.nombre_completo || `${d?.nombres || ""} ${d?.apellido_paterno || ""}`.trim();
        if (fullName) {
          setClientName(fullName);
          setClientDocType("1");
          notifications.show({ title: "DNI Encontrado", message: fullName, color: "teal" });
        }
      }
    } catch (err: any) {
      notifications.show({ title: "Consulta Fallida", message: err.message || "No se encontraron datos", color: "orange" });
    } finally {
      setIsSearchingClient(false);
    }
  };

  // Cargar catálogos SUNAT y comprobantes emitidos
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

  useEffect(() => {
    async function loadExistingDocs() {
      if (!activeCompany) return;
      try {
        const q = new URLSearchParams({
          company_id: String(activeCompany.id),
        });
        if (isTestMode) q.set("is_test_mode", "true");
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
    setSelectedDocId(String(doc.id));
    setAffectedType(doc.type_code);
    setAffectedSeries(doc.series);
    setAffectedCorrelative(Number(doc.correlative));
    setCurrency(doc.currency || "PEN");
    setClientDocType(doc.client_doc_type || (doc.type_code === "01" ? "6" : "1"));
    setClientDocNumber(doc.client_doc_number || "");
    setClientName(doc.client_name || "");
    const baseAmt = Number(doc.total_taxable || (Number(doc.total || 0) / 1.18).toFixed(2));
    setAmount(baseAmt);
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

    if (docIdParam) setSelectedDocId(docIdParam);
    if (aType) {
      setAffectedType(aType);
      setClientDocType(aType === "01" ? "6" : "1");
    }
    if (aSeries) setAffectedSeries(aSeries);
    if (aCorr) setAffectedCorrelative(Number(aCorr));
    if (cDoc) setClientDocNumber(cDoc);
    if (cName) setClientName(cName);
    if (curr) setCurrency(curr);
    if (amt) {
      setAmount(Number(amt));
      setDescription(`Ajuste de operación correspondiente a ${aSeries || 'F001'}-${String(aCorr || '1').padStart(8, '0')}`);
    }
  }, [searchParams]);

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
    const found = currentReasonsList.find((r) => r.code === codeVal);
    if (found) setReasonDesc(found.name);
  };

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
    if (noteType === "07" && reasonCode === "03") {
      if (!diceText.trim() || !debeDecirText.trim()) {
        notifications.show({
          title: "Complete corrección de descripción",
          message: "Para el motivo 03 (Corrección por error en la descripción), ingrese los textos «DICE» y «DEBE DECIR».",
          color: "orange",
        });
        return;
      }
    }
    if (amount <= 0) {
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
      const igv = Number((amount * 0.18).toFixed(2));
      const total = Number((amount * 1.18).toFixed(2));

      const finalItemDescription =
        noteType === "07" && reasonCode === "03"
          ? `CORRECCIÓN DE DESCRIPCIÓN — DICE: ${diceText.trim()} | DEBE DECIR: ${debeDecirText.trim()}`
          : description || reasonDesc;

      const payload: any = {
        company_id: activeCompany.id,
        is_test_mode: isTestMode,
        type_code: noteType,
        series: series,
        issue_date: issueDate,
        currency: currency,
        payment_method: "contado",
        observations: observations.trim() || undefined,
        note: {
          affected_type: affectedType,
          affected_series: affectedSeries,
          affected_correlative: Number(affectedCorrelative),
          code: reasonCode,
          reason: reasonDesc,
          dice: noteType === "07" && reasonCode === "03" ? diceText.trim() : undefined,
          debe_decir: noteType === "07" && reasonCode === "03" ? debeDecirText.trim() : undefined,
        },
        client: {
          doc_type: clientDocType,
          doc_number: clientDocNumber.trim(),
          name: clientName.trim(),
        },
        items: [
          {
            description: finalItemDescription,
            unit_code: "ZZ",
            quantity: 1,
            unit_value: amount,
            unit_price: Number((amount * 1.18).toFixed(4)),
            igv_type: "10",
            igv_amount: igv,
            total: total,
          },
        ],
      };

      const res = await apiRequest("/documents", {
        method: "POST",
        body: JSON.stringify(payload),
      });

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

      navigate("/comprobantes");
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
      <Group justify="space-between" mb="lg">
        <Group>
          <Button
            variant="subtle"
            leftSection={<ArrowLeft size={16} />}
            onClick={() => navigate("/comprobantes")}
          >
            Volver al Historial
          </Button>
          <div>
            <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
              Emisión de Notas de Crédito / Débito
            </Title>
            <Text size="sm" c="dimmed">
              Ajustes, anulaciones (con reversión de anticipos si aplica) y correcciones de descripción («Dice / Debe decir»)
            </Text>
          </div>
        </Group>
      </Group>

      <Alert
        icon={<Info size={18} />}
        color="amber"
        title="Normativa SUNAT y Trazabilidad de Comprobantes"
        mb="md"
        radius="md"
      >
        <Text size="xs">
          La Nota de Crédito mantiene trazabilidad con el comprobante original. Si anula (código 01) una factura que aplicó anticipos, el saldo del anticipo se restituye automáticamente para volver a utilizarse.
        </Text>
      </Alert>

      <Grid>
        {/* Panel Izquierdo: Configuración de la Nota y Documento Afectado */}
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Paper withBorder p="md" radius="md" style={{ backgroundColor: "#FFFFFF" }}>
            <Title order={4} mb="md" style={{ color: "#1E293B" }}>
              1. Datos de la Nota y Comprobante de Referencia
            </Title>

            {availableDocs.length > 0 && (
              <Select
                label="Seleccionar Comprobante Emitido en el Sistema (Autocompletar)"
                placeholder="Buscar por serie-correlativo o cliente..."
                searchable
                clearable
                mb="sm"
                value={selectedDocId}
                data={availableDocs.map((d) => ({
                  value: String(d.id),
                  label: `${d.series}-${String(d.correlative).padStart(8, "0")} | ${d.client_name} (${d.currency} ${Number(d.total).toFixed(2)})`,
                }))}
                onChange={(val) => {
                  setSelectedDocId(val);
                  const found = availableDocs.find((d) => String(d.id) === val);
                  if (found) applySelectedDocument(found);
                }}
              />
            )}

            <Group grow mb="sm">
              <Select
                label="Tipo de Nota"
                data={[
                  { value: "07", label: "Nota de Crédito Electrónica (07)" },
                  { value: "08", label: "Nota de Débito Electrónica (08)" },
                ]}
                value={noteType}
                onChange={(val) => setNoteType(val || "07")}
                required
              />
              <TextInput
                label="Serie Asignada"
                value={series}
                readOnly
                styles={{ input: { fontWeight: 700, backgroundColor: "#F8FAFC" } }}
              />
              <Select
                label="Moneda"
                value={currency}
                onChange={(val) => setCurrency(val || "PEN")}
                data={[
                  { value: "PEN", label: "Soles (PEN)" },
                  { value: "USD", label: "Dólares (USD)" },
                ]}
                allowDeselect={false}
              />
            </Group>

            <Divider my="sm" label="Comprobante que se Modifica" labelPosition="center" />

            <Group grow mb="sm">
              <Select
                label="Tipo Comprobante Afectado"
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
              <TextInput
                label="Serie Afectada"
                placeholder="F001 o B001"
                value={affectedSeries}
                onChange={(e) => setAffectedSeries(e.currentTarget.value.toUpperCase())}
                required
              />
              <NumberInput
                label="Correlativo Afectado"
                placeholder="Ej. 101"
                value={affectedCorrelative}
                onChange={(val) => setAffectedCorrelative(Number(val) || 1)}
                min={1}
                required
              />
            </Group>

            <Select
              label="Motivo SUNAT (Catálogo Oficial)"
              placeholder="Seleccione el motivo normativo"
              data={currentReasonsList.map((r) => ({
                value: r.code,
                label: `${r.code} - ${r.name}`,
              }))}
              value={reasonCode}
              onChange={handleReasonChange}
              required
              mb="sm"
            />

            {noteType === "07" && reasonCode === "03" && (
              <Paper withBorder p="xs" radius="sm" mb="sm" style={{ backgroundColor: "#EFF6FF" }}>
                <Text size="xs" fw={700} c="blue.9" mb={6}>
                  Corrección por Error en la Descripción (Trazabilidad «Dice» / «Debe decir»)
                </Text>
                <Textarea
                  label="DICE (Descripción original consignada en el comprobante)"
                  placeholder="Ej. Mineral de cobre sin procesar - Liq. E109-430"
                  rows={2}
                  value={diceText}
                  onChange={(e) => setDiceText(e.currentTarget.value)}
                  mb="xs"
                  required
                />
                <Textarea
                  label="DEBE DECIR (Descripción corregida)"
                  placeholder="Ej. Mineral de cobre sin procesar - Liq. E109-431"
                  rows={2}
                  value={debeDecirText}
                  onChange={(e) => setDebeDecirText(e.currentTarget.value)}
                  required
                />
              </Paper>
            )}

            <TextInput
              label="Sustento / Descripción del Motivo"
              placeholder="Detalle la razón de la nota"
              value={reasonDesc}
              onChange={(e) => setReasonDesc(e.currentTarget.value)}
              required
              mb="sm"
            />

            <TextInput
              label="Fecha de Emisión"
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.currentTarget.value)}
              required
              mb="sm"
            />

            <Textarea
              label="Observaciones Adicionales (Opcional)"
              placeholder="Observaciones para mostrar en el PDF de la Nota..."
              rows={2}
              value={observations}
              onChange={(e) => setObservations(e.currentTarget.value)}
            />
          </Paper>
        </Grid.Col>

        {/* Panel Derecho: Receptor y Montos */}
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Paper withBorder p="md" radius="md" style={{ backgroundColor: "#FFFFFF" }}>
            <Title order={4} mb="md" style={{ color: "#1E293B" }}>
              2. Cliente Receptor y Monto a Ajustar
            </Title>

            <Group grow mb="sm">
              <Select
                label="Doc. Identidad"
                data={[
                  { value: "6", label: "RUC (6)" },
                  { value: "1", label: "DNI (1)" },
                ]}
                value={clientDocType}
                onChange={(val) => setClientDocType(val || "6")}
                required
              />
              <TextInput
                label="Número de Documento"
                placeholder="20XXXXXXXXX"
                value={clientDocNumber}
                onChange={(e) => setClientDocNumber(e.currentTarget.value)}
                required
                rightSection={
                  <ActionIcon
                    variant="subtle"
                    color="amber"
                    onClick={handleSearchClient}
                    loading={isSearchingClient}
                    title="Consultar RUC / DNI"
                  >
                    <Search size={16} />
                  </ActionIcon>
                }
              />
            </Group>

            <TextInput
              label="Razón Social / Nombre Completo"
              placeholder="Nombre del cliente"
              value={clientName}
              onChange={(e) => setClientName(e.currentTarget.value)}
              required
              mb="md"
            />

            <Divider my="sm" label="Valores Monetarios" labelPosition="center" />

            <NumberInput
              label={`Base Imponible / Monto sin IGV (${currency === "PEN" ? "S/" : "$"})`}
              placeholder="0.00"
              value={amount}
              onChange={(val) => setAmount(Number(val) || 0)}
              decimalScale={2}
              min={0}
              required
              mb="sm"
            />

            <TextInput
              label="Descripción del Ítem a Ajustar"
              placeholder="Ej. Anulación total de la operación"
              value={description}
              onChange={(e) => setDescription(e.currentTarget.value)}
              mb="md"
            />

            <Paper p="sm" radius="sm" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E2E8F0" }}>
              <Group justify="space-between" mb={4}>
                <Text size="xs" c="dimmed">
                  Base Gravada:
                </Text>
                <Text size="sm" fw={600}>
                  {currency === "PEN" ? "S/" : "$"} {amount.toFixed(2)}
                </Text>
              </Group>
              <Group justify="space-between" mb={4}>
                <Text size="xs" c="dimmed">
                  I.G.V. (18%):
                </Text>
                <Text size="sm" fw={600}>
                  {currency === "PEN" ? "S/" : "$"} {(amount * 0.18).toFixed(2)}
                </Text>
              </Group>
              <Divider my={4} />
              <Group justify="space-between">
                <Text size="sm" fw={700} c="dark.8">
                  Importe Total de la Nota:
                </Text>
                <Text size="lg" fw={800} c="amber.9">
                  {currency === "PEN" ? "S/" : "$"} {(amount * 1.18).toFixed(2)}
                </Text>
              </Group>
            </Paper>

            <Button
              fullWidth
              size="md"
              mt="lg"
              leftSection={<Send size={18} />}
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
