export function formatPhpCentavos(priceCentavos: number): string {
  if (!Number.isInteger(priceCentavos)) {
    throw new Error("Price must be an integer number of centavos.");
  }

  const sign = priceCentavos < 0 ? "-" : "";
  const absolute = Math.abs(priceCentavos);
  const pesos = Math.trunc(absolute / 100);
  const remainder = absolute % 100;
  const whole = pesos.toLocaleString("en-US");
  if (remainder === 0) {
    return `${sign}₱${whole}`;
  }
  return `${sign}₱${whole}.${String(remainder).padStart(2, "0")}`;
}

export function formatPhpInvoiceAmount(priceCentavos: number): string {
  if (!Number.isInteger(priceCentavos)) {
    throw new Error("Price must be an integer number of centavos.");
  }

  const sign = priceCentavos < 0 ? "-" : "";
  const absolute = Math.abs(priceCentavos);
  const pesos = Math.trunc(absolute / 100);
  const remainder = absolute % 100;
  return `${sign}₱${pesos.toLocaleString("en-US")}.${String(remainder).padStart(2, "0")}`;
}

export function formatPaymentMethod(
  method: "CASH" | "CARD" | "GCASH" | "BANK_TRANSFER"
): string {
  switch (method) {
    case "CASH":
      return "Cash";
    case "CARD":
      return "Card";
    case "GCASH":
      return "GCash";
    case "BANK_TRANSFER":
      return "Bank Transfer";
  }
}
