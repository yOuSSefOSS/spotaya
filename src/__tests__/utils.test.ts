import { describe, expect, it } from "vitest";
import { fmt } from "@/i18n";
import { switchLocalePath } from "@/i18n/config";
import { signAdminToken, verifyAdminPassword, verifyAdminToken } from "@/lib/admin-auth";
import { escapeCsvCell, toCsv } from "@/lib/csv";
import { formatMoney, normalizeEgyptianMobile } from "@/lib/format";

describe("format & phone utilities", () => {
  it("normalizes Egyptian mobile formats including +20, 0020, and Arabic-Indic numerals", () => {
    expect(normalizeEgyptianMobile("01012345678")).toBe("01012345678");
    expect(normalizeEgyptianMobile("+20 111 222 3333")).toBe("01112223333");
    expect(normalizeEgyptianMobile("00201234567890")).toBe("01234567890");
    expect(normalizeEgyptianMobile("1555555555")).toBe("01555555555");
    expect(normalizeEgyptianMobile("٠١٠٩٨٧٦٥٤٣٢")).toBe("01098765432");
    expect(normalizeEgyptianMobile("01312345678")).toBeNull();
    expect(normalizeEgyptianMobile("12345")).toBeNull();
  });

  it("formats EGP money cleanly for EN and AR", () => {
    expect(formatMoney(2150, "en")).toBe("EGP 2,150");
    expect(formatMoney(2150, "ar")).toBe("2,150 ج.م");
  });
});

describe("CSV formula-injection & RFC4180 escaping", () => {
  it("prefixes spreadsheet formula triggers and quotes commas/newlines", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+201012345678")).toBe("'+201012345678");
    expect(escapeCsvCell('Maadi, "Cairo"')).toBe('"Maadi, ""Cairo"""');
    const csv = toCsv(["Order", "Note"], [["SPT-1", "=HYPERLINK()"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=HYPERLINK()");
  });
});

describe("admin auth signing & i18n helpers", () => {
  it("signs, verifies, and rejects tampered or expired admin tokens", () => {
    const valid = signAdminToken(Date.now() + 60_000);
    expect(verifyAdminToken(valid)).toBe(true);
    expect(verifyAdminToken(`${valid}x`)).toBe(false);

    const expired = signAdminToken(Date.now() - 1_000);
    expect(verifyAdminToken(expired)).toBe(false);

    expect(verifyAdminPassword("spotaya-admin")).toBe(true);
    expect(verifyAdminPassword("wrong-pass")).toBe(false);
  });

  it("switches locale path cleanly and interpolates template strings", () => {
    expect(switchLocalePath("/en/shop", "ar")).toBe("/ar/shop");
    expect(switchLocalePath("/ar/bundles/squad-trunk-kit", "en")).toBe("/en/bundles/squad-trunk-kit");
    expect(switchLocalePath("/", "ar")).toBe("/ar");
    expect(fmt("Spend over {threshold}, get {percent}%", { threshold: "EGP 700", percent: 10 })).toBe(
      "Spend over EGP 700, get 10%",
    );
  });
});
