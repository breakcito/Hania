import React, { useState, useEffect } from "react";
import {
  Paper,
  Title,
  Text,
  Group,
  Button,
  Table,
  Badge,
  Modal,
  TextInput,
  Select,
  NumberInput,
  Loader,
  Center,
  Box,
  SimpleGrid,
  Card,
  Divider,
  ActionIcon,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { modals } from "@mantine/modals";
import {
  Hash,
  Plus,
  Layers,
  FileCheck,
  Truck,
  RotateCw,
  Edit,
  Trash2,
  Building,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

export const SeriesPage: React.FC = () => {
  const { activeCompany, companies } = useApp();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    activeCompany ? String(activeCompany.id) : null,
  );
  const [seriesList, setSeriesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activeCompany?.id) {
      setSelectedCompanyId(String(activeCompany.id));
    }
  }, [activeCompany?.id]);

  const selectedCompany =
    companies.find((c) => String(c.id) === selectedCompanyId) || activeCompany;

  // Modal Crear / Editar Serie
  const [modalOpened, setModalOpened] = useState(false);
  const [editingSeries, setEditingSeries] = useState<any | null>(null);
  const [docType, setDocType] = useState<string>("01");
  const [seriesCode, setSeriesCode] = useState<string>("");
  const [correlativeStart, setCorrelativeStart] = useState<number>(0);
  const [description, setDescription] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadSeries = async () => {
    if (!selectedCompany) return;
    setLoading(true);
    try {
      const data = await apiRequest(`/series?company_id=${selectedCompany.id}`);
      setSeriesList(data || []);
    } catch (err: any) {
      notifications.show({
        title: "Error al cargar",
        message: err.message || "No se pudieron obtener las series",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSeries();
  }, [selectedCompany?.id]);

  const handleOpenCreate = () => {
    setEditingSeries(null);
    setDocType("01");
    setSeriesCode("");
    setCorrelativeStart(0);
    setDescription("");
    setModalOpened(true);
  };

  const handleOpenEdit = (ser: any) => {
    setEditingSeries(ser);
    setDocType(ser.document_type);
    setSeriesCode(ser.series);
    setCorrelativeStart(ser.correlative_current || 0);
    setDescription(ser.description || "");
    setModalOpened(true);
  };

  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !seriesCode.trim()) {
      notifications.show({
        title: "Campo requerido",
        message: "Ingrese el código de la serie (Ej. F002, B002, T002)",
        color: "orange",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        company_id: selectedCompany.id,
        document_type: docType,
        series: seriesCode.trim().toUpperCase(),
        correlative_current: Number(correlativeStart) || 0,
        description: description.trim() || null,
        is_active: true,
      };

      let savedSeries: any;
      if (editingSeries) {
        savedSeries = await apiRequest(`/series/${editingSeries.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Serie Actualizada",
          message: `La serie ${seriesCode.toUpperCase()} y su correlativo fueron actualizados`,
          color: "teal",
        });
      } else {
        savedSeries = await apiRequest("/series", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Serie Registrada",
          message: `La serie ${seriesCode.toUpperCase()} fue creada correctamente`,
          color: "teal",
        });
      }

      setSeriesList((prev) => {
        const exists = prev.some((s) => s.id === savedSeries.id);
        const next = exists
          ? prev.map((s) => (s.id === savedSeries.id ? savedSeries : s))
          : [...prev, savedSeries];
        return [...next].sort((a, b) => {
          const typeDiff = String(a.document_type || "").localeCompare(
            String(b.document_type || ""),
          );
          if (typeDiff !== 0) return typeDiff;
          return String(a.series || "").localeCompare(String(b.series || ""));
        });
      });

      setModalOpened(false);
      setEditingSeries(null);
      setSeriesCode("");
      setCorrelativeStart(0);
      setDescription("");
    } catch (err: any) {
      notifications.show({
        title: "Error al registrar",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSeries = (id: number) => {
    modals.openConfirmModal({
      title: "Desactivar serie",
      centered: true,
      children: (
        <Text size="sm">¿Seguro que deseas desactivar esta serie?</Text>
      ),
      labels: { confirm: "Desactivar", cancel: "Cancelar" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await apiRequest(`/series/${id}`, { method: "DELETE" });
          notifications.show({
            title: "Serie Desactivada",
            message: "La serie ha sido desactivada",
            color: "teal",
          });
          setSeriesList((prev) => prev.filter((s) => s.id !== id));
        } catch (err: any) {
          notifications.show({
            title: "Error",
            message: err.message,
            color: "red",
          });
        }
      },
    });
  };

  const docTypeLabels: Record<string, { label: string; color: string }> = {
    "01": { label: "Factura Electrónica", color: "blue" },
    "03": { label: "Boleta de Venta", color: "green" },
    "07": { label: "Nota de Crédito", color: "orange" },
    "08": { label: "Nota de Débito", color: "grape" },
    "09": { label: "Guía Remitente", color: "teal" },
    "31": { label: "Guía Transportista", color: "cyan" },
  };

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Series y Correlativos de Comprobantes
          </Title>
          <Text size="sm" c="dimmed">
            Control de numeración oficial para{" "}
            <strong>{selectedCompany?.business_name}</strong>
          </Text>
        </div>

        <Group>
          <Button
            leftSection={<RotateCw size={15} />}
            variant="default"
            onClick={loadSeries}
            loading={loading}
          >
            Recargar
          </Button>
          <Button
            leftSection={<Plus size={16} />}
            color="amber"
            style={{ backgroundColor: "#D97706" }}
            onClick={handleOpenCreate}
          >
            Nueva Serie
          </Button>
        </Group>
      </Group>

      {/* Resumen por tipo de comprobante */}
      <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} mb="xl">
        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="blue.8">
              FACTURAS (01)
            </Text>
            <FileCheck size={18} color="#2563EB" />
          </Group>
          <Text size="xl" fw={700}>
            {seriesList.find((s) => s.document_type === "01")?.series || "F001"}
          </Text>
          <Text size="xs" c="dimmed">
            Último N°:{" "}
            {seriesList.find((s) => s.document_type === "01")
              ?.correlative_current || 0}
          </Text>
        </Card>

        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="green.8">
              BOLETAS (03)
            </Text>
            <FileCheck size={18} color="#059669" />
          </Group>
          <Text size="xl" fw={700}>
            {seriesList.find((s) => s.document_type === "03")?.series || "B001"}
          </Text>
          <Text size="xs" c="dimmed">
            Último N°:{" "}
            {seriesList.find((s) => s.document_type === "03")
              ?.correlative_current || 0}
          </Text>
        </Card>

        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="orange.8">
              NOTAS DE CRÉDITO (07)
            </Text>
            <Layers size={18} color="#D97706" />
          </Group>
          <Text size="xl" fw={700}>
            {seriesList
              .filter((s) => s.document_type === "07")
              .map((s) => s.series)
              .join(", ") || "FC01"}
          </Text>
          <Text size="xs" c="dimmed">
            Series para Facturas y Boletas
          </Text>
        </Card>

        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="teal.8">
              GUÍAS DE REMISIÓN (09 / 31)
            </Text>
            <Truck size={18} color="#0D9488" />
          </Group>
          <Text size="xl" fw={700}>
            {seriesList
              .filter(
                (s) => s.document_type === "09" || s.document_type === "31",
              )
              .map((s) => s.series)
              .join(", ") || "T001, V001"}
          </Text>
          <Text size="xs" c="dimmed">
            Remitente (09) y Transportista (31)
          </Text>
        </Card>
      </SimpleGrid>

      {/* Tabla de Series */}
      <Paper
        withBorder
        radius="md"
        p="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="md" wrap="wrap" gap="sm">
          <Group gap="sm" wrap="wrap" style={{ flex: "1 1 auto" }}>
            <Title order={4} style={{ color: "#1E293B" }}>
              Listado de Series
            </Title>
            <Select
              size="xs"
              placeholder="Filtrar por empresa"
              leftSection={<Building size={15} />}
              searchable
              allowDeselect={false}
              w={{ base: "100%", sm: 300 }}
              data={companies.map((c) => ({
                value: String(c.id),
                label: `${c.business_name} (${c.ruc})`,
              }))}
              value={selectedCompany ? String(selectedCompany.id) : null}
              onChange={(val) => val && setSelectedCompanyId(val)}
            />
          </Group>
          <Badge color="gray" variant="light">
            {seriesList.length} Series registradas
          </Badge>
        </Group>

        {loading ? (
          <Center p="xl">
            <Loader size="md" color="amber" />
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={680}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={225} style={{ textAlign: "left" }}>
                    Tipo de Comprobante
                  </Table.Th>
                  <Table.Th w={120} style={{ textAlign: "left" }}>
                    Código Serie
                  </Table.Th>
                  <Table.Th w={220} style={{ textAlign: "center" }}>
                    Último Correlativo Emitido
                  </Table.Th>
                  <Table.Th w={220} style={{ textAlign: "center" }}>
                    Próximo Correlativo
                  </Table.Th>
                  <Table.Th>Descripción / Uso</Table.Th>
                  <Table.Th w={80}>Estado</Table.Th>
                  <Table.Th w={200} style={{ textAlign: "center" }}>
                    Acciones
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {seriesList.map((ser) => {
                  const typeMeta = docTypeLabels[ser.document_type] || {
                    label: `Tipo ${ser.document_type}`,
                    color: "gray",
                  };
                  const nextCorr = (ser.correlative_current || 0) + 1;
                  return (
                    <Table.Tr key={ser.id}>
                      <Table.Td>
                        <Badge color={typeMeta.color} variant="light" size="sm">
                          {typeMeta.label} ({ser.document_type})
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Group gap="xs">
                          <Hash size={16} color="#475569" />
                          <Text
                            fw={700}
                            size="md"
                            style={{ fontFamily: "monospace" }}
                          >
                            {ser.series}
                          </Text>
                        </Group>
                      </Table.Td>
                      <Table.Td style={{ textAlign: "center" }}>
                        <Text
                          size="sm"
                          fw={600}
                          style={{ fontFamily: "monospace" }}
                        >
                          {ser.correlative_current}
                        </Text>
                      </Table.Td>
                      <Table.Td style={{ textAlign: "center" }}>
                        <Badge color="teal" variant="filled" size="sm">
                          {ser.series}-{String(nextCorr).padStart(8, "0")}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" c="dimmed">
                          {ser.description || "Serie estándar"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {ser.is_active ? (
                          <Badge color="green" size="xs">
                            Activa
                          </Badge>
                        ) : (
                          <Badge color="gray" size="xs">
                            Inactiva
                          </Badge>
                        )}
                      </Table.Td>
                      <Table.Td style={{ textAlign: "center" }}>
                        <Group gap="xs" justify="center">
                          <Tooltip label="Editar serie o correlativo">
                            <ActionIcon
                              color="blue"
                              variant="subtle"
                              onClick={() => handleOpenEdit(ser)}
                            >
                              <Edit size={16} />
                            </ActionIcon>
                          </Tooltip>
                          <Tooltip label="Desactivar serie">
                            <ActionIcon
                              color="red"
                              variant="subtle"
                              onClick={() => handleDeleteSeries(ser.id)}
                            >
                              <Trash2 size={16} />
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

      {/* Modal Registrar / Editar Serie */}
      <Modal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        title={
          <Group gap="xs">
            <Hash size={20} color="#D97706" />
            <Text fw={700}>
              {editingSeries
                ? "Editar Serie de Comprobante"
                : "Crear Nueva Serie de Comprobante"}
            </Text>
          </Group>
        }
        radius="md"
      >
        <form onSubmit={handleSaveSeries}>
          <Select
            size="xs"
            label="Tipo de Comprobante"
            data={[
              { value: "01", label: "Factura Electrónica (01)" },
              { value: "03", label: "Boleta de Venta (03)" },
              { value: "07", label: "Nota de Crédito (07)" },
              { value: "08", label: "Nota de Débito (08)" },
              { value: "09", label: "Guía de Remisión Remitente (09)" },
              { value: "31", label: "Guía de Remisión Transportista (31)" },
            ]}
            value={docType}
            onChange={(val) => setDocType(val || "01")}
            required
            mb="sm"
          />

          <TextInput
            size="xs"
            label="Código de Serie (4 caracteres)"
            placeholder="Ej. F002, B002, T002"
            description="Debe iniciar con F (Factura), B (Boleta), FC/BC (Notas), T (Guía)"
            value={seriesCode}
            onChange={(e) => setSeriesCode(e.currentTarget.value.toUpperCase())}
            maxLength={4}
            required
            mb="sm"
          />

          <NumberInput
            size="xs"
            label="Correlativo Inicial (Base)"
            description="Si ya tiene numeración previa, especifique el último número"
            value={correlativeStart}
            onChange={(val) => setCorrelativeStart(Number(val) || 0)}
            min={0}
            mb="sm"
          />

          <TextInput
            size="xs"
            label="Descripción / Sucursal"
            placeholder="Ej. Serie para Sucursal Callao o Punto de Venta 2"
            value={description}
            onChange={(e) =>
              setDescription(e.currentTarget.value.toUpperCase())
            }
            mb="lg"
          />

          <Divider mb="lg" />

          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpened(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              color="amber"
              style={{ backgroundColor: "#D97706" }}
              loading={isSubmitting}
            >
              Guardar Serie
            </Button>
          </Group>
        </form>
      </Modal>
    </Box>
  );
};
