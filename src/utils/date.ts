/**
 * Formatea una fecha en zona horaria local como YYYY-MM-DD
 * (evita el desfase a día siguiente que produce toISOString() en UTC después de las 19:00 hora Perú).
 */
export function formatLocalIsoDate(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysLocalIso(days: number, baseDate: Date = new Date()): string {
  const next = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + days,
  );
  return formatLocalIsoDate(next);
}
