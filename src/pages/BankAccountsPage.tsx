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
  Switch,
  ActionIcon,
  Tooltip,
  Card,
  SimpleGrid,
  Loader,
  Center,
  Box,
  Divider,
  FileInput,
  Stack,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { modals } from "@mantine/modals";
import {
  Landmark,
  Plus,
  Trash2,
  ShieldCheck,
  Building,
  Edit,
  LandmarkIcon,
  RefreshCw,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

const getBankLogoSrc = (logo?: string | null): string | null => {
  if (!logo) return null;
  const trimmed = logo.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("<svg")) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(trimmed)}`;
  }
  if (
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  ) {
    return trimmed;
  }
  return null;
};

const sortBanksPriority = (list: any[]) => {
  const rank = (b: any) => {
    const code = String(b.code || "").toUpperCase();
    const name = String(b.name || "").toUpperCase();
    if (code === "BBVA" || name.includes("BBVA")) return 0;
    if (
      code === "BN" ||
      b.is_national ||
      name.includes("NACION") ||
      name.includes("NACIÓN")
    )
      return 1;
    return 2;
  };
  return [...list].sort((a, b) => {
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
};

export const BankAccountsPage: React.FC = () => {
  const { activeCompany, companies } = useApp();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    activeCompany ? String(activeCompany.id) : null,
  );
  const [accounts, setAccounts] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activeCompany?.id) {
      setSelectedCompanyId(String(activeCompany.id));
    }
  }, [activeCompany?.id]);

  const selectedCompany =
    companies.find((c) => String(c.id) === selectedCompanyId) || activeCompany;

  // Modal Crear / Editar Cuenta
  const [modalOpened, setModalOpened] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any | null>(null);
  const [bankId, setBankId] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<string>("corriente");
  const [currency, setCurrency] = useState<string>("PEN");
  const [accountNumber, setAccountNumber] = useState("");
  const [cciNumber, setCciNumber] = useState("");
  const [alias, setAlias] = useState("");
  const [isDetraction, setIsDetraction] = useState(false);
  const [showInPdf, setShowInPdf] = useState(true);
  const [isDefault, setIsDefault] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingAccountId, setTogglingAccountId] = useState<number | null>(
    null,
  );
  const [deletingAccountId, setDeletingAccountId] = useState<number | null>(
    null,
  );

  // Modal Gestionar Bancos / Logos
  const [banksModalOpened, setBanksModalOpened] = useState(false);
  const [editingBank, setEditingBank] = useState<any | null>(null);
  const [bankCodeInput, setBankCodeInput] = useState("");
  const [bankNameInput, setBankNameInput] = useState("");
  const [bankLogoInput, setBankLogoInput] = useState("");
  const [bankIsNationalInput, setBankIsNationalInput] = useState(false);
  const [isSavingBank, setIsSavingBank] = useState(false);

  const selectedBank = banks.find((b) => b.id.toString() === bankId);
  const canBeDetraction = Boolean(
    (selectedBank?.is_national || selectedBank?.code === "BN") &&
    currency === "PEN",
  );

  const loadData = async () => {
    if (!selectedCompany) return;
    setLoading(true);
    try {
      const [accsData, banksData] = await Promise.all([
        apiRequest(`/bank-accounts?company_id=${selectedCompany.id}`),
        apiRequest("/banks"),
      ]);
      setAccounts(accsData || []);
      setBanks(sortBanksPriority(banksData || []));
    } catch (err: any) {
      notifications.show({
        title: "Error al cargar",
        message: err.message || "No se pudieron obtener las cuentas bancarias",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedCompany?.id]);

  const handleOpenCreate = () => {
    resetForm();
    setEditingAccount(null);
    setModalOpened(true);
  };

  const handleOpenEdit = (acc: any) => {
    setEditingAccount(acc);
    setBankId(acc.bank_id.toString());
    setAccountType(acc.account_type);
    setCurrency(acc.currency);
    setAccountNumber(acc.account_number);
    setCciNumber(acc.cci_number || "");
    setAlias(acc.alias || "");
    setIsDetraction(acc.is_detraction);
    setShowInPdf(acc.show_in_pdf ?? true);
    setIsDefault(acc.is_default);
    setModalOpened(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !bankId || !accountNumber.trim()) {
      notifications.show({
        title: "Campos requeridos",
        message: "Seleccione un banco e ingrese el número de cuenta",
        color: "orange",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        company_id: selectedCompany.id,
        bank_id: Number(bankId),
        account_type: isDetraction ? "detraccion" : accountType,
        currency: currency,
        account_number: accountNumber.trim(),
        cci_number: cciNumber.trim() || null,
        alias: alias.trim() || null,
        is_detraction: isDetraction,
        show_in_pdf: showInPdf,
        is_default: isDefault,
      };

      let savedAccount: any;
      if (editingAccount) {
        savedAccount = await apiRequest(`/bank-accounts/${editingAccount.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Cuenta Actualizada",
          message: "Los datos de la cuenta bancaria fueron modificados",
          color: "teal",
        });
      } else {
        savedAccount = await apiRequest("/bank-accounts", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Cuenta Registrada",
          message: "La cuenta bancaria fue guardada exitosamente",
          color: "teal",
        });
      }

      setAccounts((prev) => {
        const normalized = savedAccount.is_default
          ? prev.map((a) =>
              a.id !== savedAccount.id &&
              a.currency === savedAccount.currency &&
              a.account_type === savedAccount.account_type
                ? { ...a, is_default: false }
                : a,
            )
          : prev;
        const exists = normalized.some((a) => a.id === savedAccount.id);
        const next = exists
          ? normalized.map((a) => (a.id === savedAccount.id ? savedAccount : a))
          : [...normalized, savedAccount];
        return [...next].sort((a, b) => {
          if (Boolean(a.is_default) !== Boolean(b.is_default)) {
            return a.is_default ? -1 : 1;
          }
          return a.id - b.id;
        });
      });

      setModalOpened(false);
      resetForm();
    } catch (err: any) {
      notifications.show({
        title: "Error al guardar",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAccount = (id: number) => {
    if (deletingAccountId === id) return;
    modals.openConfirmModal({
      title: "Eliminar cuenta bancaria",
      centered: true,
      children: (
        <Text size="sm">¿Seguro que deseas eliminar esta cuenta bancaria?</Text>
      ),
      labels: { confirm: "Eliminar", cancel: "Cancelar" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        setDeletingAccountId(id);
        try {
          await apiRequest(`/bank-accounts/${id}`, { method: "DELETE" });
          notifications.show({
            title: "Cuenta Eliminada",
            message: "La cuenta bancaria ha sido retirada",
            color: "teal",
          });
          setAccounts((prev) => prev.filter((a) => a.id !== id));
        } catch (err: any) {
          notifications.show({
            title: "Error",
            message: err.message,
            color: "red",
          });
        } finally {
          setDeletingAccountId(null);
        }
      },
    });
  };

  const handleToggleShowInPdf = async (acc: any, checked: boolean) => {
    if (togglingAccountId === acc.id) return;
    setTogglingAccountId(acc.id);
    try {
      await apiRequest(`/bank-accounts/${acc.id}`, {
        method: "PUT",
        body: JSON.stringify({ show_in_pdf: checked }),
      });
      setAccounts((prev) =>
        prev.map((a) => (a.id === acc.id ? { ...a, show_in_pdf: checked } : a)),
      );
      notifications.show({
        title: "Visibilidad actualizada",
        message: checked
          ? "La cuenta se mostrará en los comprobantes PDF"
          : "La cuenta no se mostrará en los comprobantes PDF",
        color: checked ? "teal" : "gray",
      });
    } catch (err: any) {
      notifications.show({
        title: "Error",
        message: err.message || "No se pudo actualizar la visibilidad",
        color: "red",
      });
    } finally {
      setTogglingAccountId(null);
    }
  };

  const resetForm = () => {
    setEditingAccount(null);
    setBankId(null);
    setAccountType("corriente");
    setCurrency("PEN");
    setAccountNumber("");
    setCciNumber("");
    setAlias("");
    setIsDetraction(false);
    setShowInPdf(true);
    setIsDefault(false);
  };

  const resetBankForm = () => {
    setEditingBank(null);
    setBankCodeInput("");
    setBankNameInput("");
    setBankLogoInput("");
    setBankIsNationalInput(false);
  };

  const handleEditBank = (b: any) => {
    setEditingBank(b);
    setBankCodeInput(b.code || "");
    setBankNameInput(b.name || "");
    setBankLogoInput(b.logo || "");
    setBankIsNationalInput(Boolean(b.is_national));
  };

  const handleBankLogoFileChange = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setBankLogoInput(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankCodeInput.trim() || !bankNameInput.trim()) {
      notifications.show({
        title: "Campos requeridos",
        message: "Ingrese el código y nombre del banco",
        color: "orange",
      });
      return;
    }
    setIsSavingBank(true);
    try {
      const payload = {
        code: bankCodeInput.trim().toUpperCase(),
        name: bankNameInput.trim(),
        logo: bankLogoInput.trim() || null,
        is_national: bankIsNationalInput,
      };
      let savedBank: any;
      if (editingBank) {
        savedBank = await apiRequest(`/banks/${editingBank.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Banco Actualizado",
          message: `${payload.name} actualizado correctamente`,
          color: "teal",
        });
      } else {
        savedBank = await apiRequest("/banks", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Banco Registrado",
          message: `${payload.name} registrado correctamente`,
          color: "teal",
        });
      }
      setBanks((prev) => {
        const exists = prev.some((b) => b.id === savedBank.id);
        const next = exists
          ? prev.map((b) => (b.id === savedBank.id ? savedBank : b))
          : [...prev, savedBank];
        return sortBanksPriority(next);
      });
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.bank_id === savedBank.id ? { ...acc, bank: savedBank } : acc,
        ),
      );
      resetBankForm();
    } catch (err: any) {
      notifications.show({
        title: "Error al guardar banco",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSavingBank(false);
    }
  };

  const detractionAccount = accounts.find(
    (a) => a.account_type === "detraccion",
  );

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Cuentas Bancarias
          </Title>
          <Text size="sm" c="dimmed">
            Administración de cuentas corrientes, de ahorros y detracciones para{" "}
            <strong>{selectedCompany?.business_name}</strong>
          </Text>
        </div>

        <Group gap="sm">
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={loading}
            onClick={loadData}
          >
            Recargar
          </Button>
          <Button
            variant="light"
            color="teal"
            leftSection={<LandmarkIcon size={16} />}
            onClick={() => {
              resetBankForm();
              setBanksModalOpened(true);
            }}
          >
            Catálogo de Bancos
          </Button>
          <Button
            leftSection={<Plus size={16} />}
            color="indigo"
            style={{ backgroundColor: "#1E3A8A" }}
            onClick={handleOpenCreate}
          >
            Nueva Cuenta Bancaria
          </Button>
        </Group>
      </Group>

      {/* Tarjeta Destacada de Cuenta de Detracción SUNAT */}
      <SimpleGrid cols={{ base: 1, md: 3 }} mb="xl">
        <Card
          withBorder
          padding="lg"
          radius="md"
          style={{
            backgroundColor: "#F8FAFC",
            borderLeft: "5px solid #2563EB",
          }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="blue.8">
              CUENTA DE DETRACCIONES (BANCO DE LA NACIÓN)
            </Text>
            <ShieldCheck size={20} color="#2563EB" />
          </Group>
          <Text size="xl" fw={700} style={{ fontFamily: "monospace" }}>
            {detractionAccount?.account_number || "No configurada"}
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            CCI: {detractionAccount?.cci_number || "Pendiente de registrar"}
          </Text>
          <Group mt="md">
            <Badge color="blue" size="sm" variant="light">
              Uso Obligatorio SUNAT
            </Badge>
            <Badge color="gray" size="sm" variant="outline">
              Moneda: Soles (PEN)
            </Badge>
          </Group>
        </Card>

        <Card
          withBorder
          padding="lg"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dimmed">
              CUENTAS OPERATIVAS SOLES (PEN)
            </Text>
            <Landmark size={20} color="#059669" />
          </Group>
          <Text size="xl" fw={700} c="green.9">
            {accounts.filter((a) => a.currency === "PEN").length} Cuentas
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Para cobranzas y depósitos comerciales
          </Text>
          <Badge color="teal" size="sm" variant="light" mt="md">
            Soles peruanos
          </Badge>
        </Card>

        <Card
          withBorder
          padding="lg"
          radius="md"
          style={{ backgroundColor: "#FFFFFF" }}
        >
          <Group justify="space-between" mb="xs">
            <Text size="xs" fw={700} c="dimmed">
              CUENTAS OPERATIVAS DÓLARES (USD)
            </Text>
            <Building size={20} color="#D97706" />
          </Group>
          <Text size="xl" fw={700} c="orange.9">
            {accounts.filter((a) => a.currency === "USD").length} Cuentas
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Para operaciones en moneda extranjera
          </Text>
          <Badge color="orange" size="sm" variant="light" mt="md">
            Dólares americanos
          </Badge>
        </Card>
      </SimpleGrid>

      {/* Tabla General de Cuentas */}
      <Paper
        withBorder
        radius="md"
        p="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <Group justify="space-between" mb="md" wrap="wrap" gap="sm">
          <Group gap="sm" wrap="wrap" style={{ flex: "1 1 auto" }}>
            <Title order={4} style={{ color: "#1E293B" }}>
              Lista de Cuentas Registradas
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
          <Badge color="indigo" variant="light">
            {accounts.length} Cuentas asociadas
          </Badge>
        </Group>

        {loading ? (
          <Center p="xl">
            <Loader size="md" color="indigo" />
          </Center>
        ) : accounts.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">
              No hay cuentas bancarias registradas para esta empresa.
            </Text>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={720}>
            <Table verticalSpacing="sm" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Entidad Financiera</Table.Th>
                  <Table.Th>Tipo de Cuenta</Table.Th>
                  <Table.Th>Moneda</Table.Th>
                  <Table.Th>Número de Cuenta</Table.Th>
                  <Table.Th>Código Interbancario (CCI)</Table.Th>
                  <Table.Th>Alias / Descripción</Table.Th>
                  <Table.Th style={{ textAlign: "center" }}>En PDF</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>Acciones</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {accounts.map((acc) => (
                  <Table.Tr key={acc.id}>
                    <Table.Td>
                      <Group gap="xs">
                        {getBankLogoSrc(acc.bank?.logo) ? (
                          <img
                            src={getBankLogoSrc(acc.bank?.logo)!}
                            alt={acc.bank?.name || "Banco"}
                            style={{
                              height: 20,
                              maxWidth: 48,
                              objectFit: "contain",
                            }}
                          />
                        ) : (
                          <Landmark size={18} color="#1E3A8A" />
                        )}
                        <div>
                          <Text size="sm" fw={600} style={{ color: "#0F172A" }}>
                            {acc.bank?.name || `Banco ID ${acc.bank_id}`}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {acc.bank?.code}
                          </Text>
                        </div>
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        size="sm"
                        variant="light"
                        color={
                          acc.account_type === "detraccion"
                            ? "blue"
                            : acc.account_type === "corriente"
                              ? "cyan"
                              : "violet"
                        }
                      >
                        {acc.account_type === "detraccion"
                          ? "Detracciones BN"
                          : acc.account_type === "corriente"
                            ? "Cta. Corriente"
                            : "Cta. Ahorros"}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Stack gap={4}>
                        <Badge
                          size="sm"
                          color={acc.currency === "PEN" ? "teal" : "orange"}
                        >
                          {acc.currency}
                        </Badge>
                      </Stack>
                    </Table.Td>
                    <Table.Td>
                      <Text
                        size="sm"
                        fw={600}
                        style={{ fontFamily: "monospace" }}
                      >
                        {acc.account_number}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text
                        size="sm"
                        c="dimmed"
                        style={{ fontFamily: "monospace" }}
                      >
                        {acc.cci_number || "-"}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" fw={500}>
                        {acc.alias || "-"}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      {togglingAccountId === acc.id ? (
                        <Group gap={6} wrap="nowrap">
                          <Loader size={14} color="teal" />
                          <Text size="xs" c="dimmed">
                            Actualizando...
                          </Text>
                        </Group>
                      ) : (
                        <Switch
                          size="xs"
                          color="teal"
                          checked={Boolean(acc.show_in_pdf)}
                          onChange={(e) =>
                            handleToggleShowInPdf(acc, e.currentTarget.checked)
                          }
                          label={acc.show_in_pdf ? "Visible" : "Oculta"}
                        />
                      )}
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>
                      <Group gap="xs" justify="flex-end">
                        <Tooltip label="Editar cuenta">
                          <ActionIcon
                            color="blue"
                            variant="subtle"
                            onClick={() => handleOpenEdit(acc)}
                          >
                            <Edit size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Eliminar cuenta">
                          <ActionIcon
                            color="red"
                            variant="subtle"
                            loading={deletingAccountId === acc.id}
                            disabled={deletingAccountId === acc.id}
                            onClick={() => handleDeleteAccount(acc.id)}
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

      {/* Modal Registrar / Editar Cuenta Bancaria */}
      <Modal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        title={
          <Group gap="xs">
            <Landmark size={20} color="#1E3A8A" />
            <Text fw={700}>
              {editingAccount
                ? "Editar Cuenta Bancaria"
                : "Registrar Nueva Cuenta Bancaria"}
            </Text>
          </Group>
        }
        size="md"
        radius="md"
      >
        <form onSubmit={handleSaveAccount}>
          <Select
            size="xs"
            label="Banco / Entidad Financiera"
            placeholder="Seleccione el banco"
            data={banks.map((b) => ({
              value: b.id.toString(),
              label: `${b.name} (${b.code})`,
            }))}
            value={bankId}
            onChange={setBankId}
            required
            mb="sm"
          />

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mb="sm">
            <Select
              size="xs"
              label="Tipo de Cuenta"
              data={[
                { value: "corriente", label: "Cuenta Corriente" },
                { value: "ahorros", label: "Cuenta de Ahorros" },
                { value: "detraccion", label: "Cuenta de Detracciones (BN)" },
              ]}
              value={accountType}
              onChange={(val) => setAccountType(val || "corriente")}
              required
            />
            <Select
              size="xs"
              label="Moneda"
              data={[
                { value: "PEN", label: "Soles (PEN)" },
                { value: "USD", label: "Dólares Americanos (USD)" },
              ]}
              value={currency}
              onChange={(val) => setCurrency(val || "PEN")}
              required
            />
          </SimpleGrid>

          <TextInput
            size="xs"
            label="Número de Cuenta"
            placeholder="Ej. 191-2345678-0-12"
            value={accountNumber}
            onChange={(e) =>
              setAccountNumber(e.currentTarget.value.toUpperCase())
            }
            required
            mb="sm"
          />

          <TextInput
            size="xs"
            label="Código de Cuenta Interbancaria (CCI)"
            placeholder="Ej. 002-191-002345678012-54 (20 dígitos)"
            value={cciNumber}
            onChange={(e) => setCciNumber(e.currentTarget.value.toUpperCase())}
            mb="sm"
          />

          <TextInput
            size="xs"
            label="Alias / Descripción Descriptiva"
            placeholder="Ej. Cuenta Recaudadora Principal BCP"
            value={alias}
            onChange={(e) => setAlias(e.currentTarget.value.toUpperCase())}
            mb="md"
          />

          <Group justify="space-between" mb="lg">
            <div>
              <Text size="sm" fw={500}>
                ¿Es Cuenta de Detracción SUNAT?
              </Text>
              <Text size="xs" c="dimmed">
                {canBeDetraction
                  ? "Aplica para retención de detracciones"
                  : "Solo disponible para Banco de la Nación y moneda Soles"}
              </Text>
            </div>
            <Switch
              checked={isDetraction}
              disabled={!canBeDetraction}
              onChange={(e) => setIsDetraction(e.currentTarget.checked)}
              color="orange"
            />
          </Group>

          <Group justify="space-between" mb="lg">
            <div>
              <Text size="sm" fw={500}>
                Mostrar en Comprobantes (PDF)
              </Text>
              <Text size="xs" c="dimmed">
                Incluye esta cuenta en el pie de página de facturas emitidas
              </Text>
            </div>
            <Switch
              checked={showInPdf}
              onChange={(e) => setShowInPdf(e.currentTarget.checked)}
              color="teal"
            />
          </Group>

          <Divider mb="lg" />

          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpened(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              color="indigo"
              style={{ backgroundColor: "#1E3A8A" }}
              loading={isSubmitting}
            >
              Guardar Cuenta
            </Button>
          </Group>
        </form>
      </Modal>

      {/* Modal Gestionar Bancos y Logos */}
      <Modal
        opened={banksModalOpened}
        onClose={() => {
          setBanksModalOpened(false);
          resetBankForm();
        }}
        title={
          <Group gap="xs">
            <LandmarkIcon size={20} color="#0E9AA7" />
            <Text fw={700}>Catálogo de Bancos</Text>
          </Group>
        }
        size="xl"
        radius="md"
      >
        <Stack gap="md">
          <Paper
            withBorder
            p="sm"
            radius="md"
            style={{ backgroundColor: "#F8FAFC" }}
          >
            <Text size="xs" fw={700} c="dimmed" mb="xs">
              {editingBank
                ? `EDITANDO BANCO: ${editingBank.name}`
                : "REGISTRAR NUEVO BANCO"}
            </Text>
            <form onSubmit={handleSaveBank}>
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mb="xs">
                <TextInput
                  label="Código"
                  placeholder="Ej. BBVA, BN, BCP"
                  value={bankCodeInput}
                  onChange={(e) =>
                    setBankCodeInput(e.currentTarget.value.toUpperCase())
                  }
                  required
                  size="xs"
                />
                <TextInput
                  label="Nombre del Banco"
                  placeholder="Ej. BBVA Perú"
                  value={bankNameInput}
                  onChange={(e) => setBankNameInput(e.currentTarget.value)}
                  required
                  size="xs"
                />
              </SimpleGrid>

              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mb="xs">
                <FileInput
                  label="Subir Logo (SVG / PNG)"
                  placeholder="Seleccionar archivo de imagen..."
                  accept="image/svg+xml,image/png,image/jpeg,image/webp"
                  onChange={handleBankLogoFileChange}
                  size="xs"
                />
                <Box style={{ display: "flex", alignItems: "flex-end" }}>
                  <Switch
                    label="Es Banco Nacional (Detracciones)"
                    checked={bankIsNationalInput}
                    onChange={(e) =>
                      setBankIsNationalInput(e.currentTarget.checked)
                    }
                    size="xs"
                    mb={6}
                  />
                </Box>
              </SimpleGrid>

              {/* <Textarea
                label="Logo (Data URI base64, URL o código SVG)"
                placeholder="data:image/svg+xml;base64,... o https://... o <svg>...</svg>"
                value={bankLogoInput}
                onChange={(e) => setBankLogoInput(e.currentTarget.value)}
                rows={2}
                size="xs"
                mb="xs"
              /> */}
              <Group align="center">
                {getBankLogoSrc(bankLogoInput) && (
                  <Group gap="xs">
                    <Text size="xs" c="dimmed">
                      Vista previa:
                    </Text>
                    <img
                      src={getBankLogoSrc(bankLogoInput)!}
                      alt="Vista previa logo"
                      style={{
                        height: 24,
                        maxWidth: 100,
                        objectFit: "contain",
                      }}
                    />
                  </Group>
                )}

                <Group className="ml-auto">
                  {editingBank && (
                    <Button variant="subtle" size="xs" onClick={resetBankForm}>
                      Cancelar edición
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="xs"
                    color="teal"
                    loading={isSavingBank}
                  >
                    {editingBank ? "Actualizar Banco" : "Registrar Banco"}
                  </Button>
                </Group>
              </Group>
            </form>
          </Paper>

          <Table.ScrollContainer minWidth={520}>
            <Table verticalSpacing="xs" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Logo</Table.Th>
                  <Table.Th>Código</Table.Th>
                  <Table.Th>Nombre</Table.Th>
                  <Table.Th>Detracciones</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>Acción</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {banks.map((b) => {
                  const logoSrc = getBankLogoSrc(b.logo);
                  return (
                    <Table.Tr key={b.id}>
                      <Table.Td>
                        {logoSrc ? (
                          <img
                            src={logoSrc}
                            alt={b.name}
                            style={{
                              height: 18,
                              maxWidth: 56,
                              objectFit: "contain",
                            }}
                          />
                        ) : (
                          <Text size="xs" c="dimmed">
                            Sin logo
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Badge size="xs" variant="outline">
                          {b.code}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" fw={600}>
                          {b.name}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {b.is_national ? (
                          <Badge size="xs" color="blue" variant="light">
                            Nacional
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed">
                            -
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td style={{ textAlign: "right" }}>
                        <Button
                          size="xs"
                          variant="light"
                          color="blue"
                          leftSection={<Edit size={12} />}
                          onClick={() => handleEditBank(b)}
                        >
                          Editar
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Stack>
      </Modal>
    </Box>
  );
};
