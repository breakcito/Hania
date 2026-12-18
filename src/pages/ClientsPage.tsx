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
  Select,
  NumberInput,
  Loader,
  Center,
  Box,
  ActionIcon,
  Badge,
  SimpleGrid,
  Card,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Plus,
  Search,
  Trash2,
  Users,
  Building,
  ShieldCheck,
  Phone,
  Mail,
  Edit,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { warnIfRucNotActiveOrHabido } from "../utils/rucValidation";
import { EstablishmentsModal } from "../components/EstablishmentsModal";
import { UbigeoSelector } from "../components/UbigeoSelector";

export const ClientsPage: React.FC = () => {
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingClient, setEditingClient] = useState<any | null>(null);
  const [clientToDelete, setClientToDelete] = useState<any | null>(null);
  const [clientForEst, setClientForEst] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Form State
  const [opened, setOpened] = useState(false);
  const [docType, setDocType] = useState("6");
  const [docNumber, setDocNumber] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [ubigeo, setUbigeo] = useState("");
  const [department, setDepartment] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [contactName, setContactName] = useState("");
  const [creditDaysDefault, setCreditDaysDefault] = useState<number>(0);
  const [conditionSunat, setConditionSunat] = useState("HABIDO");
  const [stateSunat, setStateSunat] = useState("ACTIVO");

  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/clients");
      setClients(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const handleOpenCreate = () => {
    resetForm();
    setEditingClient(null);
    setOpened(true);
  };

  const handleOpenEdit = (c: any) => {
    setEditingClient(c);
    setDocType(c.doc_type || "6");
    setDocNumber(c.doc_number);
    setName(c.name);
    setAddress(c.address || "");
    setUbigeo(c.ubigeo || "");
    setDepartment(c.department || "");
    setProvince(c.province || "");
    setDistrict(c.district || "");
    setEmail(c.email || "");
    setPhone(c.phone || "");
    setContactName(c.contact_name || "");
    setCreditDaysDefault(c.credit_days_default || 0);
    setConditionSunat(c.condition_sunat || "HABIDO");
    setStateSunat(c.state_sunat || "ACTIVO");
    setOpened(true);
  };

  // Consulta en tiempo real de RUC o DNI
  const lastLookedUpRef = React.useRef<string>("");
  const handleLookup = async (overrideDoc?: unknown, overrideType?: string) => {
    const cleanDoc = (typeof overrideDoc === "string" ? overrideDoc : docNumber).trim();
    const activeType = overrideType ?? docType;
    if (!cleanDoc) return;
    setIsSearching(true);
    try {
      if (activeType === "6") {
        const res = await apiRequest(`/services/ruc/${cleanDoc}`);
        if (res.data) {
          setName(res.data.razon_social || "");
          setAddress(res.data.direccion || "");
          setUbigeo(res.data.ubigeo || "");
          setDepartment(res.data.departamento || "");
          setProvince(res.data.provincia || "");
          setDistrict(res.data.distrito || "");
          setConditionSunat(res.data.condicion || "HABIDO");
          setStateSunat(res.data.estado || "ACTIVO");
          const statusCheck = warnIfRucNotActiveOrHabido(res.data, cleanDoc);
          if (!statusCheck.hasWarning) {
            notifications.show({
              title: "RUC Encontrado en SUNAT",
              message: `${res.data.razon_social} (${res.data.estado})`,
              color: "teal",
            });
          }
        }
      } else {
        const res = await apiRequest(`/services/dni/${cleanDoc}`);
        if (res.data) {
          const fullName =
            `${res.data.nombres || ""} ${res.data.apellido_paterno || ""} ${res.data.apellido_materno || ""}`.trim();
          setName(fullName);
          notifications.show({
            title: "DNI Encontrado en RENIEC",
            message: fullName,
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      notifications.show({
        title: "No encontrado",
        message: err.message,
        color: "orange",
      });
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!opened || editingClient) return;
    const clean = docNumber.trim();
    const expectedLen = docType === "6" ? 11 : docType === "1" ? 8 : 0;
    if (expectedLen > 0 && clean.length === expectedLen && /^\d+$/.test(clean)) {
      const key = `${docType}:${clean}`;
      if (lastLookedUpRef.current !== key) {
        lastLookedUpRef.current = key;
        handleLookup(clean, docType);
      }
    }
  }, [opened, editingClient, docNumber, docType]);

  const handleSave = async () => {
    if (!docNumber.trim() || !name.trim()) {
      notifications.show({
        title: "Atención",
        message: "Documento y razón social/nombre son requeridos",
        color: "orange",
      });
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        doc_type: docType,
        doc_number: docNumber.trim(),
        name: name.trim(),
        address: address.trim() || undefined,
        ubigeo: ubigeo.trim() || undefined,
        department: department.trim() || undefined,
        province: province.trim() || undefined,
        district: district.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        contact_name: contactName.trim() || undefined,
        credit_days_default: creditDaysDefault,
        condition_sunat: conditionSunat,
        state_sunat: stateSunat,
      };

      let savedClient: any;
      if (editingClient) {
        savedClient = await apiRequest(`/clients/${editingClient.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Cliente Actualizado",
          message: "Datos del cliente actualizados con éxito",
          color: "teal",
        });
      } else {
        savedClient = await apiRequest("/clients", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Cliente Guardado",
          message: "Registrado con éxito para facturación rápida",
          color: "teal",
        });
      }

      setClients((prev) => {
        const exists = prev.some((c) => c.id === savedClient.id);
        const next = exists
          ? prev.map((c) => (c.id === savedClient.id ? savedClient : c))
          : [...prev, savedClient];
        return [...next].sort((a, b) =>
          String(a.name || "").localeCompare(String(b.name || "")),
        );
      });

      setOpened(false);
      setEditingClient(null);
      resetForm();
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!clientToDelete) return;
    setIsDeleting(true);
    try {
      const deletedId = clientToDelete.id;
      await apiRequest(`/clients/${deletedId}`, { method: "DELETE" });
      notifications.show({
        title: "Cliente Desactivado",
        message: `${clientToDelete.name} fue desactivado lógicamente`,
        color: "teal",
      });
      setClients((prev) => prev.filter((c) => c.id !== deletedId));
      setClientToDelete(null);
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const resetForm = () => {
    setEditingClient(null);
    setDocType("6");
    setDocNumber("");
    setName("");
    setAddress("");
    setUbigeo("");
    setDepartment("");
    setProvince("");
    setDistrict("");
    setEmail("");
    setPhone("");
    setContactName("");
    setCreditDaysDefault(0);
    setConditionSunat("HABIDO");
    setStateSunat("ACTIVO");
  };

  const filteredClients = clients.filter((c) => {
    return (
      searchQuery === "" ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.doc_number.includes(searchQuery)
    );
  });

  const companiesCount = clients.filter((c) => c.doc_type === "6").length;
  const personsCount = clients.filter((c) => c.doc_type === "1").length;

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Directorio de Clientes
          </Title>
          <Text size="sm" c="dimmed">
            Maestro corporativo de clientes compartido entre todas las empresas
            • Datos tributarios SUNAT
          </Text>
        </div>
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={loading}
            onClick={loadClients}
          >
            Recargar
          </Button>
          <Button
            leftSection={<Plus size={16} />}
            color="indigo"
            style={{ backgroundColor: "#1E3A8A" }}
            onClick={handleOpenCreate}
          >
            Nuevo Cliente
          </Button>
        </Group>
      </Group>

      {/* Tarjetas de Resumen */}
      <SimpleGrid cols={{ base: 1, sm: 3 }} mb="xl">
        <Card
          withBorder
          padding="md"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dimmed">
              TOTAL DE CLIENTES REGISTRADOS
            </Text>
            <Users size={20} color="#2563EB" />
          </Group>
          <Text size="xl" fw={700} c="blue.9">
            {clients.length} Clientes
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Disponibles para facturación instantánea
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
              EMPRESAS Y ENTIDADES (RUC)
            </Text>
            <Building size={20} color="#059669" />
          </Group>
          <Text size="xl" fw={700} c="green.9">
            {companiesCount} Empresas
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Receptores de Facturas Electrónicas (01)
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
              PERSONAS NATURALES (DNI)
            </Text>
            <ShieldCheck size={20} color="#D97706" />
          </Group>
          <Text size="xl" fw={700} c="orange.9">
            {personsCount} Personas
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Receptores de Boletas de Venta (03)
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
          placeholder="Buscar cliente por RUC, DNI o razón social / nombre..."
          leftSection={<Search size={16} />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.currentTarget.value.toUpperCase())}
        />
      </Paper>

      {/* Tabla de Clientes */}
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
        ) : filteredClients.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">No se encontraron clientes registrados</Text>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={720}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>DOCUMENTO</Table.Th>
                  <Table.Th>RAZÓN SOCIAL / NOMBRE</Table.Th>
                  <Table.Th>DIRECCIÓN FISCAL</Table.Th>
                  <Table.Th>CONTACTO</Table.Th>
                  <Table.Th style={{ textAlign: "center" }}>CRÉDITO</Table.Th>
                  <Table.Th style={{ textAlign: "center" }}>
                    ESTADO SUNAT
                  </Table.Th>
                  <Table.Th style={{ textAlign: "center" }}>ACCIONES</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filteredClients.map((c) => (
                  <Table.Tr key={c.id}>
                    <Table.Td>
                      <Badge
                        variant="outline"
                        color={c.doc_type === "6" ? "blue" : "teal"}
                        size="sm"
                      >
                        {c.doc_type === "6" ? "RUC" : "DNI"}: {c.doc_number}
                      </Badge>
                    </Table.Td>
                    <Table.Td maw={325}>
                      <Text fw={600} size="sm" c="blue.9">
                        {c.name}
                      </Text>
                      {c.contact_name && (
                        <Text size="xs" c="dimmed">
                          Contacto: {c.contact_name}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td maw={250}>
                      <Text size="xs" lineClamp={2}>
                        {c.address || "Sin dirección registrada"}
                      </Text>
                      {c.department && (
                        <Text size="xs" c="dimmed">
                          {c.department} - {c.province}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4}>
                        <Phone size={12} color="#6B7280" />
                        <Text size="sm">{c.phone || "-"}</Text>
                      </Group>
                      <Group gap={4}>
                        <Mail size={12} color="#6B7280" />
                        <Text size="sm" c="dimmed">
                          {c.email || "-"}
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "center" }}>
                      {c.credit_days_default && c.credit_days_default > 0 ? (
                        <Badge color="cyan" size="sm" variant="light">
                          {c.credit_days_default} días
                        </Badge>
                      ) : (
                        <Badge color="gray" size="sm" variant="outline">
                          Contado
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td style={{ textAlign: "center" }}>
                      <Badge
                        color={c.state_sunat === "ACTIVO" ? "green" : "red"}
                        size="sm"
                        variant="light"
                      >
                        {c.condition_sunat === "HABIDO"
                          ? "HABIDO"
                          : c.condition_sunat || "ACTIVO"}
                      </Badge>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "center" }}>
                      <Group gap="xs" justify="center">
                        <Tooltip label="Gestionar Establecimientos / Locales Anexos">
                          <ActionIcon
                            color="amber"
                            variant="light"
                            onClick={() => setClientForEst(c)}
                          >
                            <MapPin size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Editar datos del cliente">
                          <ActionIcon
                            color="blue"
                            variant="subtle"
                            onClick={() => handleOpenEdit(c)}
                          >
                            <Edit size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Desactivar cliente">
                          <ActionIcon
                            color="red"
                            variant="subtle"
                            onClick={() => setClientToDelete(c)}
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

      {/* Modal Crear / Editar Cliente */}
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={
          <Group>
            <Building size={20} color="#1E3A8A" />
            <Text fw={700} size="md">
              {editingClient ? "Editar Cliente" : "Registrar Cliente"}
            </Text>
          </Group>
        }
        size="md"
        centered
      >
        <Box>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="sm">
            <Select
              size="xs"
              label="Tipo Documento"
              data={[
                { value: "6", label: "RUC (Registro Único de Contribuyentes)" },
                { value: "1", label: "DNI (Doc. Nacional de Identidad)" },
                { value: "4", label: "Carnet de Extranjería" },
                { value: "7", label: "Pasaporte" },
              ]}
              value={docType}
              onChange={(val) => setDocType(val || "6")}
              required
            />
            <TextInput
              size="xs"
              label="Número de Documento"
              placeholder={docType === "6" ? "Ej. 20612955990" : "Ej. 45892144"}
              value={docNumber}
              onChange={(e) =>
                setDocNumber(e.currentTarget.value.toUpperCase())
              }
              rightSection={
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  color="blue"
                  loading={isSearching}
                  onClick={handleLookup}
                  title="Consultar SUNAT / RENIEC"
                >
                  <Search size={14} />
                </ActionIcon>
              }
              required
            />
          </SimpleGrid>

          <TextInput
            size="xs"
            label="Razón Social o Nombre Completo"
            placeholder="Ej. CORPORACION ACEROS AREQUIPA S.A."
            value={name}
            onChange={(e) => setName(e.currentTarget.value.toUpperCase())}
            mb="sm"
            required
          />

          <TextInput
            size="xs"
            label="Dirección Fiscal"
            placeholder="Ej. AV. SANTIAGO ANTUNEZ DE MAYOLO S/N"
            value={address}
            onChange={(e) => setAddress(e.currentTarget.value.toUpperCase())}
            mb="sm"
          />

          <Box mb="sm">
            <UbigeoSelector
              value={ubigeo}
              onChange={(code, details) => {
                setUbigeo(code);
                if (details) {
                  setDepartment(details.department);
                  setProvince(details.province);
                  setDistrict(details.district);
                }
              }}
              size="xs"
            />
          </Box>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="sm">
            <TextInput
              size="xs"
              label="Correo Electrónico"
              placeholder="facturacion@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
            <TextInput
              size="xs"
              label="Teléfono / Celular"
              placeholder="Ej. 01-3176000 / 987654321"
              value={phone}
              onChange={(e) => setPhone(e.currentTarget.value.toUpperCase())}
            />
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="lg">
            <TextInput
              size="xs"
              label="Persona de Contacto"
              placeholder="Ej. Lic. Claudia Valdivia"
              value={contactName}
              onChange={(e) =>
                setContactName(e.currentTarget.value.toUpperCase())
              }
            />
            <NumberInput
              size="xs"
              label="Días de Crédito Habituales"
              placeholder="0 = Contado, 15, 30 días"
              min={0}
              max={180}
              value={creditDaysDefault}
              onChange={(val) => setCreditDaysDefault(Number(val) || 0)}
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
              Guardar Cliente
            </Button>
          </Group>
        </Box>
      </Modal>

      {clientForEst && (
        <EstablishmentsModal
          opened={!!clientForEst}
          onClose={() => setClientForEst(null)}
          entityType="client"
          entityId={clientForEst.id}
          entityName={clientForEst.name}
        />
      )}

      {/* Modal Confirmar Eliminación */}
      <Modal
        opened={!!clientToDelete}
        onClose={() => setClientToDelete(null)}
        title="Confirmar Desactivación"
        centered
      >
        <Text size="sm" mb="lg">
          ¿Está seguro de que desea desactivar al cliente{" "}
          <strong>{clientToDelete?.name}</strong>? Los comprobantes emitidos
          anteriormente conservarán su información intacta.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setClientToDelete(null)}>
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
