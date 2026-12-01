import { notifications } from "@mantine/notifications";
import { playSunatSound } from "./sounds";

export interface RucStatusCheck {
  hasWarning: boolean;
  warningText: string;
}

/**
 * Verifica el estado (ACTIVO) y condición (HABIDO) devueltos por SUNAT para un RUC.
 * Si no está ACTIVO o no está HABIDO, muestra una advertencia visible y sonora.
 */
export function warnIfRucNotActiveOrHabido(
  rucData: Record<string, any> | null | undefined,
  rucNumber?: string,
): RucStatusCheck {
  if (!rucData) return { hasWarning: false, warningText: "" };

  const estado = String(rucData.estado || "").trim().toUpperCase();
  const condicion = String(rucData.condicion || "").trim().toUpperCase();

  const issues: string[] = [];
  if (estado && estado !== "ACTIVO") {
    issues.push(`Estado: ${estado}`);
  }
  if (condicion && condicion !== "HABIDO") {
    issues.push(`Condición: ${condicion}`);
  }

  if (issues.length === 0) {
    return { hasWarning: false, warningText: "" };
  }

  const label = rucData.razon_social || rucNumber || "El contribuyente";
  const warningText = `${label} presenta observaciones en SUNAT (${issues.join(" / ")}). Verifique antes de emitir.`;

  playSunatSound("warning");
  notifications.show({
    title: "Advertencia SUNAT: Contribuyente No Habilitado / No Habido",
    message: warningText,
    color: "orange",
  });

  return { hasWarning: true, warningText };
}
