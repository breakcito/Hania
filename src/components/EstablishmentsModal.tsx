import React, { useEffect, useState } from "react";
import {
  Modal,
  Box,
  Group,
  Text,
  TextInput,
  Switch,
  Button,
  Table,
  Badge,
  ActionIcon,
  Paper,
  Loader,
  Center,
  Grid,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Edit, MapPin, Plus, Save, Trash2, X } from "lucide-react";
import { apiRequest } from "../api/client";
import {
  UbigeoSelector,
  type UbigeoDetails,
  resolveUbigeoCode,
} from "./UbigeoSelector";

interface EstablishmentsModalProps {
  opened: boolean;
  onClose: () => void;
  entityType: "company" | "client" | "supplier";
  entityId: number;
  entityName: string;
}

export const EstablishmentsModal: React.FC<EstablishmentsModalProps> = ({
  opened,
  onClose,
  entityType,
  entityId,
  entityName,
}) => {
  const [establishments, setEstablishments] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [code, setCode] = useState<string>("0000");
  const [description, setDescription] = useState<string>("Sede Principal");
  const [address, setAddress] = useState<string>("");
  const [ubigeo, setUbigeo] = useState<string>("150101");
  const [department, setDepartment] = useState<string>("LIMA");
  const [province, setProvince] = useState<string>("LIMA");
  const [district, setDistrict] = useState<string>("LIMA");
  const [isPrimary, setIsPrimary] = useState<boolean>(true);

  const resetForm = (listLength = establishments.length) => {
    setEditingId(null);
    setCode(listLength === 0 ? "0000" : String(listLength).padStart(4, "0"));
    setDescription(
      listLength === 0 ? "Sede Principal" : "Planta / Local Anexo",
    );
    setAddress("");
    setUbigeo("150101");
    setDepartment("LIMA");
    setProvince("LIMA");
    setDistrict("LIMA");
    setIsPrimary(listLength === 0);
  };

  const loadEstablishments = async () => {
    if (!entityId) return;
    setLoading(true);
    try {
      const data = await apiRequest(
        `/establishments?entity_type=${entityType}&entity_id=${entityId}`,
      );
      const list = Array.isArray(data) ? data : [];
      setEstablishments(list);
      if (editingId === null) {
        setIsPrimary(list.length === 0);
        setCode(
          list.length === 0 ? "0000" : String(list.length).padStart(4, "0"),
        );
      }
    } catch (err) {
      console.error("Error loading establishments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (opened && entityId) {
      setEditingId(null);
      loadEstablishments();
    }
  }, [opened, entityId, entityType]);

  const handleStartEdit = (est: any) => {
    setEditingId(est.id);
    setCode(est.code || "0000");
    setDescription(est.description || "");
    setAddress(est.address || "");
    setUbigeo(est.ubigeo || "150101");
    setDepartment(est.department || "");
    setProvince(est.province || "");
    setDistrict(est.district || "");
    setIsPrimary(Boolean(est.is_primary));
  };

  const handleUbigeoChange = (newCode: string, details?: UbigeoDetails) => {
    setUbigeo(newCode);
    if (details) {
      setDepartment(details.department);
      setProvince(details.province);
      setDistrict(details.district);
    } else if (newCode.length === 6) {
      const resolved = resolveUbigeoCode(newCode);
      if (resolved) {
        setDepartment(resolved.department);
        setProvince(resolved.province);
        setDistrict(resolved.district);
      }
    }
  };

  const handleSave = async () => {
    if (!address.trim() || ubigeo.trim().length !== 6) {
      notifications.show({
        title: "Datos incompletos",
        message:
          "Ingrese la dirección y seleccione un Ubigeo válido de 6 dígitos",
        color: "orange",
      });
      return;
    }

    setSaving(true);
    try {
      const body = {
        entity_type: entityType,
        entity_id: entityId,
        code: code.trim() || "0000",
        description: description.trim() || "Establecimiento",
        address: address.trim(),
        ubigeo: ubigeo.trim(),
        department,
        province,
        district,
        is_primary: isPrimary,
      };

      let saved: any;
      if (editingId !== null) {
        saved = await apiRequest(`/establishments/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        notifications.show({
          title: "Establecimiento actualizado",
          message: "Los cambios del establecimiento se guardaron correctamente",
          color: "teal",
        });
      } else {
        saved = await apiRequest("/establishments", {
          method: "POST",
          body: JSON.stringify(body),
        });
        notifications.show({
          title: "Establecimiento registrado",
          message:
            "Se guardó correctamente para reutilizarlo en comprobantes y guías",
          color: "teal",
        });
      }

      let nextCount = establishments.length;
      setEstablishments((prev) => {
        const normalized = saved.is_primary
          ? prev.map((item) =>
              item.id === saved.id ? item : { ...item, is_primary: false },
            )
          : prev;
        const exists = normalized.some((item) => item.id === saved.id);
        const updated = exists
          ? normalized.map((item) => (item.id === saved.id ? saved : item))
          : [...normalized, saved];
        nextCount = updated.length;
        return [...updated].sort((a, b) => {
          if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
            return a.is_primary ? -1 : 1;
          }
          return String(a.code || "").localeCompare(String(b.code || ""));
        });
      });

      resetForm(nextCount);
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message || "No se pudo guardar el establecimiento",
        color: "red",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/establishments/${id}`, { method: "DELETE" });
      const remainingCount = Math.max(0, establishments.length - 1);
      setEstablishments((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) {
        resetForm(remainingCount);
      }
      notifications.show({
        title: "Establecimiento eliminado",
        message: "Se desactivó el establecimiento",
        color: "teal",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <MapPin size={18} color="#D97706" />
          <Text fw={700} size="sm">
            Establecimientos y Locales Anexos — {entityName}
          </Text>
        </Group>
      }
      size="xl"
      centered
    >
      <Box>
        <Paper
          withBorder
          p="sm"
          radius="md"
          mb="md"
          style={{
            backgroundColor: editingId !== null ? "#EFF6FF" : "#F8FAFC",
            borderColor: editingId !== null ? "#93C5FD" : undefined,
          }}
        >
          <Group justify="space-between" mb="xs">
            <Text
              size="xs"
              fw={700}
              c={editingId !== null ? "blue.9" : "dark.8"}
            >
              {editingId !== null
                ? "Editando Establecimiento Seleccionado"
                : "Nuevo Establecimiento (Domicilio Fiscal, Planta, Almacén, Mina, etc.)"}
            </Text>
            {editingId !== null && (
              <Button
                size="compact-xs"
                variant="subtle"
                color="gray"
                leftSection={<X size={12} />}
                onClick={() => resetForm()}
              >
                Cancelar edición
              </Button>
            )}
          </Group>
          <Grid mb="xs">
            <Grid.Col span={{ base: 4, sm: 3, md: 2 }}>
              <TextInput
                label="Cód. SUNAT"
                size="xs"
                value={code}
                onChange={(e) => setCode(e.currentTarget.value.toUpperCase())}
                placeholder="0000"
              />
            </Grid.Col>
            <Grid.Col span={{ base: 8, sm: 9, md: 4 }}>
              <TextInput
                label="Nombre / Referencia"
                size="xs"
                value={description}
                onChange={(e) =>
                  setDescription(e.currentTarget.value.toUpperCase())
                }
                placeholder="Ej. Planta Chimbote / Almacén 1"
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 6 }}>
              <TextInput
                label="Dirección Completa"
                size="xs"
                value={address}
                onChange={(e) =>
                  setAddress(e.currentTarget.value.toUpperCase())
                }
                placeholder="Av. / Carretera / Km / Sector"
                required
              />
            </Grid.Col>
          </Grid>

          <UbigeoSelector
            value={ubigeo}
            onChange={handleUbigeoChange}
            size="xs"
          />

          <Group justify="space-between" mt="sm" wrap="wrap" gap="xs">
            <Switch
              size="xs"
              label="Establecer como Sede Principal por defecto"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.currentTarget.checked)}
              color="teal"
            />
            <Button
              size="xs"
              color={editingId !== null ? "blue" : "amber"}
              leftSection={
                editingId !== null ? <Save size={14} /> : <Plus size={14} />
              }
              loading={saving}
              onClick={handleSave}
              style={{
                backgroundColor: editingId !== null ? "#2563EB" : "#D97706",
              }}
            >
              {editingId !== null
                ? "Actualizar Establecimiento"
                : "Guardar Establecimiento"}
            </Button>
          </Group>
        </Paper>

        {loading ? (
          <Center p="md">
            <Loader size="sm" color="amber" />
          </Center>
        ) : establishments.length === 0 ? (
          <Text size="xs" c="dimmed" ta="center" py="md">
            Aún no hay establecimientos registrados para {entityName}.
          </Text>
        ) : (
          <Table.ScrollContainer minWidth={560}>
            <Table verticalSpacing="xs" striped withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Código</Table.Th>
                  <Table.Th>Referencia</Table.Th>
                  <Table.Th w={200}>Dirección</Table.Th>
                  <Table.Th w={120}>Ubigeo</Table.Th>
                  <Table.Th style={{ textAlign: "center" }}>Tipo</Table.Th>
                  <Table.Th style={{ textAlign: "center" }}>Acciones</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {establishments.map((est) => (
                  <Table.Tr
                    key={est.id}
                    style={{
                      backgroundColor:
                        editingId === est.id ? "#EFF6FF" : undefined,
                    }}
                  >
                    <Table.Td>
                      <Badge size="sm" variant="outline" color="dark">
                        {est.code || "0000"}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" fw={600}>
                        {est.description}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">{est.address}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" fw={600}>
                        {est.ubigeo}
                      </Text>
                      <Text size="11px" c="dimmed">
                        {[est.department, est.province, est.district]
                          .filter(Boolean)
                          .join(" - ")}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "center" }}>
                      {est.is_primary ? (
                        <Badge size="sm" color="teal">
                          Principal
                        </Badge>
                      ) : (
                        <Badge size="sm" color="gray" variant="light">
                          Anexo
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="center" wrap="nowrap">
                        <ActionIcon
                          color="blue"
                          variant="subtle"
                          size="sm"
                          title="Editar establecimiento"
                          onClick={() => handleStartEdit(est)}
                        >
                          <Edit size={14} />
                        </ActionIcon>
                        <ActionIcon
                          color="red"
                          variant="subtle"
                          size="sm"
                          title="Eliminar establecimiento"
                          onClick={() => handleDelete(est.id)}
                        >
                          <Trash2 size={14} />
                        </ActionIcon>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Box>
    </Modal>
  );
};
