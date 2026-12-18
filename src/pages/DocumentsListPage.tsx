import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Paper,
  Title,
  Text,
  Group,
  Table,
  Badge,
  Button,
  TextInput,
  Select,
  ActionIcon,
  Modal,
  Textarea,
  Loader,
  Center,
  Box,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Search,
  FilePlus,
  FileText,
  FileCode,
  CheckSquare,
  Ban,
  FileSpreadsheet,
  RefreshCw,
} from "lucide-react";
import { ApiError, apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { formatNumber } from "../utils/formatNumber";

export const DocumentsListPage: React.FC = () => {
  const { activeCompany, isTestMode, startDate, endDate } = useApp();
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filtros
  const [search, setSearch] = useState("");
  const [typeCode, setTypeCode] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Modal de Anulación
  const [voidDoc, setVoidDoc] = useState<any | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);

  // Modal de Eliminación Lógica
  const [docToDelete, setDocToDelete] = useState<any | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  // Consulta manual de estado por fila
  const [syncingIds, setSyncingIds] = useState<Record<number, boolean>>({});
  // const [isDownloadingExcel, setIsDownloadingExcel] = useState(false);

  // const handleDownloadExcel = async () => {
  //   if (!activeCompany) return;
  //   setIsDownloadingExcel(true);
  //   try {
  //     const q = new URLSearchParams({
  //       company_id: activeCompany.id.toString(),
  //       include_test: isTestMode ? "true" : "false",
  //     });
  //     if (typeCode) q.set("type_code", typeCode);
  //     if (status) q.set("status", status);
  //     if (startDate) q.set("start_date", startDate);
  //     if (endDate) q.set("end_date", endDate);

  //     const token = localStorage.getItem("hania_token");
  //     const baseUrl =
  //       import.meta.env.VITE_API_URL || "http://localhost:8000/api";
  //     const res = await fetch(
  //       `${baseUrl}/reports/sales-excel?${q.toString()}`,
  //       {
  //         headers: { Authorization: token ? `Bearer ${token}` : "" },
  //       },
  //     );
  //     if (!res.ok) throw new Error("Fallo al generar el reporte en Excel");

  //     const blob = await res.blob();
  //     const blobUrl = window.URL.createObjectURL(blob);
  //     const a = document.createElement("a");
  //     a.href = blobUrl;
  //     a.download = `Registro_Ventas_${activeCompany.ruc}_${new Date().toISOString().split("T")[0]}.xlsx`;
  //     document.body.appendChild(a);
  //     a.click();
  //     document.body.removeChild(a);
  //     window.URL.revokeObjectURL(blobUrl);

  //     notifications.show({
  //       title: "Excel Descargado",
  //       message:
  //         "El Registro de Ventas ha sido descargado en formato oficial .xlsx",
  //       color: "teal",
  //     });
  //   } catch (err: any) {
  //     notifications.show({
  //       title: "Error",
  //       message: err.message || "No se pudo descargar el archivo Excel",
  //       color: "red",
  //     });
  //   } finally {
  //     setIsDownloadingExcel(false);
  //   }
  // };

  const loadSeqRef = React.useRef(0);

  const loadDocs = async () => {
    if (!activeCompany) {
      setDocuments([]);
      setLoading(false);
      return;
    }
    const reqSeq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const q = new URLSearchParams();
      q.set("company_id", activeCompany.id.toString());
      q.set("is_test_mode", isTestMode ? "true" : "false");
      q.set("type_code", typeCode || "01,03");
      if (status) q.set("status", status);
      if (search.trim()) q.set("search", search.trim());
      if (startDate) q.set("start_date", startDate);
      if (endDate) q.set("end_date", endDate);

      const data = await apiRequest(`/documents?${q.toString()}`);
      if (reqSeq !== loadSeqRef.current) return;
      setDocuments(Array.isArray(data) ? data : []);
    } catch (err) {
      if (reqSeq !== loadSeqRef.current) return;
      console.error("Error loading documents:", err);
      setDocuments([]);
    } finally {
      if (reqSeq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setDocuments([]);
    if (!activeCompany?.id) return;
    loadDocs();
  }, [activeCompany?.id, isTestMode, typeCode, status, startDate, endDate]);

  useEffect(() => {
    const onDocumentUpdated = (e: Event) => {
      const updated = (e as CustomEvent).detail;
      if (!updated?.id) return;
      setDocuments((prev) =>
        prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d)),
      );
    };
    window.addEventListener("hania:document-updated", onDocumentUpdated);
    return () => {
      window.removeEventListener("hania:document-updated", onDocumentUpdated);
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadDocs();
  };

  const handleVoid = async () => {
    if (!voidDoc || voidReason.trim().length < 5) {
      notifications.show({
        title: "Atención",
        message: "Ingrese un motivo de anulación detallado",
        color: "orange",
      });
      return;
    }

    setIsVoiding(true);
    try {
      const updatedDoc = await apiRequest(`/documents/${voidDoc.id}/void`, {
        method: "POST",
        body: JSON.stringify({ reason: voidReason.trim() }),
      });
      const isVoidPending = updatedDoc.status === "void_pending";
      notifications.show({
        title: isVoidPending
          ? "Solicitud de Baja Enviada"
          : "Comprobante Anulado",
        message: isVoidPending
          ? `La solicitud de baja de ${voidDoc.series}-${voidDoc.correlative} fue enviada y está pendiente de confirmación SUNAT.`
          : `${voidDoc.series}-${voidDoc.correlative} fue dado de baja correctamente`,
        color: isVoidPending ? "orange" : "teal",
      });
      setDocuments((prev) =>
        prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)),
      );
      setVoidDoc(null);
      setVoidReason("");
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsVoiding(false);
    }
  };

  const handleSyncStatus = async (doc: any) => {
    if (!doc?.id || syncingIds[doc.id]) return;
    setSyncingIds((prev) => ({ ...prev, [doc.id]: true }));
    try {
      const updatedDoc = await apiRequest(`/documents/${doc.id}/sync-status`, {
        method: "POST",
      });
      setDocuments((prev) =>
        prev.map((d) => (d.id === updatedDoc.id ? { ...d, ...updatedDoc } : d)),
      );
      const isStillWaiting = [
        "pending",
        "sending",
        "processing",
        "waiting_sunat",
      ].includes(updatedDoc.status);
      const sunatDetail = updatedDoc.sunat_description?.trim();
      if (isStillWaiting) {
        notifications.show({
          title: "Sin cambios",
          message: sunatDetail
            ? `Sigue en espera en el facturador: ${sunatDetail}`
            : "Sigue en espera en el facturador",
          color: "blue",
        });
      } else {
        const info = getStatusBadgeInfo(updatedDoc.status);
        notifications.show({
          title: "Estado actualizado",
          message: sunatDetail
            ? `${info.label}: ${sunatDetail}`
            : `Estado actualizado: ${info.label}`,
          color: info.color,
        });
      }
    } catch (err: any) {
      const isUnavailable = err instanceof ApiError && err.status === 502;
      notifications.show({
        title: isUnavailable
          ? "Facturador no disponible"
          : "Error al consultar estado",
        message:
          err?.message || "No se pudo consultar el estado en el facturador",
        color: "red",
      });
    } finally {
      setSyncingIds((prev) => {
        const next = { ...prev };
        delete next[doc.id];
        return next;
      });
    }
  };

  const handleConfirmDeleteDoc = async () => {
    if (!docToDelete) return;
    setIsDeletingDoc(true);
    try {
      const deletedId = docToDelete.id;
      await apiRequest(`/documents/${deletedId}`, { method: "DELETE" });
      notifications.show({
        title: "Comprobante Archivado",
        message: `${docToDelete.series}-${docToDelete.correlative} fue archivado lógicamente (se mantiene en base de datos)`,
        color: "teal",
      });
      setDocuments((prev) => prev.filter((d) => d.id !== deletedId));
      setDocToDelete(null);
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsDeletingDoc(false);
    }
  };

  const typeLabels: Record<string, string> = {
    "01": "Factura",
    "03": "Boleta",
    "07": "Nota Crédito",
    "08": "Nota Débito",
  };

  const getStatusBadgeInfo = (st: string) => {
    switch (st) {
      case "accepted":
        return { label: "Aceptado por SUNAT", color: "teal" };
      case "pending":
        return { label: "Pendiente de envío", color: "orange" };
      case "processing":
      case "sending":
      case "waiting_sunat":
        return { label: "Enviando / En proceso", color: "blue" };
      case "rejected":
        return { label: "Rechazado por SUNAT", color: "red" };
      case "error":
      case "failed":
        return { label: "Error de comunicación", color: "pink" };
      case "void_pending":
        return { label: "Baja en proceso SUNAT", color: "orange" };
      case "voided":
        return { label: "Anulado / Baja", color: "gray" };
      default:
        return { label: st || "Pendiente", color: "orange" };
    }
  };

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Facturas / Boletas
          </Title>
        </div>

        <Group>
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={loading}
            onClick={loadDocs}
          >
            Recargar
          </Button>
          {/* <Button
            leftSection={<Download size={16} />}
            color="teal"
            style={{ backgroundColor: "#059669" }}
            onClick={handleDownloadExcel}
            loading={isDownloadingExcel}
          >
            Exportar Excel
          </Button> */}

          <Button
            component={Link}
            to="/emitir-comprobante"
            leftSection={<FilePlus size={16} />}
            color="amber"
            style={{ backgroundColor: "#D97706" }}
          >
            Nueva Factura / Boleta
          </Button>
        </Group>
      </Group>

      {/* Barra de Filtros y Búsqueda */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <form onSubmit={handleSearchSubmit}>
          <Group justify="space-between" wrap="wrap" gap="sm">
            <Group style={{ flex: 1 }} wrap="wrap" gap="sm">
              <TextInput
                size="xs"
                placeholder="Buscar por cliente, RUC o número de comprobante..."
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value.toUpperCase())}
                leftSection={<Search size={14} />}
                w={{ base: "100%", sm: 260, md: 320 }}
              />
              <Select
                size="xs"
                placeholder="Tipo de documento"
                value={typeCode}
                onChange={setTypeCode}
                clearable
                data={[
                  { value: "01", label: "Facturas (01)" },
                  { value: "03", label: "Boletas (03)" },
                ]}
                w={{ base: "100%", sm: 170 }}
              />
              <Select
                size="xs"
                placeholder="Estado SUNAT"
                value={status}
                onChange={setStatus}
                clearable
                data={[
                  { value: "accepted", label: "Aceptado por SUNAT" },
                  { value: "pending", label: "Pendiente de envío" },
                  { value: "processing", label: "Enviando / En proceso" },
                  { value: "rejected", label: "Rechazado por SUNAT" },
                  { value: "error", label: "Error de comunicación" },
                  { value: "void_pending", label: "Baja en proceso SUNAT" },
                  { value: "voided", label: "Anulados / Baja" },
                ]}
                w={{ base: "100%", sm: 190 }}
              />
              <Button size="xs" type="submit" variant="default">
                Filtrar
              </Button>
            </Group>
          </Group>
        </form>
      </Paper>

      {/* Tabla de Documentos */}
      <Paper
        withBorder
        radius="md"
        style={{ backgroundColor: "#FFFFFF", overflow: "hidden" }}
      >
        {loading ? (
          <Center p="xl">
            <Loader color="amber" />
          </Center>
        ) : documents.length === 0 ? (
          <Center p="xl">
            <Box ta="center">
              <FileSpreadsheet size={48} color="#94A3B8" />
              <Text c="dimmed" mt="sm">
                No se encontraron comprobantes con los filtros seleccionados
              </Text>
            </Box>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={820}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                  <Table.Th>Comprobante</Table.Th>
                  <Table.Th>Fecha Emisión</Table.Th>
                  <Table.Th>Cliente / Destinatario</Table.Th>
                  <Table.Th>Importe Total</Table.Th>
                  <Table.Th>Estado SUNAT</Table.Th>
                  <Table.Th w={250} style={{ textAlign: "center" }}>
                    Descargas & Acciones
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {documents.map((doc) => {
                  const badgeInfo = getStatusBadgeInfo(doc.status);
                  return (
                    <Table.Tr key={doc.id}>
                      <Table.Td>
                        <Group gap={6}>
                          <Badge
                            size="sm"
                            variant="light"
                            color={
                              doc.type_code === "01"
                                ? "blue"
                                : doc.type_code === "03"
                                  ? "green"
                                  : "orange"
                            }
                          >
                            {typeLabels[doc.type_code] || doc.type_code}
                          </Badge>
                          <Text
                            size="sm"
                            fw={700}
                            style={{ fontFamily: "monospace" }}
                          >
                            {doc.document_number}
                          </Text>
                        </Group>
                        <Group gap={4} mt={2}>
                          {doc.is_test_mode && (
                            <Badge size="sm" color="yellow" variant="filled">
                              Modo Prueba
                            </Badge>
                          )}
                          {doc.is_advance && (
                            <Badge size="sm" color="cyan" variant="filled">
                              ANTICIPO • Saldo:{" "}
                              {doc.currency === "PEN" ? "S/" : "$"}{" "}
                              {formatNumber(doc.advance_balance ?? 0)}
                            </Badge>
                          )}
                          {doc.has_deductions && (
                            <Badge size="sm" color="indigo" variant="light">
                              Deduce Anticipo
                            </Badge>
                          )}
                        </Group>
                      </Table.Td>

                      <Table.Td>
                        <Text size="sm">{doc.issue_date}</Text>
                        <Text size="xs" c="dimmed">
                          {doc.payment_method === "credito"
                            ? "Al Crédito"
                            : "Contado"}
                        </Text>
                      </Table.Td>

                      <Table.Td>
                        <Text size="sm" fw={600} lineClamp={1}>
                          {doc.client_name}
                        </Text>
                        <Text size="11px" c="dimmed">
                          RUC/DNI: {doc.client_doc_number}
                        </Text>
                      </Table.Td>

                      <Table.Td>
                        <Text size="sm" fw={700}>
                          {doc.currency === "PEN" ? "S/" : "$"}{" "}
                          {formatNumber(doc.total)}
                        </Text>
                        {doc.detraction && (
                          <Text size="xs" c="orange.8">
                            Detracción: S/{" "}
                            {formatNumber(doc.detraction.amount || 0, 0)}
                          </Text>
                        )}
                      </Table.Td>

                      <Table.Td>
                        <Badge size="sm" color={badgeInfo.color}>
                          {badgeInfo.label}
                        </Badge>
                        {doc.sunat_description && (
                          <Tooltip
                            label={doc.sunat_description}
                            multiline
                            maw={360}
                            withArrow
                          >
                            <Text
                              size="xs"
                              c={
                                ["rejected", "failed", "error"].includes(
                                  doc.status,
                                )
                                  ? "red.7"
                                  : ["waiting_sunat", "void_pending"].includes(
                                        doc.status,
                                      )
                                    ? "orange.8"
                                    : "dimmed"
                              }
                              lineClamp={2}
                              mt={4}
                              maw={260}
                            >
                              {doc.sunat_description}
                            </Text>
                          </Tooltip>
                        )}
                        {Array.isArray(doc.sunat_notes) &&
                          doc.sunat_notes.length > 0 && (
                            <Tooltip
                              label={doc.sunat_notes.join("\n")}
                              multiline
                              maw={360}
                              withArrow
                            >
                              <Text
                                size="11px"
                                c="orange.8"
                                lineClamp={2}
                                mt={2}
                                maw={260}
                              >
                                Obs. SUNAT: {doc.sunat_notes.join(" | ")}
                              </Text>
                            </Tooltip>
                          )}
                      </Table.Td>

                      <Table.Td style={{ textAlign: "center" }}>
                        <Group gap="sm" justify="center">
                          {doc.facturador_document_id &&
                            doc.status !== "voided" && (
                              <Tooltip label="Consultar estado">
                                <ActionIcon
                                  variant="light"
                                  color="indigo"
                                  size="sm"
                                  loading={Boolean(syncingIds[doc.id])}
                                  disabled={Boolean(syncingIds[doc.id])}
                                  onClick={() => handleSyncStatus(doc)}
                                >
                                  <RefreshCw size={14} />
                                </ActionIcon>
                              </Tooltip>
                            )}

                          {doc.pdf_url && (
                            <Tooltip label="Ver / Imprimir PDF">
                              <ActionIcon
                                component="a"
                                href={doc.pdf_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="light"
                                color="blue"
                                size="sm"
                              >
                                <FileText size={14} />
                              </ActionIcon>
                            </Tooltip>
                          )}

                          {doc.xml_url && doc.status !== "failed" && (
                            <Tooltip label="Descargar XML">
                              <ActionIcon
                                component="a"
                                href={doc.xml_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="light"
                                color="teal"
                                size="sm"
                              >
                                <FileCode size={14} />
                              </ActionIcon>
                            </Tooltip>
                          )}

                          {doc.cdr_url && doc.status === "accepted" && (
                            <Tooltip label="Descargar CDR">
                              <ActionIcon
                                component="a"
                                href={doc.cdr_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="light"
                                color="grape"
                                size="sm"
                              >
                                <CheckSquare size={14} />
                              </ActionIcon>
                            </Tooltip>
                          )}

                          {doc.status !== "voided" &&
                            (doc.type_code === "01" ||
                              doc.type_code === "03") && (
                              <Tooltip label="Anular (Nota de Crédito)">
                                <ActionIcon
                                  component={Link}
                                  to={`/notas-credito-debito/nueva?docId=${doc.id}&affectedType=${doc.type_code}&affectedSeries=${doc.series}&affectedCorr=${doc.correlative}&clientDoc=${doc.client_doc_number}&clientName=${encodeURIComponent(doc.client_name)}&amount=${doc.total_taxable}&currency=${doc.currency}&reasonCode=01`}
                                  variant="light"
                                  color="red"
                                  size="sm"
                                >
                                  <Ban size={14} />
                                </ActionIcon>
                              </Tooltip>
                            )}

                          {doc.status !== "voided" &&
                            doc.status !== "void_pending" &&
                            doc.type_code !== "01" &&
                            doc.type_code !== "03" && (
                              <Tooltip label="Dar de Baja">
                                <ActionIcon
                                  variant="light"
                                  color="red"
                                  size="sm"
                                  onClick={() => {
                                    setVoidDoc(doc);
                                    setVoidReason("");
                                  }}
                                >
                                  <Ban size={14} />
                                </ActionIcon>
                              </Tooltip>
                            )}

                          {/* {(doc.type_code === "01" || doc.type_code === "03") &&
                            doc.status !== "voided" && (
                              <Tooltip label="Emitir Nota de Crédito / Débito">
                                <ActionIcon
                                  component={Link}
                                  to={`/notas-credito-debito/nueva?docId=${doc.id}&affectedType=${doc.type_code}&affectedSeries=${doc.series}&affectedCorr=${doc.correlative}&clientDoc=${doc.client_doc_number}&clientName=${encodeURIComponent(doc.client_name)}&amount=${doc.total_taxable}&currency=${doc.currency}`}
                                  variant="light"
                                  color="orange"
                                  size="sm"
                                >
                                  <FileDiff size={14} />
                                </ActionIcon>
                              </Tooltip>
                            )} */}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>

      {/* Modal de Anulación / Baja SUNAT */}
      <Modal
        opened={!!voidDoc}
        onClose={() => setVoidDoc(null)}
        title="Dar de Baja"
        centered
        size="md"
      >
        <Box p="sm">
          <Text size="sm" mb="sm">
            Está a punto de dar de baja el comprobante{" "}
            <b>
              {voidDoc?.series}-{voidDoc?.correlative}
            </b>
            .
          </Text>
          <Textarea
            size="xs"
            label="Motivo de Anulación (Requerido por SUNAT)"
            placeholder="Ej. Error en RUC, anulación de la operación comercial, etc."
            required
            minRows={3}
            value={voidReason}
            onChange={(e) => setVoidReason(e.currentTarget.value.toUpperCase())}
            mb="md"
          />

          <Group justify="flex-end">
            <Button variant="default" onClick={() => setVoidDoc(null)}>
              Cancelar
            </Button>
            <Button color="red" loading={isVoiding} onClick={handleVoid}>
              Confirmar Anulación
            </Button>
          </Group>
        </Box>
      </Modal>

      {/* Modal Confirmación de Eliminación Lógica */}
      <Modal
        opened={!!docToDelete}
        onClose={() => setDocToDelete(null)}
        title="Confirmar Eliminación Lógica"
        centered
        size="sm"
      >
        <Box p="sm">
          <Text size="sm" mb="sm">
            ¿Desea archivar el comprobante{" "}
            <b>
              {docToDelete?.series}-{docToDelete?.correlative}
            </b>
            ?
          </Text>
          <Text size="sm" c="dimmed" mb="lg">
            Se aplicará eliminación lógica. El comprobante dejará de mostrarse
            en la bandeja activa, pero se preservará íntegramente en la base de
            datos para cumplimiento tributario y fiscalizaciones de SUNAT.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDocToDelete(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={isDeletingDoc}
              onClick={handleConfirmDeleteDoc}
            >
              Archivar Comprobante
            </Button>
          </Group>
        </Box>
      </Modal>
    </Box>
  );
};
