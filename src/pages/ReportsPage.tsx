import React, { useState, useEffect } from "react";
import {
  Title,
  Text,
  Group,
  Button,
  Grid,
  Select,
  Card,
  Badge,
  Box,
  Divider,
  SimpleGrid,
  ThemeIcon,
  Alert,
  Paper,
  Table,
  Modal,
  TextInput,
  NumberInput,
  Textarea,
  ActionIcon,
  Loader,
  Center,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  FileSpreadsheet,
  Download,
  Truck,
  Info,
  RefreshCw,
  Plus,
  FileText,
  TrendingUp,
  Search,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

export const ReportsPage: React.FC = () => {
  const { activeCompany, isTestMode, startDate, endDate } = useApp();

  // Filtros de Fechas
  const today = new Date();
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
    .toISOString()
    .split("T")[0];
  const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    .toISOString()
    .split("T")[0];

  const [salesStartDate, setSalesStartDate] = useState<string>(
    startDate || firstDayOfMonth,
  );
  const [salesEndDate, setSalesEndDate] = useState<string>(
    endDate || lastDayOfMonth,
  );
  const [salesType, setSalesType] = useState<string | null>(null);
  const [salesStatus, setSalesStatus] = useState<string | null>(null);
  const [isDownloadingSales, setIsDownloadingSales] = useState(false);

  // Filtros Guías
  const [greStartDate, setGreStartDate] = useState<string>(
    startDate || firstDayOfMonth,
  );
  const [greEndDate, setGreEndDate] = useState<string>(
    endDate || lastDayOfMonth,
  );
  const [isDownloadingGre, setIsDownloadingGre] = useState(false);

  // Comprobantes de Compra y Comparativa Ventas vs Costos
  const [purchStartDate, setPurchStartDate] = useState<string>(
    startDate || firstDayOfMonth,
  );
  const [purchEndDate, setPurchEndDate] = useState<string>(
    endDate || lastDayOfMonth,
  );
  const [purchases, setPurchases] = useState<any[]>([]);
  const [comparison, setComparison] = useState<any | null>(null);
  const [loadingPurchases, setLoadingPurchases] = useState<boolean>(false);
  const [syncingFactos, setSyncingFactos] = useState<boolean>(false);
  const [downloadingTxt, setDownloadingTxt] = useState<boolean>(false);

  // Modal Registrar Factura de Compra
  const [purchaseModalOpened, setPurchaseModalOpened] =
    useState<boolean>(false);
  const [suppRuc, setSuppRuc] = useState<string>("");
  const [suppName, setSuppName] = useState<string>("");
  const [searchingSupp, setSearchingSupp] = useState<boolean>(false);
  const [pTypeCode, setPTypeCode] = useState<string>("01");
  const [pSeries, setPSeries] = useState<string>("F001");
  const [pCorrelative, setPCorrelative] = useState<string>("");
  const [pIssueDate, setPIssueDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [pCurrency, setPCurrency] = useState<string>("PEN");
  const [pExchangeRate, setPExchangeRate] = useState<number>(3.75);
  const [pTaxableBase, setPTaxableBase] = useState<number>(0);
  const [pIgv, setPIgv] = useState<number>(0);
  const [pUnaffected, setPUnaffected] = useState<number>(0);
  const [pExonerated] = useState<number>(0);
  const [pOtherTaxes, setPOtherTaxes] = useState<number>(0);
  const [pTotal, setPTotal] = useState<number>(0);
  const [pGoodsDesc, setPGoodsDesc] = useState<string>(
    "Mineral en bruto sin procesar",
  );
  const [pQuantity, setPQuantity] = useState<number>(30);
  const [pUnitCode, setPUnitCode] = useState<string>("TNE");
  const [savingPurchase, setSavingPurchase] = useState<boolean>(false);

  const loadPurchasesAndComparison = async () => {
    if (!activeCompany) return;
    setLoadingPurchases(true);
    try {
      const q = new URLSearchParams({
        company_id: String(activeCompany.id),
      });
      if (purchStartDate) q.set("start_date", purchStartDate);
      if (purchEndDate) q.set("end_date", purchEndDate);

      const [purchData, compData] = await Promise.all([
        apiRequest(`/purchases?${q.toString()}`),
        apiRequest(`/reports/sales-vs-purchases?${q.toString()}`),
      ]);
      setPurchases(Array.isArray(purchData) ? purchData : []);
      setComparison(compData || null);
    } catch (err) {
      console.error("Error loading purchases and comparison:", err);
    } finally {
      setLoadingPurchases(false);
    }
  };

  useEffect(() => {
    loadPurchasesAndComparison();
  }, [activeCompany, purchStartDate, purchEndDate]);

  const handleSyncPurchases = async () => {
    if (!activeCompany) return;
    setSyncingFactos(true);
    try {
      const res = await apiRequest(
        `/purchases/sync-factos?company_id=${activeCompany.id}`,
        { method: "POST" },
      );
      notifications.show({
        title: "Sincronización Completada",
        message: `Se sincronizaron ${res.synced_count ?? 0} comprobantes de compra desde Factos.`,
        color: "teal",
      });
      loadPurchasesAndComparison();
    } catch (err: any) {
      notifications.show({
        title: "Aviso de Sincronización",
        message: err.message || "No se pudo sincronizar con Factos",
        color: "orange",
      });
    } finally {
      setSyncingFactos(false);
    }
  };

  const handleLookupSupplier = async () => {
    if (!suppRuc.trim()) return;
    setSearchingSupp(true);
    try {
      const res = await apiRequest(`/services/ruc/${suppRuc.trim()}`);
      const d = res?.data || res;
      if (d && d.razon_social) {
        setSuppName(d.razon_social);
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
      setSearchingSupp(false);
    }
  };

  const recalcPurchaseTotals = (
    base: number,
    igvVal: number,
    unaf: number,
    exon: number,
    other: number,
  ) => {
    const sum = Number((base + igvVal + unaf + exon + other).toFixed(2));
    setPTotal(sum);
  };

  const handleSavePurchase = async () => {
    if (!activeCompany) return;
    if (
      !suppRuc.trim() ||
      !suppName.trim() ||
      !pSeries.trim() ||
      !pCorrelative.trim()
    ) {
      notifications.show({
        title: "Faltan datos",
        message:
          "Complete RUC, Razón Social, Serie y Correlativo del comprobante de compra",
        color: "red",
      });
      return;
    }

    setSavingPurchase(true);
    try {
      await apiRequest("/purchases", {
        method: "POST",
        body: JSON.stringify({
          company_id: activeCompany.id,
          supplier_doc_type: "6",
          supplier_doc_number: suppRuc.trim(),
          supplier_name: suppName.trim(),
          type_code: pTypeCode,
          series: pSeries.trim().toUpperCase(),
          correlative: pCorrelative.trim(),
          issue_date: pIssueDate,
          currency: pCurrency,
          exchange_rate: pCurrency === "USD" ? pExchangeRate : 1.0,
          taxable_base: pTaxableBase,
          igv: pIgv,
          unaffected: pUnaffected,
          exonerated: pExonerated,
          other_taxes: pOtherTaxes,
          total: pTotal,
          goods_description: pGoodsDesc.trim(),
          items: [
            {
              internal_code: `${pSeries.trim().toUpperCase()}-${pCorrelative.trim()}`,
              description: pGoodsDesc.trim() || "Mineral en bruto sin procesar",
              unit_code: pUnitCode,
              quantity: pQuantity,
              unit_value:
                pQuantity > 0
                  ? Number((pTaxableBase / pQuantity).toFixed(4))
                  : pTaxableBase,
              unit_price:
                pQuantity > 0
                  ? Number((pTotal / pQuantity).toFixed(4))
                  : pTotal,
              total: pTotal,
            },
          ],
        }),
      });

      notifications.show({
        title: "Compra Registrada",
        message: "Comprobante de compra guardado y respaldado en Factos",
        color: "teal",
      });
      setPurchaseModalOpened(false);
      setPCorrelative("");
      loadPurchasesAndComparison();
    } catch (err: any) {
      notifications.show({
        title: "Error al registrar compra",
        message: err.message,
        color: "red",
      });
    } finally {
      setSavingPurchase(false);
    }
  };

  const downloadFile = async (url: string, defaultFilename: string) => {
    const token = localStorage.getItem("hania_token");
    const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
    const fullUrl = `${baseUrl}${url.startsWith("/") ? url : `/${url}`}`;

    const res = await fetch(fullUrl, {
      headers: {
        Authorization: token ? `Bearer ${token}` : "",
      },
    });

    if (!res.ok) {
      throw new Error(`Error en servidor al generar archivo (${res.status})`);
    }

    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = defaultFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(blobUrl);
  };

  const handleDownloadPurchasesTxt = async () => {
    if (!activeCompany) return;
    setDownloadingTxt(true);
    try {
      const q = new URLSearchParams({
        company_id: String(activeCompany.id),
      });
      if (purchStartDate) q.set("start_date", purchStartDate);
      if (purchEndDate) q.set("end_date", purchEndDate);

      const filename = `LE${activeCompany.ruc}_${purchStartDate}_al_${purchEndDate}_Compras.txt`;
      await downloadFile(`/purchases/export-txt?${q.toString()}`, filename);

      notifications.show({
        title: "TXT de Compras Descargado",
        message:
          "Archivo estructurado .TXT con desglose de importes y descripción descargado con éxito",
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error al exportar TXT",
        message: err.message,
        color: "red",
      });
    } finally {
      setDownloadingTxt(false);
    }
  };

  const handleDownloadSales = async () => {
    if (!activeCompany) return;
    setIsDownloadingSales(true);
    try {
      const q = new URLSearchParams({
        company_id: activeCompany.id.toString(),
        include_test: isTestMode ? "true" : "false",
      });
      if (salesStartDate) q.set("start_date", salesStartDate);
      if (salesEndDate) q.set("end_date", salesEndDate);
      if (salesType) q.set("type_code", salesType);
      if (salesStatus) q.set("status", salesStatus);

      const filename = `Registro_Ventas_${activeCompany.ruc}_${salesStartDate}_al_${salesEndDate}.xlsx`;
      await downloadFile(`/reports/sales-excel?${q.toString()}`, filename);

      notifications.show({
        title: "Reporte Descargado",
        message: "El archivo Excel del Registro de Ventas se generó con éxito",
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error al descargar",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsDownloadingSales(false);
    }
  };

  const handleDownloadGre = async () => {
    if (!activeCompany) return;
    setIsDownloadingGre(true);
    try {
      const q = new URLSearchParams({
        company_id: activeCompany.id.toString(),
        include_test: isTestMode ? "true" : "false",
      });
      if (greStartDate) q.set("start_date", greStartDate);
      if (greEndDate) q.set("end_date", greEndDate);

      const filename = `Guias_Remision_${activeCompany.ruc}_${greStartDate}_al_${greEndDate}.xlsx`;
      await downloadFile(`/reports/despatches-excel?${q.toString()}`, filename);

      notifications.show({
        title: "Reporte Descargado",
        message: "El archivo Excel de Guías de Remisión se generó con éxito",
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error al descargar",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsDownloadingGre(false);
    }
  };

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Reportes
          </Title>
        </div>

        <Badge
          size="lg"
          color={isTestMode ? "orange" : "green"}
          variant="light"
        >
          {isTestMode ? "Reportes Modo Prueba" : "Reportes Modo Real SUNAT"}
        </Badge>
      </Group>

      {/* Sección 1: Comparativa Ventas vs Costos y Módulo de Comprobantes de Compra */}
      <Paper
        withBorder
        p="lg"
        radius="md"
        mb="xl"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="md">
          <Group gap="sm">
            <ThemeIcon
              size={42}
              radius="md"
              color="indigo"
              style={{ backgroundColor: "#1E3A8A" }}
            >
              <TrendingUp size={22} color="#FFFFFF" />
            </ThemeIcon>
            <div>
              <Title order={4} style={{ color: "#0F172A" }}>
                Comprobantes de Compra, Comparativa Ventas vs Costos y
                Exportación .TXT
              </Title>
              <Text size="xs" c="dimmed">
                Sincronice las compras desde Factos, previsualice la información
                completa (con descripción de bienes e importes) y exporte a
                formato estructurado .TXT
              </Text>
            </div>
          </Group>

          <Group>
            <Button
              size="xs"
              variant="light"
              color="blue"
              leftSection={<RefreshCw size={14} />}
              loading={syncingFactos}
              onClick={handleSyncPurchases}
            >
              Sincronizar Compras desde Factos
            </Button>
            <Button
              size="xs"
              color="indigo"
              leftSection={<Plus size={14} />}
              onClick={() => setPurchaseModalOpened(true)}
            >
              + Registrar Compra Manual
            </Button>
            <Button
              size="xs"
              color="teal"
              leftSection={<FileText size={14} />}
              loading={downloadingTxt}
              onClick={handleDownloadPurchasesTxt}
              style={{ backgroundColor: "#059669" }}
            >
              Exportar Compras (.TXT Contable)
            </Button>
          </Group>
        </Group>

        {/* Filtro de periodo para Compras y Comparativa */}
        <Group mb="md" align="flex-end">
          <div>
            <Text size="xs" fw={600} mb={4}>
              Desde:
            </Text>
            <input
              type="date"
              value={purchStartDate}
              onChange={(e) => setPurchStartDate(e.target.value.toUpperCase())}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                border: "1px solid #CBD5E1",
                fontSize: 12,
              }}
            />
          </div>
          <div>
            <Text size="xs" fw={600} mb={4}>
              Hasta:
            </Text>
            <input
              type="date"
              value={purchEndDate}
              onChange={(e) => setPurchEndDate(e.target.value.toUpperCase())}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                border: "1px solid #CBD5E1",
                fontSize: 12,
              }}
            />
          </div>
        </Group>

        {/* Tarjetas de Comparativa Ventas vs Costos */}
        {comparison && (
          <SimpleGrid cols={{ base: 1, sm: 4 }} mb="md">
            <Card
              withBorder
              p="sm"
              radius="md"
              style={{ backgroundColor: "#F0FDF4" }}
            >
              <Text size="xs" fw={700} c="teal.9">
                VENTAS EMITIDAS ({comparison.sales?.count || 0} comp.)
              </Text>
              <Text size="lg" fw={800} c="teal.9">
                S/{" "}
                {Number(comparison.sales?.total || 0).toLocaleString("es-PE", {
                  minimumFractionDigits: 2,
                })}
              </Text>
              <Text size="11px" c="dimmed">
                Base Gravada: S/{" "}
                {Number(comparison.sales?.taxable_base || 0).toFixed(2)} • IGV:
                S/ {Number(comparison.sales?.igv || 0).toFixed(2)}
              </Text>
            </Card>

            <Card
              withBorder
              p="sm"
              radius="md"
              style={{ backgroundColor: "#FEF2F2" }}
            >
              <Text size="xs" fw={700} c="red.9">
                COSTOS / COMPRAS ({comparison.purchases?.count || 0} comp.)
              </Text>
              <Text size="lg" fw={800} c="red.9">
                S/{" "}
                {Number(comparison.purchases?.total || 0).toLocaleString(
                  "es-PE",
                  { minimumFractionDigits: 2 },
                )}
              </Text>
              <Text size="11px" c="dimmed">
                Base Gravada: S/{" "}
                {Number(comparison.purchases?.taxable_base || 0).toFixed(2)} •
                IGV: S/ {Number(comparison.purchases?.igv || 0).toFixed(2)}
              </Text>
            </Card>

            <Card
              withBorder
              p="sm"
              radius="md"
              style={{ backgroundColor: "#EFF6FF" }}
            >
              <Text size="xs" fw={700} c="blue.9">
                MARGEN BRUTO IMPONIBLE
              </Text>
              <Text size="lg" fw={800} c="blue.9">
                S/{" "}
                {Number(
                  comparison.comparison?.margin_taxable || 0,
                ).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </Text>
              <Text size="11px" c="dimmed">
                Rentabilidad sobre ventas:{" "}
                {comparison.comparison?.gross_margin_percentage || 0}%
              </Text>
            </Card>

            <Card
              withBorder
              p="sm"
              radius="md"
              style={{ backgroundColor: "#FFFBEB" }}
            >
              <Text size="xs" fw={700} c="orange.9">
                IGV NETO DETERMINADO
              </Text>
              <Text size="lg" fw={800} c="orange.9">
                S/{" "}
                {Number(
                  comparison.comparison?.net_igv_payable || 0,
                ).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
              </Text>
              <Text size="11px" c="dimmed">
                IGV Ventas menos Crédito Fiscal Compras
              </Text>
            </Card>
          </SimpleGrid>
        )}

        {/* Tabla de Previsualización de Comprobantes de Compra */}
        <Text size="xs" fw={700} c="dark.8" mb="xs">
          Vista Previa de Comprobantes de Compra Registrados (Revisión previa a
          la exportación .TXT):
        </Text>
        {loadingPurchases ? (
          <Center p="md">
            <Loader size="sm" color="indigo" />
          </Center>
        ) : purchases.length === 0 ? (
          <Alert color="gray" variant="light">
            <Text size="xs">
              No hay comprobantes de compra en el rango seleccionado. Use los
              botones <b>«Sincronizar Compras desde Factos»</b> o{" "}
              <b>«+ Registrar Compra Manual»</b>.
            </Text>
          </Alert>
        ) : (
          <Box style={{ overflowX: "auto" }}>
            <Table
              verticalSpacing="xs"
              striped
              withTableBorder
              withColumnBorders
            >
              <Table.Thead>
                <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                  <Table.Th>Fecha</Table.Th>
                  <Table.Th>Comprobante</Table.Th>
                  <Table.Th>Proveedor (RUC / Razón Social)</Table.Th>
                  <Table.Th>Descripción de Bienes / Servicios</Table.Th>
                  <Table.Th>Moneda / T.C.</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>
                    Base Gravada
                  </Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>IGV</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>
                    Inaf. / Exon.
                  </Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>
                    Otros Trib.
                  </Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>Total</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {purchases.map((p) => (
                  <Table.Tr key={p.id}>
                    <Table.Td>
                      <Text size="xs">{p.issue_date}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text
                        size="xs"
                        fw={700}
                        style={{ fontFamily: "monospace" }}
                      >
                        {p.series}-{p.correlative}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" fw={600} lineClamp={1}>
                        {p.supplier_name}
                      </Text>
                      <Text size="10px" c="dimmed">
                        RUC: {p.supplier_doc_number}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" lineClamp={2}>
                        {p.goods_description || "-"}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge size="xs" variant="outline">
                        {p.currency}
                      </Badge>
                      {p.exchange_rate && (
                        <Text size="10px" c="dimmed">
                          T.C: {Number(p.exchange_rate).toFixed(3)}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>
                      <Text size="xs">{Number(p.taxable_base).toFixed(2)}</Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>
                      <Text size="xs">{Number(p.igv).toFixed(2)}</Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>
                      <Text size="xs">
                        {(
                          Number(p.unaffected || 0) + Number(p.exonerated || 0)
                        ).toFixed(2)}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>
                      <Text size="xs">
                        {Number(p.other_taxes || 0).toFixed(2)}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>
                      <Text size="xs" fw={700}>
                        {p.currency === "PEN" ? "S/" : "$"}{" "}
                        {Number(p.total).toFixed(2)}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
        )}
      </Paper>

      <Alert
        icon={<Info size={18} />}
        color="blue"
        title="Reportes en Excel (.XLSX) para Contabilidad y Auditoría"
        mb="md"
        radius="md"
        variant="light"
      >
        <Text size="xs">
          Los reportes en Excel cuentan con estructura de Registro de Ventas e
          Ingresos y Reporte Logístico de Guías de Remisión.
        </Text>
      </Alert>

      <Grid>
        {/* Tarjeta 1: Registro de Ventas e Ingresos */}
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Card
            withBorder
            radius="md"
            p="lg"
            style={{ backgroundColor: "#FFFFFF", height: "100%" }}
          >
            <Group justify="space-between" mb="md">
              <Group gap="sm">
                <ThemeIcon
                  size={44}
                  radius="md"
                  color="emerald"
                  style={{ backgroundColor: "#059669" }}
                >
                  <FileSpreadsheet size={24} color="#FFFFFF" />
                </ThemeIcon>
                <div>
                  <Title order={4} style={{ color: "#0F172A" }}>
                    Registro de Ventas e Ingresos
                  </Title>
                  <Text size="xs" c="dimmed">
                    Formato estándar para declaración mensual SUNAT
                  </Text>
                </div>
              </Group>
              <Badge color="green" variant="light">
                Excel .XLSX
              </Badge>
            </Group>

            <Divider mb="md" />

            <SimpleGrid cols={2} mb="md">
              <div>
                <Text size="xs" fw={500} mb={4}>
                  Fecha Inicio:
                </Text>
                <input
                  type="date"
                  value={salesStartDate}
                  onChange={(e) =>
                    setSalesStartDate(e.target.value.toUpperCase())
                  }
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 13,
                  }}
                />
              </div>
              <div>
                <Text size="xs" fw={500} mb={4}>
                  Fecha Fin:
                </Text>
                <input
                  type="date"
                  value={salesEndDate}
                  onChange={(e) =>
                    setSalesEndDate(e.target.value.toUpperCase())
                  }
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 13,
                  }}
                />
              </div>
            </SimpleGrid>

            <SimpleGrid cols={2} mb="lg">
              <Select
                label="Tipo de Comprobante"
                placeholder="Todos los comprobantes"
                value={salesType}
                onChange={setSalesType}
                clearable
                data={[
                  { value: "01", label: "Solo Facturas (01)" },
                  { value: "03", label: "Solo Boletas (03)" },
                  { value: "07", label: "Solo Notas de Crédito (07)" },
                  { value: "08", label: "Solo Notas de Débito (08)" },
                ]}
              />
              <Select
                label="Estado Fiscal"
                placeholder="Todos los estados"
                value={salesStatus}
                onChange={setSalesStatus}
                clearable
                data={[
                  { value: "accepted", label: "Aceptados SUNAT" },
                  { value: "voided", label: "Anulados / Bajas" },
                  { value: "rejected", label: "Rechazados" },
                ]}
              />
            </SimpleGrid>

            <Box mt="auto">
              <Button
                fullWidth
                size="md"
                leftSection={<Download size={18} />}
                color="teal"
                style={{ backgroundColor: "#059669" }}
                onClick={handleDownloadSales}
                loading={isDownloadingSales}
              >
                Descargar Registro de Ventas (.xlsx)
              </Button>
            </Box>
          </Card>
        </Grid.Col>

        {/* Tarjeta 2: Reporte Logístico de Guías de Remisión */}
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Card
            withBorder
            radius="md"
            p="lg"
            style={{ backgroundColor: "#FFFFFF", height: "100%" }}
          >
            <Group justify="space-between" mb="md">
              <Group gap="sm">
                <ThemeIcon
                  size={44}
                  radius="md"
                  color="blue"
                  style={{ backgroundColor: "#1D4ED8" }}
                >
                  <Truck size={24} color="#FFFFFF" />
                </ThemeIcon>
                <div>
                  <Title order={4} style={{ color: "#0F172A" }}>
                    Reporte Logístico de Guías de Remisión
                  </Title>
                  <Text size="xs" c="dimmed">
                    Control de traslados, destinatarios, carga y placas
                  </Text>
                </div>
              </Group>
              <Badge color="blue" variant="light">
                Excel .XLSX
              </Badge>
            </Group>

            <Divider mb="md" />

            <SimpleGrid cols={2} mb="md">
              <div>
                <Text size="xs" fw={500} mb={4}>
                  Fecha Inicio de Traslado:
                </Text>
                <input
                  type="date"
                  value={greStartDate}
                  onChange={(e) =>
                    setGreStartDate(e.target.value.toUpperCase())
                  }
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 13,
                  }}
                />
              </div>
              <div>
                <Text size="xs" fw={500} mb={4}>
                  Fecha Fin de Traslado:
                </Text>
                <input
                  type="date"
                  value={greEndDate}
                  onChange={(e) => setGreEndDate(e.target.value.toUpperCase())}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 13,
                  }}
                />
              </div>
            </SimpleGrid>

            <Text size="xs" c="dimmed" mb="xl">
              Incluye trazabilidad de puntos de partida y llegada, modalidad de
              transporte público o privado, RUC transportista, chofer, placa de
              tolva y peso métrico transportado.
            </Text>

            <Box mt="auto">
              <Button
                fullWidth
                size="md"
                leftSection={<Download size={18} />}
                color="blue"
                style={{ backgroundColor: "#1D4ED8" }}
                onClick={handleDownloadGre}
                loading={isDownloadingGre}
              >
                Descargar Guías de Remisión (.xlsx)
              </Button>
            </Box>
          </Card>
        </Grid.Col>
      </Grid>

      {/* Modal: Registrar Factura de Compra */}
      <Modal
        opened={purchaseModalOpened}
        onClose={() => setPurchaseModalOpened(false)}
        title="Registrar Comprobante de Compra"
        size="lg"
        centered
      >
        <Box>
          <Grid mb="xs">
            <Grid.Col span={{ base: 12, sm: 5 }}>
              <TextInput
                label="RUC del Proveedor"
                size="xs"
                placeholder="20XXXXXXXXX"
                value={suppRuc}
                onChange={(e) =>
                  setSuppRuc(e.currentTarget.value.toUpperCase())
                }
                rightSection={
                  <ActionIcon
                    size="sm"
                    variant="filled"
                    color="blue"
                    loading={searchingSupp}
                    onClick={handleLookupSupplier}
                  >
                    <Search size={12} />
                  </ActionIcon>
                }
                required
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 7 }}>
              <TextInput
                label="Razón Social del Proveedor"
                size="xs"
                placeholder="Nombre del proveedor"
                value={suppName}
                onChange={(e) =>
                  setSuppName(e.currentTarget.value.toUpperCase())
                }
                required
              />
            </Grid.Col>
          </Grid>

          <Grid mb="xs">
            <Grid.Col span={{ base: 6, sm: 3 }}>
              <Select
                label="Tipo Doc."
                size="xs"
                value={pTypeCode}
                onChange={(val) => setPTypeCode(val || "01")}
                data={[
                  { value: "01", label: "01 - Factura" },
                  { value: "03", label: "03 - Boleta" },
                ]}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 2.5 }}>
              <TextInput
                label="Serie"
                size="xs"
                value={pSeries}
                onChange={(e) =>
                  setPSeries(e.currentTarget.value.toUpperCase())
                }
                placeholder="F001"
                required
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 3.5 }}>
              <TextInput
                label="Correlativo"
                size="xs"
                value={pCorrelative}
                onChange={(e) =>
                  setPCorrelative(e.currentTarget.value.toUpperCase())
                }
                placeholder="00001245"
                required
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 3 }}>
              <TextInput
                label="Fecha Emisión"
                size="xs"
                type="date"
                value={pIssueDate}
                onChange={(e) =>
                  setPIssueDate(e.currentTarget.value.toUpperCase())
                }
                required
              />
            </Grid.Col>
          </Grid>

          <Grid mb="xs">
            <Grid.Col span={{ base: 6, sm: 3 }}>
              <Select
                label="Moneda"
                size="xs"
                value={pCurrency}
                onChange={(val) => setPCurrency(val || "PEN")}
                data={[
                  { value: "PEN", label: "Soles (PEN)" },
                  { value: "USD", label: "Dólares (USD)" },
                ]}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 3 }}>
              <NumberInput
                label="Tipo de Cambio"
                size="xs"
                decimalScale={3}
                value={pExchangeRate}
                onChange={(val) => setPExchangeRate(Number(val) || 1)}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 3 }}>
              <NumberInput
                label="Cantidad"
                size="xs"
                decimalScale={2}
                value={pQuantity}
                onChange={(val) => setPQuantity(Number(val) || 1)}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 3 }}>
              <Select
                label="Unidad"
                size="xs"
                value={pUnitCode}
                onChange={(val) => setPUnitCode(val || "TNE")}
                data={[
                  { value: "TNE", label: "TNE (Toneladas)" },
                  { value: "KGM", label: "KGM (Kilos)" },
                  { value: "NIU", label: "NIU (Unidades)" },
                  { value: "ZZ", label: "ZZ (Servicios)" },
                ]}
              />
            </Grid.Col>
          </Grid>

          <Textarea
            label="Descripción detallada de los bienes o servicios adquiridos (Incluida en el TXT)"
            size="xs"
            rows={2}
            value={pGoodsDesc}
            onChange={(e) => setPGoodsDesc(e.currentTarget.value.toUpperCase())}
            mb="xs"
            required
          />

          <Grid mb="md">
            <Grid.Col span={{ base: 6, sm: 2.4 }}>
              <NumberInput
                label="Base Gravada"
                size="xs"
                decimalScale={2}
                value={pTaxableBase}
                onChange={(val) => {
                  const base = Number(val) || 0;
                  const igvCalc = Number((base * 0.18).toFixed(2));
                  setPTaxableBase(base);
                  setPIgv(igvCalc);
                  recalcPurchaseTotals(
                    base,
                    igvCalc,
                    pUnaffected,
                    pExonerated,
                    pOtherTaxes,
                  );
                }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 2.4 }}>
              <NumberInput
                label="IGV (18%)"
                size="xs"
                decimalScale={2}
                value={pIgv}
                onChange={(val) => {
                  const igvVal = Number(val) || 0;
                  setPIgv(igvVal);
                  recalcPurchaseTotals(
                    pTaxableBase,
                    igvVal,
                    pUnaffected,
                    pExonerated,
                    pOtherTaxes,
                  );
                }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 2.4 }}>
              <NumberInput
                label="Inafecto / No Grav."
                size="xs"
                decimalScale={2}
                value={pUnaffected}
                onChange={(val) => {
                  const u = Number(val) || 0;
                  setPUnaffected(u);
                  recalcPurchaseTotals(
                    pTaxableBase,
                    pIgv,
                    u,
                    pExonerated,
                    pOtherTaxes,
                  );
                }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 2.4 }}>
              <NumberInput
                label="Otros Tributos"
                size="xs"
                decimalScale={2}
                value={pOtherTaxes}
                onChange={(val) => {
                  const o = Number(val) || 0;
                  setPOtherTaxes(o);
                  recalcPurchaseTotals(
                    pTaxableBase,
                    pIgv,
                    pUnaffected,
                    pExonerated,
                    o,
                  );
                }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 2.4 }}>
              <NumberInput
                label="Importe Total"
                size="xs"
                decimalScale={2}
                value={pTotal}
                onChange={(val) => setPTotal(Number(val) || 0)}
              />
            </Grid.Col>
          </Grid>

          <Group justify="flex-end">
            <Button
              size="xs"
              variant="default"
              onClick={() => setPurchaseModalOpened(false)}
            >
              Cancelar
            </Button>
            <Button
              size="xs"
              color="indigo"
              loading={savingPurchase}
              onClick={handleSavePurchase}
            >
              Guardar Comprobante de Compra
            </Button>
          </Group>
        </Box>
      </Modal>
    </Box>
  );
};
