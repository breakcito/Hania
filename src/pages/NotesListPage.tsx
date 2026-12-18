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
  FileDiff,
  RefreshCw,
} from "lucide-react";
import { ApiError, apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { formatNumber } from "../utils/formatNumber";

interface NoteData {
  affected_type?: string;
  affected_series?: string;
  affected_correlative?: number | string;
  code?: string;
  reason?: string;
}

interface NoteDocument {
  id: number;
  type_code: string;
  series: string;
  correlative: number;
  document_number: string;
  issue_date: string;
  currency: string;
  total: number;
  status: string;
  sunat_code?: string | null;
  sunat_description?: string | null;
  sunat_notes?: string[] | null;
  is_test_mode?: boolean;
  client_doc_number: string;
  client_name: string;
  facturador_document_id?: string | null;
  pdf_url?: string | null;
  xml_url?: string | null;
  cdr_url?: string | null;
  note_data?: NoteData | null;
}

const NOTE_TYPE_LABELS: Record<string, string> = {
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

export const NotesListPage: React.FC = () => {
  const { activeCompany, isTestMode, startDate, endDate } = useApp();
  const [notes, setNotes] = useState<NoteDocument[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [search, setSearch] = useState("");
  const [typeCode, setTypeCode] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const [voidDoc, setVoidDoc] = useState<NoteDocument | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);

  const [syncingIds, setSyncingIds] = useState<Record<number, boolean>>({});
  const loadSeqRef = React.useRef(0);

  const loadNotes = React.useCallback(async () => {
    if (!activeCompany) {
      setNotes([]);
      setLoading(false);
      return;
    }
    const reqSeq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const q = new URLSearchParams();
      q.set("company_id", activeCompany.id.toString());
      q.set("is_test_mode", isTestMode ? "true" : "false");
      q.set("type_code", typeCode || "07,08");
      if (status) q.set("status", status);
      if (search.trim()) q.set("search", search.trim());
      if (startDate) q.set("start_date", startDate);
      if (endDate) q.set("end_date", endDate);

      const data = await apiRequest<NoteDocument[]>(`/documents?${q.toString()}`);
      if (reqSeq !== loadSeqRef.current) return;
      setNotes(Array.isArray(data) ? data : []);
    } catch (err) {
      if (reqSeq !== loadSeqRef.current) return;
      console.error("Error loading notes:", err);
      setNotes([]);
    } finally {
      if (reqSeq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeCompany, isTestMode, typeCode, status, search, startDate, endDate]);

  useEffect(() => {
    if (!activeCompany?.id) return;
    const timer = window.setTimeout(() => {
      void loadNotes();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeCompany?.id, isTestMode, typeCode, status, startDate, endDate, loadNotes]);

  useEffect(() => {
    const onDocumentUpdated = (e: Event) => {
      const updated = (e as CustomEvent).detail;
      if (!updated?.id) return;
      setNotes((prev) =>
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
    loadNotes();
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
      const updatedDoc = await apiRequest<NoteDocument>(
        `/documents/${voidDoc.id}/void`,
        {
          method: "POST",
          body: JSON.stringify({ reason: voidReason.trim() }),
        },
      );
      const isVoidPending = updatedDoc.status === "void_pending";
      notifications.show({
        title: isVoidPending ? "Solicitud de Baja Enviada" : "Nota Anulada",
        message: isVoidPending
          ? `La solicitud de baja de ${voidDoc.series}-${voidDoc.correlative} fue enviada y está pendiente de confirmación SUNAT.`
          : `${voidDoc.series}-${voidDoc.correlative} fue dada de baja correctamente`,
        color: isVoidPending ? "orange" : "teal",
      });
      setNotes((prev) =>
        prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)),
      );
      setVoidDoc(null);
      setVoidReason("");
    } catch (err: unknown) {
      notifications.show({
        title: "Error",
        message:
          err instanceof Error ? err.message : "No se pudo anular la nota",
        color: "red",
      });
    } finally {
      setIsVoiding(false);
    }
  };

  const handleSyncStatus = async (doc: NoteDocument) => {
    if (!doc?.id || syncingIds[doc.id]) return;
    setSyncingIds((prev) => ({ ...prev, [doc.id]: true }));
    try {
      const updatedDoc = await apiRequest<NoteDocument>(
        `/documents/${doc.id}/sync-status`,
        {
          method: "POST",
        },
      );
      setNotes((prev) =>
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
    } catch (err: unknown) {
      const isUnavailable = err instanceof ApiError && err.status === 502;
      notifications.show({
        title: isUnavailable
          ? "Facturador no disponible"
          : "Error al consultar estado",
        message:
          err instanceof Error
            ? err.message
            : "No se pudo consultar el estado en el facturador",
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

  return (
    <Box>
      <Group justify="space-between" mb="lg" wrap="wrap" gap="xs">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Notas de Crédito / Débito
          </Title>
        </div>

        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={loading}
            onClick={loadNotes}
          >
            Recargar
          </Button>
          <Button
            component={Link}
            to="/notas-credito-debito/nueva"
            leftSection={<FilePlus size={16} />}
            color="amber"
            style={{ backgroundColor: "#D97706" }}
          >
            Nueva Nota de Crédito / Débito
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
                placeholder="Buscar por cliente, RUC o serie de nota..."
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value.toUpperCase())}
                leftSection={<Search size={14} />}
                w={{ base: "100%", sm: 260, md: 320 }}
              />
              <Select
                size="xs"
                placeholder="Tipo de nota"
                value={typeCode}
                onChange={setTypeCode}
                clearable
                data={[
                  { value: "07", label: "Notas de Crédito (07)" },
                  { value: "08", label: "Notas de Débito (08)" },
                ]}
                w={{ base: "100%", sm: 200 }}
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

      {/* Tabla de Notas */}
      <Paper
        withBorder
        radius="md"
        style={{ backgroundColor: "#FFFFFF", overflow: "hidden" }}
      >
        {loading ? (
          <Center p="xl">
            <Loader color="amber" />
          </Center>
        ) : notes.length === 0 ? (
          <Center p="xl">
            <Box ta="center">
              <FileDiff size={48} color="#94A3B8" />
              <Text c="dimmed" mt="sm">
                No se encontraron notas de crédito o débito con los filtros
                seleccionados
              </Text>
            </Box>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={860}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                  <Table.Th>Nota</Table.Th>
                  <Table.Th>Fecha Emisión</Table.Th>
                  <Table.Th>Comprobante Afectado</Table.Th>
                  <Table.Th>Cliente</Table.Th>
                  <Table.Th>Importe Total</Table.Th>
                  <Table.Th>Estado SUNAT</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>
                    Descargas & Acciones
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {notes.map((doc) => {
                  const badgeInfo = getStatusBadgeInfo(doc.status);
                  const affectedSeries = doc.note_data?.affected_series;
                  const affectedCorr = doc.note_data?.affected_correlative;
                  const affectedRef =
                    affectedSeries && affectedCorr != null
                      ? `${affectedSeries}-${String(affectedCorr).padStart(8, "0")}`
                      : "-";
                  const reasonText = doc.note_data?.reason || "";
                  return (
                    <Table.Tr key={doc.id}>
                      <Table.Td>
                        <Group gap={6}>
                          <Badge
                            size="sm"
                            variant="light"
                            color={doc.type_code === "07" ? "orange" : "grape"}
                          >
                            {NOTE_TYPE_LABELS[doc.type_code] || doc.type_code}
                          </Badge>
                          <Text
                            size="sm"
                            fw={700}
                            style={{ fontFamily: "monospace" }}
                          >
                            {doc.document_number}
                          </Text>
                        </Group>
                        {doc.is_test_mode && (
                          <Group gap={4} mt={2}>
                            <Badge size="sm" color="yellow" variant="filled">
                              Modo Prueba
                            </Badge>
                          </Group>
                        )}
                      </Table.Td>

                      <Table.Td>
                        <Text size="sm">{doc.issue_date}</Text>
                      </Table.Td>

                      <Table.Td>
                        <Text
                          size="sm"
                          fw={600}
                          style={{ fontFamily: "monospace" }}
                        >
                          {affectedRef}
                        </Text>
                        {reasonText && (
                          <Text size="11px" c="dimmed" lineClamp={1}>
                            {doc.note_data?.code
                              ? `${doc.note_data.code} - `
                              : ""}
                            {reasonText}
                          </Text>
                        )}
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

                      <Table.Td style={{ textAlign: "right" }}>
                        <Group gap="sm" justify="flex-end">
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
                            doc.status !== "void_pending" && (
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

      {/* Modal de Comunicación de Baja / Anulación SUNAT */}
      <Modal
        opened={!!voidDoc}
        onClose={() => setVoidDoc(null)}
        title={`Anular / Dar de Baja ${voidDoc?.document_number}`}
        centered
      >
        <Box p="xs">
          <Text size="sm" mb="md">
            Esta acción enviará una <b>Comunicación de Baja (RA)</b> o{" "}
            <b>Resumen Diario</b> oficial a SUNAT para invalidar esta nota.
          </Text>
          <Textarea
            size="xs"
            label="Motivo de Anulación / Baja (Obligatorio)"
            placeholder="Ej. Error en los datos consignados en la nota"
            value={voidReason}
            onChange={(e) => setVoidReason(e.currentTarget.value)}
            minRows={3}
            mb="lg"
            required
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setVoidDoc(null)}>
              Cancelar
            </Button>
            <Button color="red" loading={isVoiding} onClick={handleVoid}>
              Confirmar Baja en SUNAT
            </Button>
          </Group>
        </Box>
      </Modal>
    </Box>
  );
};
