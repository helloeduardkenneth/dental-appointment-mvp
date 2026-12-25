import { describe, expect, it } from "vitest";
import { formatPhpCentavos } from "@/lib/money";

describe("formatPhpCentavos", () => {
  it("formats integer centavos as tabular PHP pesos", () => {
    expect(formatPhpCentavos(80000)).toBe("₱800");
    expect(formatPhpCentavos(150000)).toBe("₱1,500");
    expect(formatPhpCentavos(180000)).toBe("₱1,800");
    expect(formatPhpCentavos(200000)).toBe("₱2,000");
    expect(formatPhpCentavos(650000)).toBe("₱6,500");
  });

  it("rejects non-integer money", () => {
    expect(() => formatPhpCentavos(1500.5)).toThrow(/centavos/i);
  });
});
