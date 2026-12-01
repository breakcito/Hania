import { notifications, type NotificationData } from "@mantine/notifications";
import { playSunatSound, type SunatSoundEvent } from "./sounds";

/**
 * Extrae un mensaje en texto plano legible a partir de cualquier error,
 * evitando mostrar JSON crudo o estructuras técnicas al usuario.
 */
export function formatReadableError(
  raw: unknown,
  fallback = "Ocurrió un error al procesar la solicitud.",
): string {
  if (raw == null) return fallback;

  if (raw instanceof Error) {
    return formatReadableError(raw.message, fallback);
  }

  if (Array.isArray(raw)) {
    const parts = raw
      .map((item) => {
        if (item && typeof item === "object" && "msg" in item) {
          const loc = Array.isArray((item as any).loc)
            ? (item as any).loc
                .filter((p: unknown) => !["body", "query", "path"].includes(String(p)))
                .join(".")
            : "";
          const msg = String((item as any).msg || "").trim();
          return loc ? `${loc}: ${msg}` : msg;
        }
        return formatReadableError(item, "");
      })
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" | ") : fallback;
  }

  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    for (const key of ["detail", "message", "error", "msg", "description"]) {
      const val = obj[key];
      if (val && typeof val !== "boolean") {
        return formatReadableError(val, fallback);
      }
    }
    if (obj.errors) {
      return formatReadableError(obj.errors, fallback);
    }
    const vals = Object.values(obj)
      .map((v) => formatReadableError(v, ""))
      .filter(Boolean);
    return vals.length > 0 ? vals.join(" | ") : fallback;
  }

  const text = String(raw).trim();
  if (!text) return fallback;

  // Intentar parsear si toda la cadena es JSON
  if (
    (text.startsWith("{") && text.endsWith("}")) ||
    (text.startsWith("[") && text.endsWith("]"))
  ) {
    try {
      const parsed = JSON.parse(text);
      return formatReadableError(parsed, fallback);
    } catch {
      // No es JSON válido, continuar
    }
  }

  // Si hay un bloque JSON embebido al final del mensaje (ej. "Error (422): {\"message\": \"...\"}")
  const embeddedMatch = text.match(/(\{[\s\S]*\}|\[[\s\S]*\])$/);
  if (embeddedMatch) {
    try {
      const parsed = JSON.parse(embeddedMatch[1]);
      const extracted = formatReadableError(parsed, "");
      const prefix = text.slice(0, embeddedMatch.index).trim().replace(/:$/, "").trim();
      if (extracted) {
        return prefix && !prefix.toLowerCase().includes(extracted.toLowerCase())
          ? `${prefix}: ${extracted}`
          : extracted;
      }
    } catch {
      // Continuar con texto limpio
    }
  }

  return text;
}

/**
 * Calcula la duración de la notificación en milisegundos según la longitud del texto.
 */
export function calculateNotificationDuration(
  title?: React.ReactNode,
  message?: React.ReactNode,
): number {
  const titleLen = typeof title === "string" ? title.length : 0;
  const msgLen = typeof message === "string" ? message.length : 0;
  const totalChars = titleLen + msgLen;
  return Math.min(18000, Math.max(4500, 2800 + totalChars * 55));
}

/**
 * Instala un wrapper global en `notifications.show` para que TODAS las notificaciones
 * duren según la longitud de su texto y muestren errores legibles en texto plano.
 */
let isPatched = false;
export function setupSmartNotifications(): void {
  if (isPatched) return;
  isPatched = true;

  const originalShow = notifications.show.bind(notifications);
  (notifications as { show: typeof notifications.show }).show = (
    notification: NotificationData,
  ) => {
    const cleanMessage =
      typeof notification.message === "string"
        ? formatReadableError(notification.message, notification.message)
        : notification.message;

    const autoClose =
      notification.autoClose !== undefined
        ? notification.autoClose
        : calculateNotificationDuration(notification.title, cleanMessage);

    const color = String(notification.color || "").toLowerCase();
    let soundEvent: SunatSoundEvent = "info";
    if (color.includes("red") || color.includes("pink")) {
      soundEvent = "error";
    } else if (color.includes("orange") || color.includes("yellow") || color.includes("amber")) {
      soundEvent = "warning";
    } else if (color.includes("teal") || color.includes("green")) {
      soundEvent = "accepted";
    }
    playSunatSound(soundEvent);

    return originalShow({
      ...notification,
      message: cleanMessage,
      autoClose,
    });
  };
}
