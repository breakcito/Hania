/**
 * Formatea un número para presentación/impresión (separador de miles `,` y decimal `.`).
 * - No usar en cálculos ni como valor de inputs controlados.
 * - Maneja null/undefined/NaN/Infinity/-0 de forma segura.
 *
 * Ejemplos:
 * - formatNumber(1234.5)       -> "1,234.50"
 * - formatNumber(1234.5678, 2) -> "1,234.57"
 * - formatNumber(1101.8, 0)    -> "1,102"
 * - formatNumber(3.148, 3, 3)  -> "3.148"
 * - formatNumber(12.3456, 6)   -> "12.3456"
 */
export function formatNumber(
  value: number | string | null | undefined,
  maxDecimals: number = 2,
  minDecimals?: number,
): string {
  const safeMax = Math.max(0, Math.min(20, Math.floor(maxDecimals)));
  const safeMin =
    minDecimals !== undefined
      ? Math.max(0, Math.min(safeMax, Math.floor(minDecimals)))
      : Math.min(2, safeMax);

  const parsed =
    typeof value === "string"
      ? parseFloat(value.replace(/,/g, "").trim())
      : Number(value);

  const normalized =
    !Number.isFinite(parsed) || Math.abs(parsed) < 1e-12 ? 0 : parsed;

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: safeMin,
    maximumFractionDigits: safeMax,
  }).format(normalized);
}
