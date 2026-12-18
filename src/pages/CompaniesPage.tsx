import React, { useState, useEffect } from "react";
import {
  Paper,
  Title,
  Text,
  Group,
  Table,
  Button,
  TextInput,
  Select,
  Autocomplete,
  Modal,
  Badge,
  Box,
  ActionIcon,
  FileInput,
  PasswordInput,
  Tooltip,
  Tabs,
  Switch,
  Stack,
  Divider,
  SimpleGrid,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Plus,
  Search,
  Trash2,
  Edit,
  FileCode,
  MapPin,
  RefreshCw,
  KeyRound,
  Building2,
  Shield,
  Mail,
  Webhook,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { warnIfRucNotActiveOrHabido } from "../utils/rucValidation";
import { useApp } from "../context/AppContext";
import { EstablishmentsModal } from "../components/EstablishmentsModal";

import departamentosData from "../ubigeo/departamentos.json";
import provinciasData from "../ubigeo/provincias.json";
import distritosData from "../ubigeo/distritos.json";

export const CompaniesPage: React.FC = () => {
  const {
    companies,
    activeCompany,
    isLoadingCompanies,
    refreshCompanies,
    upsertCompany,
    removeCompany,
  } = useApp();

  const [opened, setOpened] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("general");
  const [editingCompany, setEditingCompany] = useState<any | null>(null);
  const [companyToDelete, setCompanyToDelete] = useState<any | null>(null);
  const [companyForEst, setCompanyForEst] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Datos Fiscales
  const [ruc, setRuc] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [address, setAddress] = useState("");
  const [ubigeo, setUbigeo] = useState("");
  const [department, setDepartment] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [establishmentCode, setEstablishmentCode] = useState("0000");
  const [companyEstablishments, setCompanyEstablishments] = useState<any[]>([]);
  const [logoUrl, setLogoUrl] = useState<string>("");
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Credenciales SUNAT & Certificado
  const [solUser, setSolUser] = useState("");
  const [solPass, setSolPass] = useState("");
  const [certPass, setCertPass] = useState("");
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certificatePath, setCertificatePath] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [hasExistingCert, setHasExistingCert] = useState(false);
  const [isLoadingFacturadorConfig, setIsLoadingFacturadorConfig] =
    useState(false);
  const [isEnablingHaniafacs, setIsEnablingHaniafacs] = useState(false);

  // Correos y Remitente
  const [emailNotificationsActive, setEmailNotificationsActive] =
    useState(true);
  const [sendToClientEmail, setSendToClientEmail] = useState(true);
  const [mailFromName, setMailFromName] = useState("");
  const [companyCopyEmailsText, setCompanyCopyEmailsText] = useState("");

  // Webhook
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [defaultWebhookUrl, setDefaultWebhookUrl] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const isCompanyConfigured = (comp: any) =>
    Boolean(comp?.facturador_company_id) &&
    comp?.facturador_configured !== false;

  const isUpdatingFacturador = Boolean(
    isCompanyConfigured(editingCompany) || hasExistingCert,
  );

  const establishmentMetaByCode = React.useMemo(() => {
    const map: Record<string, string> = {
      "0000": "Domicilio Fiscal (Principal)",
    };
    companyEstablishments.forEach((est) => {
      const code = String(est.code || "")
        .trim()
        .padStart(4, "0")
        .slice(0, 4);
      if (code) {
        const desc =
          est.description || (est.is_primary ? "Principal" : "Anexo");
        map[code] = est.address ? `${desc} (${est.address})` : desc;
      }
    });
    return map;
  }, [companyEstablishments]);

  const establishmentOptions = React.useMemo(() => {
    const codes = new Set<string>(["0000"]);
    companyEstablishments.forEach((est) => {
      const code = String(est.code || "")
        .trim()
        .padStart(4, "0")
        .slice(0, 4);
      if (code) codes.add(code);
    });
    return Array.from(codes);
  }, [companyEstablishments]);

  const renderEstablishmentCodeField = (mb?: string) => (
    <Autocomplete
      size="xs"
      label="Código de Establecimiento SUNAT (4 dígitos)"
      placeholder="0000"
      description="0000 para domicilio fiscal o seleccione/digite otro código anexo"
      data={establishmentOptions}
      value={establishmentCode}
      onChange={(val) =>
        setEstablishmentCode(val.replace(/\D/g, "").slice(0, 4))
      }
      onBlur={() =>
        setEstablishmentCode((prev) =>
          prev.trim() ? prev.trim().padStart(4, "0") : "0000",
        )
      }
      renderOption={({ option }) => (
        <Group gap="xs" wrap="nowrap">
          <Text size="xs" fw={700} style={{ fontFamily: "monospace" }}>
            {option.value}
          </Text>
          {establishmentMetaByCode[option.value] && (
            <Text size="xs" c="dimmed" lineClamp={1}>
              — {establishmentMetaByCode[option.value]}
            </Text>
          )}
        </Group>
      )}
      mb={mb}
    />
  );

  // Ubigeo Cascading Logic
  const selectedDepObj = (departamentosData as any[]).find(
    (d) => d.nombre_ubigeo.toLowerCase() === department.toLowerCase(),
  );
  const availableProvincias = selectedDepObj
    ? (provinciasData as Record<string, any[]>)[selectedDepObj.id_ubigeo] || []
    : [];

  const selectedProvObj = availableProvincias.find(
    (p) => p.nombre_ubigeo.toLowerCase() === province.toLowerCase(),
  );
  const availableDistritos = selectedProvObj
    ? (distritosData as Record<string, any[]>)[selectedProvObj.id_ubigeo] || []
    : [];

  const resetFacturadorFields = (comp?: any) => {
    setSolUser(comp?.sol_user || "");
    setSolPass("");
    setCertPass("");
    setCertFile(null);
    setCertificatePath("");
    setClientId("");
    setClientSecret("");
    setHasExistingCert(false);
    setEmailNotificationsActive(true);
    setSendToClientEmail(true);
    setMailFromName(comp?.business_name || "");
    setCompanyCopyEmailsText("");
    setWebhookUrl("");
    setWebhookSecret("");
    setDefaultWebhookUrl("");
  };

  const handleOpenCreate = () => {
    setEditingCompany(null);
    setActiveTab("general");
    lastLookedUpRucRef.current = "";
    lookupSeqRef.current += 1;
    setRuc("");
    setBusinessName("");
    setAddress("");
    setUbigeo("");
    setDepartment("");
    setProvince("");
    setDistrict("");
    setEstablishmentCode("0000");
    setCompanyEstablishments([]);
    setLogoUrl("");
    resetFacturadorFields();
    setOpened(true);
  };

  const handleOpenEdit = async (comp: any, initialTab = "general") => {
    setEditingCompany(comp);
    setActiveTab(initialTab);
    setRuc(comp.ruc || "");
    setBusinessName(comp.business_name || "");
    setAddress(comp.address || "");
    setUbigeo(comp.ubigeo || "");
    setDepartment(comp.department || "");
    setProvince(comp.province || "");
    setDistrict(comp.district || "");
    setEstablishmentCode(comp.establishment_code || "0000");
    setCompanyEstablishments([]);
    setLogoUrl(comp.logo_url || "");
    resetFacturadorFields(comp);
    setOpened(true);

    setIsLoadingFacturadorConfig(true);
    try {
      const [cfg, ests] = await Promise.all([
        apiRequest(`/companies/${comp.id}/facturador-config`),
        apiRequest(
          `/establishments?entity_type=company&entity_id=${comp.id}`,
        ).catch(() => []),
      ]);
      setCompanyEstablishments(Array.isArray(ests) ? ests : []);
      if (cfg) {
        if (cfg.facturador_error) {
          notifications.show({
            title: "No se pudo consultar Haniafacs",
            message: cfg.facturador_error,
            color: "red",
          });
        }
        setSolUser(cfg.sol_user ?? comp.sol_user ?? "");
        setSolPass(cfg.sol_pass || "");
        setClientId(cfg.client_id || "");
        setClientSecret(cfg.client_secret || "");
        setCertificatePath(cfg.certificate_path || "");
        setCertPass(cfg.certificate_pass || "");
        setHasExistingCert(Boolean(cfg.has_certificate));
        setEmailNotificationsActive(
          cfg.email_notifications_active !== undefined
            ? Boolean(cfg.email_notifications_active)
            : true,
        );
        setSendToClientEmail(
          cfg.send_to_client_email !== undefined
            ? Boolean(cfg.send_to_client_email)
            : true,
        );
        setMailFromName(cfg.mail_from_name || "");
        setCompanyCopyEmailsText(
          Array.isArray(cfg.company_copy_emails)
            ? cfg.company_copy_emails.join(", ")
            : "",
        );
        setWebhookUrl(cfg.webhook_url || cfg.default_webhook_url || "");
        setWebhookSecret(cfg.webhook_secret || "");
        setDefaultWebhookUrl(cfg.default_webhook_url || "");
      }
    } catch {
      // Mantener valores locales si no se pudo consultar Haniafacs
    } finally {
      setIsLoadingFacturadorConfig(false);
    }
  };

  const handleLogoFileChange = (file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notifications.show({
        title: "Archivo demasiado grande",
        message: "El logo debe pesar máximo 2 MB (PNG, JPG, SVG o WebP).",
        color: "orange",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const lastLookedUpRucRef = React.useRef<string>("");
  const lookupSeqRef = React.useRef<number>(0);
  const modalOpenedRef = React.useRef<boolean>(false);

  useEffect(() => {
    modalOpenedRef.current = opened;
  }, [opened]);

  const handleLookup = async (overrideRuc?: unknown, isAuto = false) => {
    const cleanRuc = (
      typeof overrideRuc === "string" ? overrideRuc : ruc
    ).trim();
    if (cleanRuc.length !== 11) {
      if (!isAuto) {
        notifications.show({
          title: "Atención",
          message: "El RUC debe tener 11 dígitos",
          color: "orange",
        });
      }
      return;
    }
    const reqSeq = ++lookupSeqRef.current;
    setIsSearching(true);
    try {
      const res = await apiRequest(`/services/ruc/${cleanRuc}`);
      if (reqSeq !== lookupSeqRef.current || !modalOpenedRef.current) return;
      if (res.data) {
        setBusinessName(res.data.razon_social || "");
        setAddress(res.data.direccion || "");
        setUbigeo(res.data.ubigeo || "");
        setDepartment(res.data.departamento || "");
        setProvince(res.data.provincia || "");
        setDistrict(res.data.distrito || "");
        const statusCheck = warnIfRucNotActiveOrHabido(res.data, cleanRuc);
        if (!statusCheck.hasWarning) {
          notifications.show({
            title: "SUNAT",
            message: "Empresa identificada",
            color: "teal",
          });
        }
      }
    } catch (err: any) {
      if (reqSeq !== lookupSeqRef.current || !modalOpenedRef.current) return;
      notifications.show({
        title: isAuto ? "RUC no encontrado" : "Error",
        message: isAuto
          ? "No se encontraron datos automáticos para este RUC. Puede ingresar la información manualmente."
          : err.message,
        color: isAuto ? "orange" : "red",
      });
    } finally {
      if (reqSeq === lookupSeqRef.current) {
        setIsSearching(false);
      }
    }
  };

  useEffect(() => {
    if (!opened || editingCompany) return;
    const clean = ruc.trim();
    if (
      clean.length === 11 &&
      /^\d+$/.test(clean) &&
      lastLookedUpRucRef.current !== clean
    ) {
      lastLookedUpRucRef.current = clean;
      handleLookup(clean, true);
    }
  }, [opened, editingCompany, ruc]);

  const handleSave = async () => {
    if (!ruc || !businessName) return;
    setIsSaving(true);
    try {
      const payload = {
        ruc: ruc.trim(),
        business_name: businessName.trim(),
        address: address.trim() || undefined,
        ubigeo: ubigeo.trim() || undefined,
        department: department.trim() || undefined,
        province: province.trim() || undefined,
        district: district.trim() || undefined,
        establishment_code: (establishmentCode.trim() || "0000")
          .padStart(4, "0")
          .slice(0, 4),
        logo_url: logoUrl.trim() || null,
      };

      let savedCompany: any;
      if (editingCompany) {
        savedCompany = await apiRequest(`/companies/${editingCompany.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notifications.show({
          title: "Empresa Actualizada",
          message:
            "Datos fiscales actualizados en Hania y sincronizados con Haniafacs.",
          color: "teal",
        });
        setEditingCompany(savedCompany);
        upsertCompany(savedCompany);
        setOpened(false);
      } else {
        savedCompany = await apiRequest("/companies", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            is_matrix: false,
          }),
        });
        notifications.show({
          title: "Empresa Registrada",
          message: savedCompany.facturador_configured
            ? "La empresa se registró en Hania y quedó lista en Haniafacs."
            : "Empresa registrada en Hania y Haniafacs. Complete su Usuario SOL y Certificado Digital para emitir.",
          color: "teal",
        });
        lookupSeqRef.current += 1;
        upsertCompany(savedCompany);
        if (!savedCompany.facturador_configured) {
          void handleOpenEdit(savedCompany, "sunat");
        } else {
          setOpened(false);
        }
      }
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

  const handleEnableFacturador = async () => {
    if (!editingCompany) return;

    if (certFile && !certPass.trim()) {
      notifications.show({
        title: "Falta contraseña del certificado",
        message:
          "Ingrese la contraseña del nuevo archivo de certificado digital",
        color: "red",
      });
      return;
    }

    setIsEnablingHaniafacs(true);
    try {
      const formData = new FormData();
      if (solUser.trim()) formData.append("sol_user", solUser.trim());
      if (solPass.trim()) formData.append("sol_pass", solPass.trim());
      if (certPass.trim()) formData.append("certificate_pass", certPass.trim());
      if (certFile) formData.append("certificate", certFile);
      formData.append("client_id", clientId.trim());
      if (clientSecret.trim())
        formData.append("client_secret", clientSecret.trim());

      const updated = await apiRequest(
        `/companies/${editingCompany.id}/enable-facturador`,
        {
          method: "POST",
          body: formData,
        },
      );

      notifications.show({
        title: updated.facturador_configured
          ? "Facturación Habilitada"
          : "Credenciales Guardadas (Parcial)",
        message: updated.facturador_configured
          ? `La empresa ${editingCompany.business_name} quedó lista para emitir con Haniafacs.`
          : "Se guardó la información ingresada. Complete toda la información para habilitar la emisión.",
        color: updated.facturador_configured ? "teal" : "blue",
      });

      setEditingCompany(updated);
      upsertCompany(updated);
      setOpened(false);
    } catch (err: any) {
      notifications.show({
        title: "Error al guardar credenciales",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsEnablingHaniafacs(false);
    }
  };

  const handleSaveFacturadorSettings = async () => {
    if (!editingCompany) return;
    setIsSavingSettings(true);
    try {
      const copyEmails = companyCopyEmailsText
        .split(",")
        .map((e) => e.trim())
        .filter((e) => e.length > 0);

      await apiRequest(`/companies/${editingCompany.id}/facturador-settings`, {
        method: "PUT",
        body: JSON.stringify({
          webhook_url: webhookUrl.trim(),
          webhook_secret: webhookSecret.trim(),
          email_notifications_active: emailNotificationsActive,
          send_to_client_email: sendToClientEmail,
          mail_from_name: mailFromName.trim(),
          company_copy_emails: copyEmails,
        }),
      });

      notifications.show({
        title: "Configuración Guardada",
        message:
          "Los ajustes de correo, remitente y webhook se sincronizaron con Haniafacs.",
        color: "teal",
      });
      setOpened(false);
    } catch (err: any) {
      notifications.show({
        title: "Error al guardar configuración",
        message: err.message,
        color: "red",
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!companyToDelete) return;
    setIsDeleting(true);
    try {
      const deletedId = companyToDelete.id;
      await apiRequest(`/companies/${deletedId}`, {
        method: "DELETE",
      });
      notifications.show({
        title: "Empresa Desactivada",
        message: `La empresa ${companyToDelete.business_name} fue eliminada lógicamente (se preserva su historial)`,
        color: "teal",
      });
      setCompanyToDelete(null);
      removeCompany(deletedId);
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

  return (
    <Box>
      <Group justify="space-between" mb="lg">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Gestión Multiempresa
          </Title>
          <Text size="sm" c="dimmed">
            Administre a <b>Corporación de Servicios Cupper & Hannia E.I.R.L</b>{" "}
            y las empresas vinculadas del grupo
          </Text>
        </div>

        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<RefreshCw size={15} />}
            loading={isLoadingCompanies}
            onClick={() => refreshCompanies()}
          >
            Recargar
          </Button>
          <Button
            leftSection={<Plus size={16} />}
            color="amber"
            style={{ backgroundColor: "#D97706" }}
            onClick={handleOpenCreate}
          >
            Registrar Nueva Empresa
          </Button>
        </Group>
      </Group>

      <Paper
        withBorder
        radius="md"
        style={{ backgroundColor: "#FFFFFF", overflow: "hidden" }}
      >
        <Table.ScrollContainer minWidth={720}>
          <Table verticalSpacing="md" striped highlightOnHover>
            <Table.Thead>
              <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                <Table.Th>RUC</Table.Th>
                <Table.Th>Razón Social</Table.Th>
                <Table.Th>Dirección Fiscal / Ubicación</Table.Th>
                <Table.Th>Rol en el Grupo</Table.Th>
                <Table.Th style={{ textAlign: "center" }}>Acción</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {companies.map((comp) => {
                const isSelected = activeCompany?.id === comp.id;
                const ready = isCompanyConfigured(comp);
                return (
                  <Table.Tr
                    key={comp.id}
                    style={{
                      backgroundColor: isSelected ? "#FEF3C7" : undefined,
                    }}
                  >
                    <Table.Td>
                      <Text
                        size="sm"
                        fw={700}
                        style={{ fontFamily: "monospace" }}
                      >
                        {comp.ruc}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Group gap="sm" wrap="nowrap">
                        {comp.logo_url && (
                          <img
                            src={comp.logo_url}
                            alt={comp.business_name}
                            style={{
                              height: 28,
                              maxWidth: 64,
                              objectFit: "contain",
                              borderRadius: 4,
                              border: "1px solid #E2E8F0",
                              padding: 2,
                              backgroundColor: "#FFFFFF",
                            }}
                          />
                        )}
                        <Text size="sm" fw={700}>
                          {comp.business_name}
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">{comp.address || "-"}</Text>
                      <Text size="xs" c="dimmed">
                        {comp.district} - {comp.province} - {comp.department}{" "}
                        (Ubigeo: {comp.ubigeo})
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      {comp.is_matrix ? (
                        <Badge color="indigo" variant="filled">
                          Empresa Matriz
                        </Badge>
                      ) : (
                        <Badge color="gray" variant="light">
                          Empresa Filial
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td style={{ textAlign: "center" }}>
                      <Group justify="center" gap="xs">
                        {ready ? (
                          <Tooltip label="Editar credenciales SUNAT, correos y webhook">
                            <Button
                              size="compact-xs"
                              variant="light"
                              color="teal"
                              leftSection={<KeyRound size={12} />}
                              onClick={() => handleOpenEdit(comp, "sunat")}
                            >
                              Facturador OK
                            </Button>
                          </Tooltip>
                        ) : (
                          <Tooltip label="Habilitar en Haniafacs con Certificado Digital y Usuario SOL">
                            <Button
                              size="compact-xs"
                              variant="light"
                              color="orange"
                              leftSection={<FileCode size={12} />}
                              onClick={() => handleOpenEdit(comp, "sunat")}
                            >
                              Habilitar Facturador
                            </Button>
                          </Tooltip>
                        )}
                        <Tooltip label="Ver, registrar o editar establecimientos / locales anexos">
                          <Button
                            size="compact-xs"
                            variant="light"
                            color="amber"
                            leftSection={<MapPin size={13} />}
                            onClick={() => setCompanyForEst(comp)}
                          >
                            Establecimientos
                          </Button>
                        </Tooltip>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          title="Editar datos y configuración de empresa"
                          onClick={() => handleOpenEdit(comp, "general")}
                        >
                          <Edit size={16} />
                        </ActionIcon>
                        {!comp.is_matrix && (
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            title="Eliminar lógicamente empresa filial"
                            onClick={() => setCompanyToDelete(comp)}
                          >
                            <Trash2 size={16} />
                          </ActionIcon>
                        )}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Paper>

      {/* Modal Registrar / Editar Empresa (con pestañas completas en edición) */}
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={
          editingCompany
            ? `Editar Empresa: ${editingCompany.business_name}`
            : "Registrar Empresa Filial en el Sistema"
        }
        centered
        size={editingCompany ? "lg" : "md"}
      >
        {!editingCompany ? (
          <Box p="xs">
            <TextInput
              size="xs"
              label="RUC de la Empresa (11 dígitos)"
              placeholder="Ej. 20612345678"
              value={ruc}
              onChange={(e) => setRuc(e.currentTarget.value.toUpperCase())}
              maxLength={11}
              mb="xs"
              rightSection={
                <ActionIcon
                  variant="filled"
                  color="amber"
                  onClick={handleLookup}
                  loading={isSearching}
                  size="xs"
                >
                  <Search size={14} />
                </ActionIcon>
              }
            />
            <TextInput
              size="xs"
              label="Razón Social"
              value={businessName}
              onChange={(e) =>
                setBusinessName(e.currentTarget.value.toUpperCase())
              }
              mb="xs"
              required
            />
            <TextInput
              size="xs"
              label="Dirección Fiscal"
              value={address}
              onChange={(e) => setAddress(e.currentTarget.value.toUpperCase())}
              mb="xs"
            />
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs" mb="xs">
              <Select
                size="xs"
                label="Departamento"
                placeholder="Seleccionar departamento..."
                searchable
                clearable
                data={(departamentosData as any[]).map((d) => ({
                  value: d.nombre_ubigeo,
                  label: d.nombre_ubigeo,
                }))}
                value={department}
                onChange={(val) => {
                  setDepartment(val || "");
                  setProvince("");
                  setDistrict("");
                  setUbigeo("");
                }}
              />
              <Select
                size="xs"
                label="Provincia"
                placeholder="Seleccionar provincia..."
                searchable
                clearable
                disabled={!department || availableProvincias.length === 0}
                data={availableProvincias.map((p) => ({
                  value: p.nombre_ubigeo,
                  label: p.nombre_ubigeo,
                }))}
                value={province}
                onChange={(val) => {
                  setProvince(val || "");
                  setDistrict("");
                  setUbigeo("");
                }}
              />
              <Select
                size="xs"
                label="Distrito"
                placeholder="Seleccionar distrito..."
                searchable
                clearable
                disabled={!province || availableDistritos.length === 0}
                data={availableDistritos.map((dist) => ({
                  value: dist.nombre_ubigeo,
                  label: dist.nombre_ubigeo,
                }))}
                value={district}
                onChange={(val) => {
                  setDistrict(val || "");
                  const matched = availableDistritos.find(
                    (d) => d.nombre_ubigeo === val,
                  );
                  if (
                    matched &&
                    matched.codigo_ubigeo &&
                    selectedDepObj &&
                    selectedProvObj
                  ) {
                    const dCode = String(selectedDepObj.codigo_ubigeo).padStart(
                      2,
                      "0",
                    );
                    const pCode = String(
                      selectedProvObj.codigo_ubigeo,
                    ).padStart(2, "0");
                    const diCode = String(matched.codigo_ubigeo).padStart(
                      2,
                      "0",
                    );
                    setUbigeo(`${dCode}${pCode}${diCode}`);
                  } else if (!val) {
                    setUbigeo("");
                  }
                }}
              />
            </SimpleGrid>
            <TextInput
              size="xs"
              label="Código de Ubigeo SUNAT (6 dígitos)"
              placeholder="Ej. 130101"
              value={ubigeo}
              onChange={(e) => setUbigeo(e.currentTarget.value.toUpperCase())}
              mb="xs"
            />

            {renderEstablishmentCodeField()}
            <Box
              p="xs"
              mb="md"
              mt="sm"
              style={{
                backgroundColor: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
              }}
            >
              <FileInput
                label="Logo de la Empresa"
                placeholder="Subir imagen PNG, JPG, SVG o WebP (máx. 2 MB)..."
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                onChange={handleLogoFileChange}
                size="xs"
              />
              {logoUrl && (
                <Group justify="space-between" align="center" mt="xs">
                  <Group gap="xs">
                    <Text size="xs" c="dimmed">
                      Vista previa:
                    </Text>
                    <img
                      src={logoUrl}
                      alt="Logo empresa"
                      style={{
                        maxHeight: 44,
                        maxWidth: 160,
                        objectFit: "contain",
                        backgroundColor: "#FFFFFF",
                        padding: 4,
                        borderRadius: 4,
                        border: "1px solid #CBD5E1",
                      }}
                    />
                  </Group>
                  <Button
                    size="xs"
                    variant="subtle"
                    color="red"
                    onClick={() => setLogoUrl("")}
                  >
                    Quitar logo
                  </Button>
                </Group>
              )}
            </Box>

            <Group justify="flex-end">
              <Button variant="default" onClick={() => setOpened(false)}>
                Cancelar
              </Button>
              <Button
                color="amber"
                loading={isSaving}
                onClick={handleSave}
                style={{ backgroundColor: "#D97706" }}
              >
                Registrar Empresa
              </Button>
            </Group>
          </Box>
        ) : (
          <Tabs
            value={activeTab}
            onChange={(val) => setActiveTab(val || "general")}
            color="amber"
          >
            <Tabs.List mb="md">
              <Tabs.Tab value="general" leftSection={<Building2 size={14} />}>
                Datos Fiscales
              </Tabs.Tab>
              <Tabs.Tab value="sunat" leftSection={<Shield size={14} />}>
                Credenciales SUNAT
              </Tabs.Tab>
              <Tabs.Tab value="mail" leftSection={<Mail size={14} />}>
                Correos y Remitente
              </Tabs.Tab>
              <Tabs.Tab value="webhook" leftSection={<Webhook size={14} />}>
                Webhook
              </Tabs.Tab>
            </Tabs.List>

            {/* Tab 1: Datos Fiscales */}
            <Tabs.Panel value="general">
              <Stack gap="xs">
                <TextInput
                  size="xs"
                  label="RUC de la Empresa (11 dígitos)"
                  value={ruc}
                  readOnly
                  disabled
                />
                <TextInput
                  size="xs"
                  label="Razón Social"
                  value={businessName}
                  onChange={(e) =>
                    setBusinessName(e.currentTarget.value.toUpperCase())
                  }
                  required
                />
                <TextInput
                  size="xs"
                  label="Dirección Fiscal"
                  value={address}
                  onChange={(e) =>
                    setAddress(e.currentTarget.value.toUpperCase())
                  }
                />
                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
                  <Select
                    size="xs"
                    label="Departamento"
                    placeholder="Seleccionar departamento..."
                    searchable
                    clearable
                    data={(departamentosData as any[]).map((d) => ({
                      value: d.nombre_ubigeo,
                      label: d.nombre_ubigeo,
                    }))}
                    value={department}
                    onChange={(val) => {
                      setDepartment(val || "");
                      setProvince("");
                      setDistrict("");
                      setUbigeo("");
                    }}
                  />
                  <Select
                    size="xs"
                    label="Provincia"
                    placeholder="Seleccionar provincia..."
                    searchable
                    clearable
                    disabled={!department || availableProvincias.length === 0}
                    data={availableProvincias.map((p) => ({
                      value: p.nombre_ubigeo,
                      label: p.nombre_ubigeo,
                    }))}
                    value={province}
                    onChange={(val) => {
                      setProvince(val || "");
                      setDistrict("");
                      setUbigeo("");
                    }}
                  />
                  <Select
                    size="xs"
                    label="Distrito"
                    placeholder="Seleccionar distrito..."
                    searchable
                    clearable
                    disabled={!province || availableDistritos.length === 0}
                    data={availableDistritos.map((dist) => ({
                      value: dist.nombre_ubigeo,
                      label: dist.nombre_ubigeo,
                    }))}
                    value={district}
                    onChange={(val) => {
                      setDistrict(val || "");
                      const matched = availableDistritos.find(
                        (d) => d.nombre_ubigeo === val,
                      );
                      if (
                        matched &&
                        matched.codigo_ubigeo &&
                        selectedDepObj &&
                        selectedProvObj
                      ) {
                        const dCode = String(
                          selectedDepObj.codigo_ubigeo,
                        ).padStart(2, "0");
                        const pCode = String(
                          selectedProvObj.codigo_ubigeo,
                        ).padStart(2, "0");
                        const diCode = String(matched.codigo_ubigeo).padStart(
                          2,
                          "0",
                        );
                        setUbigeo(`${dCode}${pCode}${diCode}`);
                      } else if (!val) {
                        setUbigeo("");
                      }
                    }}
                  />
                </SimpleGrid>
                <TextInput
                  size="xs"
                  label="Código de Ubigeo SUNAT (6 dígitos)"
                  placeholder="Ej. 130101"
                  value={ubigeo}
                  onChange={(e) =>
                    setUbigeo(e.currentTarget.value.toUpperCase())
                  }
                />
                {renderEstablishmentCodeField()}

                <Box
                  mt={6}
                  p="xs"
                  style={{
                    backgroundColor: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: 8,
                  }}
                >
                  <FileInput
                    label="Logo de la Empresa"
                    placeholder="Subir imagen PNG, JPG, SVG o WebP (máx. 2 MB)..."
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    onChange={handleLogoFileChange}
                    size="xs"
                  />
                  {logoUrl && (
                    <Group justify="space-between" align="center" mt="xs">
                      <Group gap="xs">
                        <Text size="xs" c="dimmed">
                          Vista previa:
                        </Text>
                        <img
                          src={logoUrl}
                          alt="Logo empresa"
                          style={{
                            maxHeight: 44,
                            maxWidth: 160,
                            objectFit: "contain",
                            backgroundColor: "#FFFFFF",
                            padding: 4,
                            borderRadius: 4,
                            border: "1px solid #CBD5E1",
                          }}
                        />
                      </Group>
                      <Button
                        size="xs"
                        variant="subtle"
                        color="red"
                        onClick={() => setLogoUrl("")}
                      >
                        Quitar logo
                      </Button>
                    </Group>
                  )}
                </Box>

                <Group justify="flex-end" mt="sm">
                  <Button variant="default" onClick={() => setOpened(false)}>
                    Cancelar
                  </Button>
                  <Button
                    color="amber"
                    loading={isSaving}
                    onClick={handleSave}
                    style={{ backgroundColor: "#D97706" }}
                  >
                    Guardar Datos Fiscales
                  </Button>
                </Group>
              </Stack>
            </Tabs.Panel>

            {/* Tab 2: Credenciales SUNAT */}
            <Tabs.Panel value="sunat">
              <Stack gap="xs">
                <Text size="sm" c="dimmed">
                  {isUpdatingFacturador
                    ? "Credenciales cargadas desde Haniafacs. Modifique solo lo que necesite actualizar."
                    : "La facturación se habilitará automáticamente cuando complete Usuario SOL, Clave SOL, Certificado Digital y su contraseña."}
                </Text>

                <TextInput
                  size="xs"
                  label="Usuario SOL SUNAT"
                  placeholder="Ej. MODDATOS o USUARIOSOL"
                  value={solUser}
                  onChange={(e) => setSolUser(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                />

                <PasswordInput
                  size="xs"
                  label="Contraseña SOL SUNAT"
                  placeholder="Clave SOL"
                  value={solPass}
                  onChange={(e) => setSolPass(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                />

                <FileInput
                  size="xs"
                  label="Certificado Digital Tributario (.pfx, .p12, .pem)"
                  placeholder={
                    hasExistingCert
                      ? `Cargado: ${certificatePath.split("/").pop() || "certificado"} (seleccionar solo para reemplazar)`
                      : "Seleccione su archivo de certificado"
                  }
                  description={
                    hasExistingCert && certificatePath
                      ? `Archivo actual en Haniafacs: ${certificatePath}`
                      : undefined
                  }
                  accept=".pfx,.p12,.pem"
                  value={certFile}
                  onChange={setCertFile}
                  clearable
                  disabled={isLoadingFacturadorConfig}
                />

                <PasswordInput
                  size="xs"
                  label="Contraseña del Certificado Digital"
                  placeholder="Contraseña del archivo de certificado"
                  value={certPass}
                  onChange={(e) => setCertPass(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                />

                <Divider
                  my="xs"
                  label="Credenciales API SUNAT GRE (Opcional - Guías en Producción)"
                  labelPosition="center"
                />

                <TextInput
                  size="xs"
                  label="Client ID (API SUNAT GRE)"
                  placeholder="ID de cliente generado en SUNAT Operaciones en Línea"
                  value={clientId}
                  onChange={(e) => setClientId(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                />

                <PasswordInput
                  size="xs"
                  label="Client Secret (API SUNAT GRE)"
                  placeholder="Clave secreta generada en SUNAT"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                />

                <Group justify="flex-end" mt="sm">
                  <Button variant="default" onClick={() => setOpened(false)}>
                    {isUpdatingFacturador ? "Cancelar" : "Hacerlo después"}
                  </Button>
                  <Button
                    color="amber"
                    loading={isEnablingHaniafacs}
                    disabled={isLoadingFacturadorConfig}
                    onClick={handleEnableFacturador}
                    style={{ backgroundColor: "#D97706" }}
                  >
                    Guardar Credenciales
                  </Button>
                </Group>
              </Stack>
            </Tabs.Panel>

            {/* Tab 3: Correos y Remitente */}
            <Tabs.Panel value="mail">
              <Stack gap="sm">
                <Text size="sm" c="dimmed">
                  Configure cómo y con qué nombre de remitente enviará los
                  comprobantes por correo esta empresa desde Haniafacs.
                </Text>

                <Switch
                  label="Activar notificaciones por correo electrónico"
                  checked={emailNotificationsActive}
                  onChange={(e) =>
                    setEmailNotificationsActive(e.currentTarget.checked)
                  }
                  disabled={isLoadingFacturadorConfig}
                />

                <Switch
                  label="Enviar comprobante automáticamente al correo del cliente"
                  checked={sendToClientEmail}
                  onChange={(e) =>
                    setSendToClientEmail(e.currentTarget.checked)
                  }
                  disabled={
                    isLoadingFacturadorConfig || !emailNotificationsActive
                  }
                />

                <TextInput
                  size="xs"
                  label="Nombre del Remitente"
                  placeholder="Ej. Facturación Mi Empresa S.A.C."
                  description="Nombre con el que aparecerán los correos enviados al cliente"
                  value={mailFromName}
                  onChange={(e) => setMailFromName(e.currentTarget.value.toUpperCase())}
                  disabled={isLoadingFacturadorConfig}
                />

                <TextInput
                  size="xs"
                  label="Correos de Copia de la Empresa (CC)"
                  placeholder="contabilidad@empresa.pe, gerencia@empresa.pe"
                  description="Lista de correos internos de la empresa que recibirán copia de cada factura/comprobante (separar con comas)"
                  value={companyCopyEmailsText}
                  onChange={(e) =>
                    setCompanyCopyEmailsText(e.currentTarget.value)
                  }
                  disabled={isLoadingFacturadorConfig}
                />

                <Group justify="flex-end" mt="sm">
                  <Button variant="default" onClick={() => setOpened(false)}>
                    Cancelar
                  </Button>
                  <Button
                    color="amber"
                    loading={isSavingSettings}
                    disabled={isLoadingFacturadorConfig}
                    onClick={handleSaveFacturadorSettings}
                    style={{ backgroundColor: "#D97706" }}
                  >
                    Guardar Correos y Remitente
                  </Button>
                </Group>
              </Stack>
            </Tabs.Panel>

            {/* Tab 4: Webhook */}
            <Tabs.Panel value="webhook">
              <Stack gap="sm">
                <Text size="sm" c="dimmed">
                  URL donde Haniafacs notifica en tiempo real los cambios de
                  estado ante SUNAT. Debe coincidir con la URL configurada en
                  Haniafacs.
                </Text>

                <TextInput
                  size="xs"
                  label="URL del Webhook"
                  placeholder="http://127.0.0.1:8080/api/webhooks/haniafacs"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                  rightSectionWidth={defaultWebhookUrl ? 120 : undefined}
                  rightSection={
                    defaultWebhookUrl ? (
                      <Button
                        size="compact-xs"
                        variant="light"
                        color="amber"
                        onClick={() => setWebhookUrl(defaultWebhookUrl)}
                      >
                        Usar URL Hania
                      </Button>
                    ) : undefined
                  }
                />

                <PasswordInput
                  size="xs"
                  label="Secreto del Webhook (HMAC)"
                  placeholder="Secreto compartido entre Hania y Haniafacs"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.currentTarget.value)}
                  disabled={isLoadingFacturadorConfig}
                />

                <Group justify="flex-end" mt="sm">
                  <Button variant="default" onClick={() => setOpened(false)}>
                    Cancelar
                  </Button>
                  <Button
                    color="amber"
                    loading={isSavingSettings}
                    disabled={isLoadingFacturadorConfig}
                    onClick={handleSaveFacturadorSettings}
                    style={{ backgroundColor: "#D97706" }}
                  >
                    Guardar Webhook
                  </Button>
                </Group>
              </Stack>
            </Tabs.Panel>
          </Tabs>
        )}
      </Modal>

      {/* Modal Confirmación de Eliminación Lógica */}
      <Modal
        opened={!!companyToDelete}
        onClose={() => setCompanyToDelete(null)}
        title="Confirmar Eliminación Lógica"
        centered
        size="sm"
      >
        <Box p="xs">
          <Text size="sm" mb="sm">
            ¿Está seguro de desactivar la empresa{" "}
            <b>{companyToDelete?.business_name}</b>?
          </Text>
          <Text size="xs" c="dimmed" mb="lg">
            La empresa será dada de baja del listado activo, pero todos los
            comprobantes emitidos y movimientos históricos se mantendrán
            almacenados de forma inmutable para SUNAT.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setCompanyToDelete(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={isDeleting}
              onClick={handleConfirmDelete}
            >
              Desactivar Empresa
            </Button>
          </Group>
        </Box>
      </Modal>

      {companyForEst && (
        <EstablishmentsModal
          opened={!!companyForEst}
          onClose={() => setCompanyForEst(null)}
          entityType="company"
          entityId={companyForEst.id}
          entityName={companyForEst.business_name}
        />
      )}
    </Box>
  );
};
