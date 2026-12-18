import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Paper,
  Title,
  Text,
  Group,
  Table,
  Badge,
  Button,
  ActionIcon,
  Modal,
  Textarea,
  Loader,
  Center,
  Box,
  Tooltip,
  Alert,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Truck,
  Plus,
  FileText,
  FileCode,
  Ban,
  Trash2,
  Edit,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { formatNumber } from "../utils/formatNumber";

export const DespatchesListPage: React.FC = () => {
  const { activeCompany, isTestMode, startDate, endDate } = useApp();
  const navigate = useNavigate();
  const [despatches, setDespatches] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [voidGre, setVoidGre] = useState<any | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);

  const [greToCorrect, setGreToCorrect] = useState<any | null>(null);

  const [greToDelete, setGreToDelete] = useState<any | null>(null);
  const [isDeletingGre, setIsDeletingGre] = useState(false);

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
      case "voided":
        return { label: "Anulado / Baja", color: "gray" };
      default:
        return { label: st || "Pendiente", color: "orange" };
    }
  };

  const loadSeqRef = React.useRef(0);

  const loadDespatches = async () => {
    if (!activeCompany) {
      setDespatches([]);
      setLoading(false);
      return;
    }
    const reqSeq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const q = new URLSearchParams();
      q.set("company_id", activeCompany.id.toString());
      q.set("is_test_mode", isTestMode ? "true" : "false");
      if (startDate) q.set("start_date", startDate);
      if (endDate) q.set("end_date", endDate);
      const data = await apiRequest(`/despatches?${q.toString()}`);
      if (reqSeq !== loadSeqRef.current) return;
      setDespatches(Array.isArray(data) ? data : []);
    } catch (err) {
      if (reqSeq !== loadSeqRef.current) return;
      console.error("Error loading despatches:", err);
      setDespatches([]);
    } finally {
      if (reqSeq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setDespatches([]);
    if (!activeCompany?.id) return;
    loadDespatches();
  }, [activeCompany?.id, isTestMode, startDate, endDate]);

  useEffect(() => {
    const onDespatchUpdated = (e: Event) => {
      const updated = (e as CustomEvent).detail;
      if (!updated?.id) return;
      setDespatches((prev) =>
        prev.map((g) => (g.id === updated.id ? { ...g, ...updated } : g)),
      );
    };
    window.addEventListener("hania:despatch-updated", onDespatchUpdated);
    return () => {
      window.removeEventListener("hania:despatch-updated", onDespatchUpdated);
    };
  }, []);

  const handleVoid = async () => {
    if (!voidGre || voidReason.trim().length < 5) {
      notifications.show({
        title: "Atención",
        message: "Ingrese un motivo de anulación válido",
        color: "orange",
      });
      return;
    }
    setIsVoiding(true);
    try {
      const updatedGre = await apiRequest(`/despatches/${voidGre.id}/void`, {
        method: "POST",
        body: JSON.stringify({ reason: voidReason.trim() }),
      });
      notifications.show({
        title: "GRE Anulada",
        message: "La guía fue anulada correctamente",
        color: "teal",
      });
      setDespatches((prev) =>
        prev.map((g) => (g.id === updatedGre.id ? updatedGre : g)),
      );
      setVoidGre(null);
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

  const handleConfirmDeleteGre = async () => {
    if (!greToDelete) return;
    setIsDeletingGre(true);
    try {
      const deletedId = greToDelete.id;
      await apiRequest(`/despatches/${deletedId}`, { method: "DELETE" });
      notifications.show({
        title: "Guía Archivada",
        message: `${greToDelete.despatch_number} fue archivada lógicamente (se preserva en base de datos)`,
        color: "teal",
      });
      setDespatches((prev) => prev.filter((g) => g.id !== deletedId));
      setGreToDelete(null);
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsDeletingGre(false);
    }
  };

  return (
    <Box>
      <Group justify="space-between" mb="lg" wrap="wrap" gap="xs">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Guías Electrónicas
          </Title>
        </div>

        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={loading}
            onClick={loadDespatches}
          >
            Recargar
          </Button>
          <Button
            component={Link}
            to="/guias/nueva"
            leftSection={<Plus size={16} />}
            color="amber"
            style={{ backgroundColor: "#D97706" }}
          >
            Emitir Nueva GRE
          </Button>
        </Group>
      </Group>

      <Paper
        withBorder
        radius="md"
        style={{ backgroundColor: "#FFFFFF", overflow: "hidden" }}
      >
        {loading ? (
          <Center p="xl">
            <Loader color="amber" />
          </Center>
        ) : despatches.length === 0 ? (
          <Center p="xl">
            <Box ta="center">
              <Truck size={48} color="#94A3B8" />
              <Text c="dimmed" mt="xs">
                No hay guías registradas
              </Text>
            </Box>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={820}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                  <Table.Th>Número GRE</Table.Th>
                  <Table.Th>Fechas</Table.Th>
                  <Table.Th>Destinatario</Table.Th>
                  <Table.Th>Modalidad / Motivo</Table.Th>
                  <Table.Th>Peso Carga</Table.Th>
                  <Table.Th>Estado SUNAT</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>
                    Archivos & Acciones
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {despatches.map((gre) => {
                  const badgeInfo = getStatusBadgeInfo(gre.status);
                  return (
                    <Table.Tr key={gre.id}>
                      <Table.Td>
                        <Group gap={6}>
                          <Badge
                            size="xs"
                            color={gre.type_code === "31" ? "grape" : "blue"}
                            variant="light"
                          >
                            {gre.type_code === "31"
                              ? "Transportista"
                              : "Remitente"}
                          </Badge>
                          <Text
                            size="sm"
                            fw={700}
                            style={{ fontFamily: "monospace" }}
                          >
                            {gre.despatch_number}
                          </Text>
                        </Group>
                        <Group gap={4} mt={2}>
                          {gre.is_test_mode && (
                            <Badge size="xs" color="yellow" variant="filled">
                              Modo Prueba
                            </Badge>
                          )}
                          {gre.is_referential_weight && (
                            <Badge size="xs" color="orange" variant="light">
                              Peso Referencial
                            </Badge>
                          )}
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs">Traslado: {gre.transfer_date}</Text>
                        <Text size="10px" c="dimmed">
                          Emisión: {gre.issue_date}
                          {gre.delivery_date
                            ? ` • Entrega: ${gre.delivery_date}`
                            : ""}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" fw={600} lineClamp={1}>
                          {gre.recipient?.name}
                        </Text>
                        <Text size="11px" c="dimmed">
                          RUC: {gre.recipient?.doc_number}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge
                          size="xs"
                          variant="outline"
                          color={
                            gre.transport_mode === "01" ? "blue" : "indigo"
                          }
                        >
                          {gre.transport_mode === "01" ? "Público" : "Privado"}
                        </Badge>
                        <Text size="10px" c="dimmed" mt={2}>
                          Cód. Motivo: {gre.transfer_reason || "01"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" fw={700}>
                          {formatNumber(gre.total_weight, 3)} {gre.weight_unit}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge size="sm" color={badgeInfo.color}>
                          {badgeInfo.label}
                        </Badge>
                        {gre.sunat_description && (
                          <Text size="10px" c="dimmed" lineClamp={1} mt={2}>
                            {gre.sunat_description}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td style={{ textAlign: "right" }}>
                        <Group gap="xs" justify="flex-end">
                          {gre.pdf_url && (
                            <Tooltip label="Ver / Imprimir PDF">
                              <ActionIcon
                                component="a"
                                href={gre.pdf_url}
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

                          {gre.xml_url && gre.status !== "failed" && (
                            <Tooltip label="Descargar XML">
                              <ActionIcon
                                component="a"
                                href={gre.xml_url}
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

                          {gre.status !== "voided" && (
                            <Tooltip label="Editar / Corregir Guía (Anula esta guía y emite una nueva)">
                              <ActionIcon
                                variant="light"
                                color="amber"
                                size="sm"
                                onClick={() => setGreToCorrect(gre)}
                              >
                                <Edit size={14} />
                              </ActionIcon>
                            </Tooltip>
                          )}

                          {gre.status !== "voided" && (
                            <Tooltip label="Anular Guía">
                              <ActionIcon
                                variant="light"
                                color="red"
                                size="sm"
                                onClick={() => {
                                  setVoidGre(gre);
                                  setVoidReason("");
                                }}
                              >
                                <Ban size={14} />
                              </ActionIcon>
                            </Tooltip>
                          )}

                          <Tooltip label="Archivar guía (eliminación lógica)">
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              size="sm"
                              onClick={() => setGreToDelete(gre)}
                            >
                              <Trash2 size={14} />
                            </ActionIcon>
                          </Tooltip>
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

      {/* Modal de Confirmación para Editar / Corregir Guía (Baja + Nueva Guía) */}
      <Modal
        opened={!!greToCorrect}
        onClose={() => setGreToCorrect(null)}
        title="Corregir Guía de Remisión Emitida"
        centered
        size="md"
      >
        <Box p="xs">
          <Alert
            color="orange"
            icon={<AlertTriangle size={18} />}
            title="Atención: Procedimiento Tributario de Corrección"
            mb="md"
          >
            <Text size="xs">
              Según normativa de SUNAT, una Guía de Remisión ya emitida no se
              modifica sobre el mismo correlativo. Al continuar, el sistema{" "}
              <b>
                precargará todos los datos de la guía{" "}
                {greToCorrect?.despatch_number}
              </b>{" "}
              y, al confirmar la emisión,{" "}
              <b>dará de baja automáticamente la guía anterior</b> y emitirá una
              nueva guía corregida.
            </Text>
          </Alert>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setGreToCorrect(null)}>
              Cancelar
            </Button>
            <Button
              color="amber"
              style={{ backgroundColor: "#D97706" }}
              onClick={() => {
                const targetId = greToCorrect.id;
                setGreToCorrect(null);
                navigate(`/guias/nueva?editGreId=${targetId}`);
              }}
            >
              Continuar y Cargar Datos para Corregir
            </Button>
          </Group>
        </Box>
      </Modal>

      {/* Modal de Anulación GRE */}
      <Modal
        opened={!!voidGre}
        onClose={() => setVoidGre(null)}
        title="Anular Guía de Remisión"
        centered
        size="md"
      >
        <Box p="xs">
          <Text size="sm" mb="xs">
            ¿Está seguro de anular la guía <b>{voidGre?.despatch_number}</b>?
          </Text>
          <Textarea
            size="xs"
            label="Motivo de Anulación"
            placeholder="Ej. Suspensión de viaje o cambio de unidad de transporte"
            required
            minRows={3}
            value={voidReason}
            onChange={(e) => setVoidReason(e.currentTarget.value)}
            mb="md"
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setVoidGre(null)}>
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
        opened={!!greToDelete}
        onClose={() => setGreToDelete(null)}
        title="Confirmar Eliminación Lógica"
        centered
        size="sm"
      >
        <Box p="xs">
          <Text size="sm" mb="sm">
            ¿Desea archivar la guía de remisión{" "}
            <b>{greToDelete?.despatch_number}</b>?
          </Text>
          <Text size="xs" c="dimmed" mb="lg">
            Se aplicará eliminación lógica. La guía no aparecerá en el listado
            activo pero su registro y puntos de partida/llegada se mantendrán
            archivados en la base de datos para auditoría fiscal.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setGreToDelete(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={isDeletingGre}
              onClick={handleConfirmDeleteGre}
            >
              Archivar Guía
            </Button>
          </Group>
        </Box>
      </Modal>
    </Box>
  );
};
