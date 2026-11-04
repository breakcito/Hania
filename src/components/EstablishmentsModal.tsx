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
import { MapPin, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import { UbigeoSelector, type UbigeoDetails, resolveUbigeoCode } from "./UbigeoSelector";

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

  const [code, setCode] = useState<string>("0000");
  const [description, setDescription] = useState<string>("Sede Principal");
  const [address, setAddress] = useState<string>("");
  const [ubigeo, setUbigeo] = useState<string>("150101");
  const [department, setDepartment] = useState<string>("LIMA");
  const [province, setProvince] = useState<string>("LIMA");
  const [district, setDistrict] = useState<string>("LIMA");
  const [isPrimary, setIsPrimary] = useState<boolean>(true);

  const loadEstablishments = async () => {
    if (!entityId) return;
    setLoading(true);
    try {
      const data = await apiRequest(
        `/establishments?entity_type=${entityType}&entity_id=${entityId}`,
      );
      const list = Array.isArray(data) ? data : [];
      setEstablishments(list);
      setIsPrimary(list.length === 0);
      setCode(list.length === 0 ? "0000" : String(list.length).padStart(4, "0"));
    } catch (err) {
      console.error("Error loading establishments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (opened && entityId) {
      loadEstablishments();
    }
  }, [opened, entityId, entityType]);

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

  const handleCreate = async () => {
    if (!address.trim() || !ubigeo.trim()) {
      notifications.show({
        title: "Datos incompletos",
        message: "Ingrese la dirección y seleccione el Ubigeo del establecimiento",
        color: "orange",
      });
      return;
    }

    setSaving(true);
    try {
      await apiRequest("/establishments", {
        method: "POST",
        body: JSON.stringify({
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
        }),
      });
      notifications.show({
        title: "Establecimiento registrado",
        message: "Se guardó correctamente para reutilizarlo en comprobantes y guías",
        color: "teal",
      });
      setAddress("");
      setDescription("Planta / Local Anexo");
      loadEstablishments();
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
      notifications.show({
        title: "Establecimiento eliminado",
        message: "Se desactivó el establecimiento",
        color: "teal",
      });
      loadEstablishments();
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
          style={{ backgroundColor: "#F8FAFC" }}
        >
          <Text size="xs" fw={700} mb="xs" c="dark.8">
            Registrar Nuevo Establecimiento (Domicilio Fiscal, Planta, Almacén, Mina, etc.)
          </Text>
          <Grid mb="xs">
            <Grid.Col span={{ base: 6, sm: 2.5 }}>
              <TextInput
                label="Cód. SUNAT"
                size="xs"
                value={code}
                onChange={(e) => setCode(e.currentTarget.value)}
                placeholder="0000"
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 4.5 }}>
              <TextInput
                label="Nombre / Referencia"
                size="xs"
                value={description}
                onChange={(e) => setDescription(e.currentTarget.value)}
                placeholder="Ej. Planta Chimbote / Almacén 1"
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 5 }}>
              <TextInput
                label="Dirección Completa"
                size="xs"
                value={address}
                onChange={(e) => setAddress(e.currentTarget.value)}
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

          <Group justify="space-between" mt="sm">
            <Switch
              size="xs"
              label="Establecer como Sede Principal por defecto"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.currentTarget.checked)}
              color="teal"
            />
            <Button
              size="xs"
              color="amber"
              leftSection={<Plus size={14} />}
              loading={saving}
              onClick={handleCreate}
              style={{ backgroundColor: "#D97706" }}
            >
              Guardar Establecimiento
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
          <Table verticalSpacing="xs" striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Código</Table.Th>
                <Table.Th>Referencia</Table.Th>
                <Table.Th>Dirección</Table.Th>
                <Table.Th>Ubigeo</Table.Th>
                <Table.Th>Tipo</Table.Th>
                <Table.Th></Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {establishments.map((est) => (
                <Table.Tr key={est.id}>
                  <Table.Td>
                    <Badge size="xs" variant="outline" color="dark">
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
                    <Text size="10px" c="dimmed">
                      {[est.department, est.province, est.district]
                        .filter(Boolean)
                        .join(" - ")}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    {est.is_primary ? (
                      <Badge size="xs" color="teal">
                        Principal
                      </Badge>
                    ) : (
                      <Badge size="xs" color="gray" variant="light">
                        Anexo
                      </Badge>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <ActionIcon
                      color="red"
                      variant="subtle"
                      size="sm"
                      onClick={() => handleDelete(est.id)}
                    >
                      <Trash2 size={14} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Box>
    </Modal>
  );
};
