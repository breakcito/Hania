import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Center,
  Group,
  Loader,
  Paper,
  PasswordInput,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  KeyRound,
  Mail,
  PlugZap,
  RefreshCw,
  Save,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

interface SystemSettingsPayload {
  facturador_api_key: string;
  webhook_url: string;
  webhook_secret: string;
  default_webhook_url: string;
  email_notifications_active: boolean;
  send_to_client_email: boolean;
  synced_companies_count?: number | null;
  sync_error?: string | null;
}

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = (user?.role || "").toUpperCase() === "ADMIN";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [facturadorApiKey, setFacturadorApiKey] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [defaultWebhookUrl, setDefaultWebhookUrl] = useState("");
  const [emailNotificationsActive, setEmailNotificationsActive] =
    useState(true);
  const [sendToClientEmail, setSendToClientEmail] = useState(true);

  const loadSettings = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<SystemSettingsPayload>("/settings");
      setFacturadorApiKey(data.facturador_api_key || "");
      setWebhookUrl(data.webhook_url || data.default_webhook_url || "");
      setWebhookSecret(data.webhook_secret || "");
      setDefaultWebhookUrl(data.default_webhook_url || "");
      setEmailNotificationsActive(
        data.email_notifications_active !== undefined
          ? Boolean(data.email_notifications_active)
          : true,
      );
      setSendToClientEmail(
        data.send_to_client_email !== undefined
          ? Boolean(data.send_to_client_email)
          : true,
      );
    } catch (err: unknown) {
      notifications.show({
        title: "Error al cargar configuración",
        message:
          err instanceof Error
            ? err.message
            : "No se pudo obtener la configuración global",
        color: "red",
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSettings]);

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        user?: { name?: string; email?: string };
      }>("/settings/test-connection", {
        method: "POST",
        body: JSON.stringify({ api_key: facturadorApiKey.trim() || null }),
      });

      if (res.ok) {
        const accountLabel = res.user?.email
          ? ` (Cuenta: ${res.user.email})`
          : "";
        notifications.show({
          title: "Conexión Exitosa",
          message: `${res.message}${accountLabel}`,
          color: "teal",
        });
      } else {
        notifications.show({
          title: "Conexión Fallida",
          message: res.message || "La API Key fue rechazada por Haniafacs",
          color: "red",
        });
      }
    } catch (err: unknown) {
      notifications.show({
        title: "Error al probar conexión",
        message:
          err instanceof Error
            ? err.message
            : "No se pudo validar la API Key con Haniafacs",
        color: "red",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<SystemSettingsPayload>("/settings", {
        method: "PUT",
        body: JSON.stringify({
          facturador_api_key: facturadorApiKey.trim(),
          webhook_url: webhookUrl.trim(),
          webhook_secret: webhookSecret.trim(),
          email_notifications_active: emailNotificationsActive,
          send_to_client_email: sendToClientEmail,
        }),
      });

      setFacturadorApiKey(res.facturador_api_key || "");
      setWebhookUrl(res.webhook_url || res.default_webhook_url || "");
      setWebhookSecret(res.webhook_secret || "");
      setDefaultWebhookUrl(res.default_webhook_url || "");
      setEmailNotificationsActive(Boolean(res.email_notifications_active));
      setSendToClientEmail(Boolean(res.send_to_client_email));

      if (res.sync_error) {
        notifications.show({
          title: "Guardado con advertencias de sincronización",
          message: `Parámetros guardados en Hania, pero hubo un detalle al propagar en Haniafacs (${res.synced_companies_count ?? 0} actualizadas): ${res.sync_error}`,
          color: "orange",
        });
      } else {
        notifications.show({
          title: "Configuración Aplicada",
          message: `Parámetros globales guardados y aplicados a ${res.synced_companies_count ?? 0} empresa(s) en Haniafacs.`,
          color: "teal",
        });
      }
    } catch (err: unknown) {
      notifications.show({
        title: "Error al guardar",
        message:
          err instanceof Error
            ? err.message
            : "No se pudo guardar la configuración global",
        color: "red",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <Box p="md">
        <Alert
          color="red"
          icon={<ShieldAlert size={18} />}
          title="Acceso Restringido"
        >
          Solo un usuario con rol <b>ADMIN</b> puede ver o modificar la
          configuración global del sistema.
        </Alert>
      </Box>
    );
  }

  return (
    <Box maw={820}>
      <Group justify="space-between" mb="lg" wrap="wrap" gap="xs">
        <div>
          <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
            Configuración Global del Sistema
          </Title>
          <Text size="sm" c="dimmed">
            Parámetros técnicos globales compartidos entre todas las empresas
            vinculadas a Haniafacs
          </Text>
        </div>

        <Button
          variant="default"
          leftSection={<RefreshCw size={15} />}
          loading={loading}
          onClick={() => void loadSettings()}
        >
          Recargar
        </Button>
      </Group>

      {loading ? (
        <Center p="xl">
          <Loader color="amber" />
        </Center>
      ) : (
        <Stack gap="md">
          {/* 1. API Key del Facturador */}
          <Paper
            withBorder
            p="lg"
            radius="md"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <Group gap="xs" mb="xs">
              <KeyRound size={18} color="#D97706" />
              <Title order={4} style={{ color: "#0F172A" }}>
                API Key del Facturador (Haniafacs)
              </Title>
            </Group>
            <Text size="xs" c="dimmed" mb="md">
              Se almacena en base de datos y reemplaza dinámicamente la variable
              de entorno sin reiniciar el servidor.
            </Text>

            <Group align="flex-end" gap="sm" wrap="wrap">
              <PasswordInput
                size="xs"
                label="API Key de Haniafacs"
                placeholder="haniafacs_live_..."
                value={facturadorApiKey}
                onChange={(e) => setFacturadorApiKey(e.currentTarget.value)}
                style={{ flex: 1, minWidth: 260 }}
              />
              <Button
                size="xs"
                variant="light"
                color="teal"
                leftSection={<PlugZap size={15} />}
                loading={testing}
                onClick={() => void handleTestConnection()}
              >
                Probar Conexión
              </Button>
            </Group>
          </Paper>

          {/* 2. Webhook Global */}
          <Paper
            withBorder
            p="lg"
            radius="md"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <Group gap="xs" mb="xs">
              <Webhook size={18} color="#D97706" />
              <Title order={4} style={{ color: "#0F172A" }}>
                Webhook Global (Todas las Empresas)
              </Title>
            </Group>
            <Text size="xs" c="dimmed" mb="md">
              Al guardar, esta URL y secreto se propagarán a todas las empresas
              registradas en Haniafacs y se aplicarán automáticamente a las
              nuevas.
            </Text>

            <Stack gap="sm">
              <TextInput
                size="xs"
                label="URL del Webhook"
                placeholder="http://127.0.0.1:8080/api/webhooks/haniafacs"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.currentTarget.value)}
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
                label="Clave / Secreto del Webhook (HMAC)"
                placeholder="Secreto compartido entre Hania y Haniafacs"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.currentTarget.value)}
              />
            </Stack>
          </Paper>

          {/* 3. Notificaciones por Correo */}
          <Paper
            withBorder
            p="lg"
            radius="md"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <Group gap="xs" mb="xs">
              <Mail size={18} color="#D97706" />
              <Title order={4} style={{ color: "#0F172A" }}>
                Notificaciones por Correo (Todas las Empresas)
              </Title>
            </Group>
            <Text size="xs" c="dimmed" mb="md">
              Control global de envío automático de comprobantes por correo en
              Haniafacs para todas las empresas.
            </Text>

            <Stack gap="sm">
              <Switch
                label="Activar notificaciones por correo electrónico"
                description="Habilita o deshabilita el envío de correos para todas las empresas en Haniafacs"
                checked={emailNotificationsActive}
                onChange={(e) =>
                  setEmailNotificationsActive(e.currentTarget.checked)
                }
              />

              <Switch
                label="Enviar comprobante automáticamente al correo del cliente"
                description="Envía el PDF/XML al correo del receptor cuando el comprobante es aceptado"
                checked={sendToClientEmail}
                onChange={(e) => setSendToClientEmail(e.currentTarget.checked)}
                disabled={!emailNotificationsActive}
              />
            </Stack>
          </Paper>

          <Group justify="flex-end">
            <Button
              size="md"
              color="amber"
              leftSection={<Save size={16} />}
              loading={saving}
              onClick={() => void handleSave()}
              style={{ backgroundColor: "#D97706" }}
            >
              Guardar y Aplicar a Todas las Empresas
            </Button>
          </Group>
        </Stack>
      )}
    </Box>
  );
};
