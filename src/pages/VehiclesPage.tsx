import React, { useEffect, useState } from "react";
import {
  Paper,
  Title,
  Text,
  Group,
  Table,
  Button,
  TextInput,
  Modal,
  Badge,
  Loader,
  Center,
  Box,
  ActionIcon,
  Card,
  SimpleGrid,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Plus, Trash2, Truck, Search, ShieldCheck, Edit, RefreshCw } from "lucide-react";
import { apiRequest } from "../api/client";

export const VehiclesPage: React.FC = () => {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Modal
  const [opened, setOpened] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<any | null>(null);
  const [vehicleToDelete, setVehicleToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [plateNumber, setPlateNumber] = useState("");
  const [secondaryPlate, setSecondaryPlate] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [mtcAuthorization, setMtcAuthorization] = useState("");
  const [tuce, setTuce] = useState("");

  const loadVehicles = async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/vehicles");
      setVehicles(data || []);
    } catch (err: any) {
      console.error("Error loading vehicles:", err);
      notifications.show({
        title: "Error al cargar vehículos",
        message: err?.message || "No se pudo obtener la lista de vehículos",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, []);

  const handleOpenCreate = () => {
    resetForm();
    setEditingVehicle(null);
    setOpened(true);
  };

  const handleOpenEdit = (v: any) => {
    setEditingVehicle(v);
    setPlateNumber(v.plate_number);
    setSecondaryPlate(v.secondary_plate || "");
    setBrand(v.brand || "");
    setModel(v.model || "");
    setMtcAuthorization(v.mtc_authorization || "");
    setTuce(v.tuce || "");
    setOpened(true);
  };

  const handleSave = async () => {
    if (!plateNumber.trim()) {
      notifications.show({ title: "Atención", message: "La placa del vehículo es obligatoria", color: "orange" });
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        plate_number: plateNumber.trim().toUpperCase(),
        secondary_plate: secondaryPlate.trim().toUpperCase() || undefined,
        brand: brand.trim() || undefined,
        model: model.trim() || undefined,
        mtc_authorization: mtcAuthorization.trim() || undefined,
        tuce: tuce.trim().toUpperCase() || undefined,
      };

      let savedVehicle: any;
      if (editingVehicle) {
        savedVehicle = await apiRequest(`/vehicles/${editingVehicle.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Vehículo Actualizado",
          message: `Vehículo con placa ${plateNumber.toUpperCase()} modificado con éxito`,
          color: "teal",
        });
      } else {
        savedVehicle = await apiRequest("/vehicles", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Vehículo Registrado",
          message: `Vehículo con placa ${plateNumber.toUpperCase()} registrado con éxito`,
          color: "teal",
        });
      }

      setVehicles((prev) => {
        const exists = prev.some((v) => v.id === savedVehicle.id);
        const next = exists
          ? prev.map((v) => (v.id === savedVehicle.id ? savedVehicle : v))
          : [...prev, savedVehicle];
        return [...next].sort((a, b) =>
          String(a.plate_number || "").localeCompare(
            String(b.plate_number || ""),
          ),
        );
      });

      setOpened(false);
      setEditingVehicle(null);
      resetForm();
    } catch (err: any) {
      notifications.show({ title: "Error", message: err.message, color: "red" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!vehicleToDelete) return;
    setIsDeleting(true);
    try {
      const deletedId = vehicleToDelete.id;
      await apiRequest(`/vehicles/${deletedId}`, { method: "DELETE" });
      notifications.show({
        title: "Vehículo Desactivado",
        message: `Placa ${vehicleToDelete.plate_number} desactivada`,
        color: "teal",
      });
      setVehicles((prev) => prev.filter((v) => v.id !== deletedId));
      setVehicleToDelete(null);
    } catch (err: any) {
      notifications.show({ title: "Error", message: err.message, color: "red" });
    } finally {
      setIsDeleting(false);
    }
  };

  const resetForm = () => {
    setEditingVehicle(null);
    setPlateNumber("");
    setSecondaryPlate("");
    setBrand("");
    setModel("");
    setMtcAuthorization("");
    setTuce("");
  };

  const filteredVehicles = vehicles.filter((v) => {
    return (
      searchQuery === "" ||
      v.plate_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (v.brand && v.brand.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  });

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Flota Vehicular y Transporte
          </Title>
          <Text size="sm" c="dimmed">
            Flota vehicular corporativa compartida entre todas las empresas para
            Guías de Remisión Electrónica
          </Text>
        </div>
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={loading}
            onClick={loadVehicles}
          >
            Recargar
          </Button>
          <Button
            leftSection={<Plus size={16} />}
            color="indigo"
            style={{ backgroundColor: "#1E3A8A" }}
            onClick={handleOpenCreate}
          >
            Nuevo Vehículo
          </Button>
        </Group>
      </Group>

      {/* Resumen */}
      <SimpleGrid cols={{ base: 1, sm: 3 }} mb="xl">
        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dimmed">
              VEHÍCULOS ACTIVOS
            </Text>
            <Truck size={20} color="#2563EB" />
          </Group>
          <Text size="xl" fw={700} c="blue.9">
            {vehicles.length} Unidades
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Disponibles para emisión de GRE
          </Text>
        </Card>

        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dimmed">
              CON AUTORIZACIÓN MTC
            </Text>
            <ShieldCheck size={20} color="#059669" />
          </Group>
          <Text size="xl" fw={700} c="green.9">
            {vehicles.filter((v) => !!v.mtc_authorization).length} Unidades
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Habilitación vehicular vigente
          </Text>
        </Card>

        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dimmed">
              CON SEMIRREMOLQUE / CARRETA
            </Text>
            <Truck size={20} color="#D97706" />
          </Group>
          <Text size="xl" fw={700} c="orange.9">
            {vehicles.filter((v) => !!v.secondary_plate).length} Unidades
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Placa secundaria registrada
          </Text>
        </Card>
      </SimpleGrid>

      {/* Búsqueda */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="lg"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <TextInput
          size="xs"
          placeholder="Buscar vehículo por placa o marca..."
          leftSection={<Search size={16} />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.currentTarget.value.toUpperCase())}
        />
      </Paper>

      {/* Tabla */}
      <Paper
        withBorder
        radius="md"
        p="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        {loading ? (
          <Center p="xl">
            <Loader color="indigo" />
          </Center>
        ) : filteredVehicles.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">No se encontraron vehículos registrados</Text>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={680}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>PLACA PRINCIPAL</Table.Th>
                  <Table.Th>PLACA SECUNDARIA (CARRETA)</Table.Th>
                  <Table.Th>MARCA / MODELO</Table.Th>
                  <Table.Th>HABILITACIÓN MTC</Table.Th>
                  <Table.Th>TUCE</Table.Th>
                  <Table.Th w={200} style={{ textAlign: "center" }}>
                    ACCIONES
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filteredVehicles.map((veh) => (
                  <Table.Tr key={veh.id}>
                    <Table.Td>
                      <Badge
                        color="blue"
                        size="md"
                        variant="filled"
                        style={{ fontFamily: "monospace" }}
                      >
                        {veh.plate_number}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {veh.secondary_plate ? (
                        <Badge
                          color="cyan"
                          size="sm"
                          variant="outline"
                          style={{ fontFamily: "monospace" }}
                        >
                          {veh.secondary_plate}
                        </Badge>
                      ) : (
                        <Text size="xs" c="dimmed">
                          Sin carreta
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={600}>
                        {veh.brand || "Genérico"} {veh.model || ""}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      {veh.mtc_authorization ? (
                        <Badge color="teal" variant="light" size="sm">
                          {veh.mtc_authorization}
                        </Badge>
                      ) : (
                        <Text size="xs" c="dimmed">
                          Opcional
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {veh.tuce ? (
                        <Badge
                          color="indigo"
                          variant="light"
                          size="sm"
                          style={{ fontFamily: "monospace" }}
                        >
                          {veh.tuce}
                        </Badge>
                      ) : (
                        <Text size="xs" c="dimmed">
                          -
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td style={{ textAlign: "center" }}>
                      <Group gap="xs" justify="center">
                        <Tooltip label="Editar vehículo">
                          <ActionIcon
                            color="blue"
                            variant="subtle"
                            onClick={() => handleOpenEdit(veh)}
                          >
                            <Edit size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Desactivar vehículo">
                          <ActionIcon
                            color="red"
                            variant="subtle"
                            onClick={() => setVehicleToDelete(veh)}
                          >
                            <Trash2 size={16} />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>

      {/* Modal Crear/Editar Vehículo */}
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={
          <Group>
            <Truck size={20} color="#1E3A8A" />
            <Text fw={700} size="md">
              {editingVehicle
                ? "Editar Vehículo de Carga"
                : "Registrar Vehículo de Carga"}
            </Text>
          </Group>
        }
        centered
      >
        <Box>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="sm">
            <TextInput
              size="xs"
              label="Placa Principal"
              placeholder="Ej. T3B-892"
              value={plateNumber}
              onChange={(e) =>
                setPlateNumber(e.currentTarget.value.toUpperCase())
              }
              required
            />
            <TextInput
              size="xs"
              label="Segunda Placa"
              placeholder="Ej. BC4-110 (Opcional)"
              value={secondaryPlate}
              onChange={(e) =>
                setSecondaryPlate(e.currentTarget.value.toUpperCase())
              }
            />
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="sm">
            <TextInput
              size="xs"
              label="Marca"
              placeholder="Ej. Volvo, Scania, Mercedes-Benz"
              value={brand}
              onChange={(e) => setBrand(e.currentTarget.value.toUpperCase())}
            />
            <TextInput
              size="xs"
              label="Modelo"
              placeholder="Ej. FH540 Tolva"
              value={model}
              onChange={(e) => setModel(e.currentTarget.value.toUpperCase())}
            />
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="lg">
            <TextInput
              size="xs"
              label="Habilitación Vehicular MTC"
              placeholder="Ej. MTC-154879-PE"
              value={mtcAuthorization}
              onChange={(e) =>
                setMtcAuthorization(e.currentTarget.value.toUpperCase())
              }
            />
            <TextInput
              size="xs"
              label="TUCE"
              placeholder="Ej. 15M24001234E"
              value={tuce}
              onChange={(e) => setTuce(e.currentTarget.value.toUpperCase())}
            />
          </SimpleGrid>

          <Group justify="flex-end">
            <Button variant="default" onClick={() => setOpened(false)}>
              Cancelar
            </Button>
            <Button
              color="indigo"
              style={{ backgroundColor: "#1E3A8A" }}
              loading={isSaving}
              onClick={handleSave}
            >
              Guardar Vehículo
            </Button>
          </Group>
        </Box>
      </Modal>

      {/* Modal Confirmar Eliminación */}
      <Modal
        opened={!!vehicleToDelete}
        onClose={() => setVehicleToDelete(null)}
        title="Confirmar Desactivación"
        centered
      >
        <Text size="sm" mb="lg">
          ¿Está seguro de que desea desactivar el vehículo con placa{" "}
          <strong>{vehicleToDelete?.plate_number}</strong>?
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setVehicleToDelete(null)}>
            Cancelar
          </Button>
          <Button
            color="red"
            loading={isDeleting}
            onClick={handleConfirmDelete}
          >
            Desactivar
          </Button>
        </Group>
      </Modal>
    </Box>
  );
};
