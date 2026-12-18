import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActionIcon,
  Alert,
  Autocomplete,
  Badge,
  Box,
  Button,
  Center,
  Code,
  CopyButton,
  Divider,
  Drawer,
  Grid,
  Group,
  Loader,
  Pagination,
  Paper,
  ScrollArea,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  RefreshCw,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";

export interface InternLogEntry {
  id?: string | number;
  timestamp?: string;
  created_at?: string;
  level?: string;
  channel?: string;
  event?: string;
  message?: string;
  document_number?: string | null;
  status_code?: number | null;
  duration_ms?: number | null;
  context?: Record<string, unknown> | unknown[] | string | null;
  [key: string]: unknown;
}

interface InternLogsApiResponse {
  items?: InternLogEntry[];
  logs?: InternLogEntry[];
  data?: InternLogEntry[];
  total?: number;
  count?: number;
  channels?: unknown[];
}

interface InternLogDatesResponse {
  dates?: unknown[];
  items?: unknown[];
}

const LEVEL_COLORS: Record<string, string> = {
  error: "red",
  warning: "orange",
  warn: "orange",
  info: "blue",
  debug: "gray",
};

function getStatusCodeColor(code?: number | null): string {
  if (code == null) return "gray";
  if (code >= 500) return "red";
  if (code >= 400) return "orange";
  if (code >= 300) return "cyan";
  if (code >= 200) return "teal";
  return "gray";
}

function formatTimestamp(raw?: string): string {
  if (!raw) return "-";

  // Cambiamos el espacio por "T" para evitar que Safari devuelva Invalid Date
  const date = new Date(raw.replace(" ", "T"));
  if (isNaN(date.getTime())) return "-";

  const pad = (n: number) => String(n).padStart(2, "0");

  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = String(date.getFullYear()).slice(-2);

  return `${hours}:${minutes}:${seconds} ${day}/${month}/${year}`;
}
function formatContextJson(ctx: unknown): string {
  if (ctx === null || ctx === undefined) return "{}";
  if (typeof ctx === "string") {
    try {
      return JSON.stringify(JSON.parse(ctx), null, 2);
    } catch {
      return ctx;
    }
  }
  try {
    return JSON.stringify(ctx, null, 2);
  } catch {
    return String(ctx);
  }
}

export const InternLogsPage: React.FC = () => {
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [logs, setLogs] = useState<InternLogEntry[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & pagination
  const [date, setDate] = useState<string | null>(null);
  const [level, setLevel] = useState<string | null>(null);
  const [channel, setChannel] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [limit, setLimit] = useState<number>(50);
  const [offset, setOffset] = useState<number>(0);

  // Controls
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [selectedLog, setSelectedLog] = useState<InternLogEntry | null>(null);
  const [observedChannels, setObservedChannels] = useState<string[]>([]);

  const loadSeqRef = useRef(0);

  const loadDates = useCallback(async () => {
    try {
      const res = await apiRequest<unknown[] | InternLogDatesResponse>(
        "/intern-logs/dates",
      );
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.dates)
          ? res.dates
          : Array.isArray(res?.items)
            ? res.items
            : [];
      const cleanDates = list.map((d: unknown) => String(d)).filter(Boolean);
      setAvailableDates(cleanDates);
    } catch {
      setAvailableDates([]);
    }
  }, []);

  const loadLogs = useCallback(
    async (silent = false) => {
      const seq = ++loadSeqRef.current;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const q = new URLSearchParams();
        if (date) q.set("date", date);
        if (level) q.set("level", level);
        if (channel.trim()) q.set("channel", channel.trim());
        if (documentNumber.trim()) {
          q.set("document_number", documentNumber.trim());
        }
        if (search.trim()) q.set("search", search.trim());
        q.set("limit", String(limit));
        q.set("offset", String(offset));

        const res = await apiRequest<InternLogEntry[] | InternLogsApiResponse>(
          `/intern-logs?${q.toString()}`,
        );
        if (seq !== loadSeqRef.current) return;

        const items: InternLogEntry[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.items)
            ? res.items
            : Array.isArray(res?.logs)
              ? res.logs
              : Array.isArray(res?.data)
                ? res.data
                : [];
        const totalCount =
          !Array.isArray(res) && typeof res?.total === "number"
            ? res.total
            : !Array.isArray(res) && typeof res?.count === "number"
              ? res.count
              : items.length;

        setLogs(items);
        setTotal(totalCount);

        const apiChannels =
          !Array.isArray(res) && Array.isArray(res?.channels)
            ? res.channels.map((c: unknown) => String(c)).filter(Boolean)
            : [];
        const itemChannels = items
          .map((item) => item.channel)
          .filter((c): c is string => Boolean(c));
        setObservedChannels((prev) =>
          Array.from(
            new Set([...prev, ...apiChannels, ...itemChannels]),
          ).sort(),
        );
      } catch (err: unknown) {
        if (seq !== loadSeqRef.current) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los logs internos",
        );
        if (!silent) setLogs([]);
      } finally {
        if (seq === loadSeqRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [date, level, channel, documentNumber, search, limit, offset],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDates();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDates]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void loadLogs(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [autoRefresh, loadLogs]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (offset !== 0) {
      setOffset(0);
    } else {
      void loadLogs(false);
    }
  };

  const handleClearFilters = () => {
    setDate(null);
    setLevel(null);
    setChannel("");
    setDocumentNumber("");
    setSearch("");
    setOffset(0);
  };

  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const channelSuggestions = useMemo(() => {
    const defaults = ["haniafacs", "sunat", "webhook", "sync", "api", "auth"];
    return Array.from(new Set([...observedChannels, ...defaults])).sort();
  }, [observedChannels]);

  return (
    <Box>
      <Group justify="space-between" mb="lg" wrap="wrap" gap="sm">
        <Group gap="xs">
          <Terminal size={22} color="#0F172A" />
          <div>
            <Title order={2} style={{ color: "#0F172A", fontWeight: 700 }}>
              Logs Internos del Sistema
            </Title>
            <Text size="xs" c="dimmed">
              Auditoría técnica de eventos, integraciones y respuestas SUNAT
              (solo administradores)
            </Text>
          </div>
        </Group>

        <Group gap="md" wrap="wrap">
          <Switch
            label="Auto-actualizar (5s)"
            size="xs"
            color="teal"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.currentTarget.checked)}
          />
          <Button
            variant="default"
            size="xs"
            leftSection={<RefreshCw size={14} />}
            loading={loading}
            onClick={() => {
              void loadDates();
              void loadLogs(false);
            }}
          >
            Actualizar
          </Button>
        </Group>
      </Group>

      {/* Filtros */}
      <Paper
        withBorder
        p="md"
        radius="md"
        mb="md"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        <form onSubmit={handleFilterSubmit}>
          <Grid align="flex-end" gap="xs">
            <Grid.Col span={{ base: 12, sm: 6, md: 3, lg: 2 }}>
              <Select
                label="Fecha"
                size="xs"
                placeholder="Todas las fechas"
                clearable
                searchable
                value={date}
                onChange={(val) => {
                  setDate(val);
                  setOffset(0);
                }}
                data={availableDates.map((d) => ({ value: d, label: d }))}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 6, md: 3, lg: 2 }}>
              <Select
                label="Nivel"
                size="xs"
                placeholder="Todos"
                clearable
                value={level}
                onChange={(val) => {
                  setLevel(val);
                  setOffset(0);
                }}
                data={[
                  { value: "info", label: "INFO" },
                  { value: "warning", label: "WARNING" },
                  { value: "error", label: "ERROR" },
                  { value: "debug", label: "DEBUG" },
                ]}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 6, md: 3, lg: 2 }}>
              <Autocomplete
                label="Canal"
                size="xs"
                placeholder="Ej. haniafacs"
                data={channelSuggestions}
                value={channel}
                onChange={(val) => {
                  setChannel(val);
                  setOffset(0);
                }}
                rightSection={
                  channel ? (
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      color="gray"
                      onClick={() => {
                        setChannel("");
                        setOffset(0);
                      }}
                    >
                      <X size={12} />
                    </ActionIcon>
                  ) : null
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 3, lg: 2 }}>
              <TextInput
                label="Comprobante"
                size="xs"
                placeholder="Ej. F001-00000012"
                value={documentNumber}
                onChange={(e) => {
                  setDocumentNumber(e.currentTarget.value.toUpperCase());
                  setOffset(0);
                }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 8, md: 9, lg: 2 }}>
              <TextInput
                label="Buscar"
                size="xs"
                placeholder="Evento, mensaje o texto..."
                leftSection={<Search size={13} />}
                value={search}
                onChange={(e) => {
                  setSearch(e.currentTarget.value);
                  setOffset(0);
                }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4, md: 3, lg: 2 }}>
              <Group gap={6} wrap="nowrap">
                <Button type="submit" size="xs" fullWidth>
                  Filtrar
                </Button>
                <Tooltip label="Limpiar filtros">
                  <ActionIcon
                    variant="default"
                    size="sm"
                    onClick={handleClearFilters}
                    aria-label="Limpiar filtros"
                  >
                    <X size={14} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Grid.Col>
          </Grid>
        </form>
      </Paper>

      {errorMsg && (
        <Alert
          color="red"
          icon={<AlertTriangle size={16} />}
          title="Error al consultar logs"
          mb="md"
        >
          {errorMsg}
        </Alert>
      )}

      {/* Tabla */}
      <Paper
        withBorder
        radius="md"
        style={{ backgroundColor: "#FFFFFF", overflow: "hidden" }}
      >
        {loading ? (
          <Center p="xl">
            <Loader color="amber" />
          </Center>
        ) : logs.length === 0 ? (
          <Center p="xl">
            <Box ta="center">
              <Terminal size={42} color="#94A3B8" />
              <Text c="dimmed" mt="sm" size="sm">
                No se encontraron registros de log para los filtros aplicados
              </Text>
            </Box>
          </Center>
        ) : (
          <Table.ScrollContainer minWidth={920}>
            <Table verticalSpacing="xs" striped highlightOnHover>
              <Table.Thead>
                <Table.Tr style={{ backgroundColor: "#F8FAFC" }}>
                  <Table.Th style={{ width: 170 }}>Timestamp</Table.Th>
                  <Table.Th style={{ width: 95 }}>Nivel</Table.Th>
                  <Table.Th style={{ width: 120 }}>Canal</Table.Th>
                  <Table.Th>Evento / Mensaje</Table.Th>
                  <Table.Th style={{ width: 145 }}>Comprobante</Table.Th>
                  <Table.Th style={{ width: 85 }}>Status</Table.Th>
                  <Table.Th style={{ width: 95 }}>Duración</Table.Th>
                  <Table.Th style={{ width: 70, textAlign: "center" }}>
                    Detalle
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {logs.map((log, idx) => {
                  const lvl = String(log.level || "info").toLowerCase();
                  const levelColor = LEVEL_COLORS[lvl] || "gray";
                  const ts = formatTimestamp(log.timestamp || log.created_at);
                  const eventText = [log.event, log.message]
                    .filter(Boolean)
                    .join(" — ");

                  return (
                    <Table.Tr
                      key={log.id ?? `${ts}-${idx}`}
                      style={{ cursor: "pointer" }}
                      onClick={() => setSelectedLog(log)}
                    >
                      <Table.Td>
                        <Text
                          size="xs"
                          style={{
                            fontFamily: "monospace",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {ts}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge size="xs" color={levelColor} variant="light">
                          {lvl.toUpperCase()}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        {log.channel ? (
                          <Badge size="xs" color="indigo" variant="outline">
                            {log.channel}
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed">
                            -
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" lineClamp={2} maw={380}>
                          {eventText || "-"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Text
                          size="xs"
                          fw={log.document_number ? 600 : 400}
                          c={log.document_number ? "dark.8" : "dimmed"}
                          style={{ fontFamily: "monospace" }}
                        >
                          {log.document_number || "-"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {log.status_code != null ? (
                          <Badge
                            size="xs"
                            color={getStatusCodeColor(log.status_code)}
                            variant="filled"
                          >
                            {log.status_code}
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed">
                            -
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Text
                          size="xs"
                          c="dimmed"
                          style={{ fontFamily: "monospace" }}
                        >
                          {log.duration_ms != null
                            ? `${log.duration_ms} ms`
                            : "-"}
                        </Text>
                      </Table.Td>
                      <Table.Td
                        style={{ textAlign: "center" }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Tooltip label="Inspeccionar contexto">
                          <ActionIcon
                            size="sm"
                            variant="light"
                            color="blue"
                            onClick={() => setSelectedLog(log)}
                          >
                            <Eye size={14} />
                          </ActionIcon>
                        </Tooltip>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}

        {/* Paginación */}
        <Group
          justify="space-between"
          p="sm"
          style={{ borderTop: "1px solid #E2E8F0", backgroundColor: "#F8FAFC" }}
          wrap="wrap"
          gap="xs"
        >
          <Group gap="xs">
            <Text size="xs" c="dimmed">
              Mostrando {logs.length} de {total} registros
            </Text>
            <Select
              size="xs"
              w={85}
              value={String(limit)}
              onChange={(val) => {
                setLimit(Number(val) || 50);
                setOffset(0);
              }}
              data={[
                { value: "25", label: "25" },
                { value: "50", label: "50" },
                { value: "100", label: "100" },
              ]}
              allowDeselect={false}
            />
          </Group>
          <Pagination
            size="xs"
            value={currentPage}
            total={totalPages}
            onChange={(page) => setOffset((page - 1) * limit)}
          />
        </Group>
      </Paper>

      {/* Drawer de Inspección de Contexto */}
      <Drawer
        opened={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title={
          <Group gap="xs">
            <Terminal size={18} />
            <Text fw={700} size="sm">
              Detalle de Log Interno
            </Text>
          </Group>
        }
        position="right"
        size="lg"
      >
        {selectedLog && (
          <Stack gap="sm">
            <Group gap="xs" wrap="wrap">
              <Badge
                color={
                  LEVEL_COLORS[
                    String(selectedLog.level || "info").toLowerCase()
                  ] || "gray"
                }
              >
                {String(selectedLog.level || "info").toUpperCase()}
              </Badge>
              {selectedLog.channel && (
                <Badge color="indigo" variant="outline">
                  {selectedLog.channel}
                </Badge>
              )}
              {selectedLog.status_code != null && (
                <Badge color={getStatusCodeColor(selectedLog.status_code)}>
                  HTTP {selectedLog.status_code}
                </Badge>
              )}
              {selectedLog.duration_ms != null && (
                <Badge color="gray" variant="light">
                  {selectedLog.duration_ms} ms
                </Badge>
              )}
            </Group>

            <Paper withBorder p="xs" radius="sm" bg="#F8FAFC">
              <Grid gap="xs">
                <Grid.Col span={6}>
                  <Text size="11px" c="dimmed">
                    Timestamp
                  </Text>
                  <Text size="xs" fw={600} style={{ fontFamily: "monospace" }}>
                    {formatTimestamp(
                      selectedLog.timestamp || selectedLog.created_at,
                    )}
                  </Text>
                </Grid.Col>
                <Grid.Col span={6}>
                  <Text size="11px" c="dimmed">
                    Comprobante
                  </Text>
                  <Text size="xs" fw={600} style={{ fontFamily: "monospace" }}>
                    {selectedLog.document_number || "-"}
                  </Text>
                </Grid.Col>
                <Grid.Col span={12}>
                  <Text size="11px" c="dimmed">
                    Evento
                  </Text>
                  <Text size="xs" fw={600}>
                    {selectedLog.event || "-"}
                  </Text>
                </Grid.Col>
                <Grid.Col span={12}>
                  <Text size="11px" c="dimmed">
                    Mensaje
                  </Text>
                  <Text size="xs">{selectedLog.message || "-"}</Text>
                </Grid.Col>
              </Grid>
            </Paper>

            <Divider label="Contexto JSON & Metadatos" labelPosition="left" />

            <Group justify="flex-end">
              <CopyButton
                value={formatContextJson(selectedLog.context ?? selectedLog)}
              >
                {({ copied, copy }) => (
                  <Button
                    size="compact-xs"
                    variant="light"
                    color={copied ? "teal" : "gray"}
                    leftSection={
                      copied ? <Check size={12} /> : <Copy size={12} />
                    }
                    onClick={copy}
                  >
                    {copied ? "Copiado" : "Copiar JSON"}
                  </Button>
                )}
              </CopyButton>
            </Group>

            <ScrollArea h={420} offsetScrollbars>
              <Code block>{formatContextJson(selectedLog.context ?? {})}</Code>
            </ScrollArea>
          </Stack>
        )}
      </Drawer>
    </Box>
  );
};
