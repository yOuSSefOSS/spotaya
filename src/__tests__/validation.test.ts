import { describe, expect, it } from "vitest";
import { SAFE_UPLOAD_FILENAME } from "@/lib/uploads";
import {
  bundleInputSchema,
  bundlePatchSchema,
  productPatchSchema,
  promoInputSchema,
  storeSettingsSchema,
  variantPatchSchema,
} from "@/lib/validation";

describe("admin PATCH schemas never inject defaults that clobber omitted columns", () => {
  it("variantPatchSchema leaves pattern, active, and sortOrder undefined when only stock is sent", () => {
    const parsed = variantPatchSchema.parse({ stock: 12 });
    expect(parsed).toEqual({ stock: 12 });
    expect("pattern" in parsed).toBe(false);
    expect("active" in parsed).toBe(false);
    expect("sortOrder" in parsed).toBe(false);
  });

  it("bundlePatchSchema leaves unlocksTrunkOrganizer, taglines, and active undefined when omitted", () => {
    const parsed = bundlePatchSchema.parse({ price: 2200 });
    expect(parsed).toEqual({ price: 2200 });
    expect("unlocksTrunkOrganizer" in parsed).toBe(false);
    expect("taglineEn" in parsed).toBe(false);
    expect("active" in parsed).toBe(false);
  });

  it("productPatchSchema leaves returnable, specs, seasons, and active undefined when omitted", () => {
    const parsed = productPatchSchema.parse({ price: 500, imageUrl: "" });
    expect(parsed).toEqual({ price: 500, imageUrl: null });
    expect("returnable" in parsed).toBe(false);
    expect("seasons" in parsed).toBe(false);
    expect("active" in parsed).toBe(false);
  });

  it("rejects duplicate slot keys in bundles", () => {
    const res = bundleInputSchema.safeParse({
      slug: "dup-slot-bundle",
      name: "Dup Slot Bundle",
      price: 1000,
      slots: [
        { key: "slot-1", labelEn: "Chair 1", productIds: [1] },
        { key: "slot-1", labelEn: "Chair 2", productIds: [1] },
      ],
    });
    expect(res.success).toBe(false);
  });
});

describe("URL, date, and upload filename safety", () => {
  it("rejects javascript: URLs in settings and imageUrl", () => {
    const baseSettings = {
      whatsappNumber: "201000000000",
      instapayHandle: "spotaya@instapay",
      instapayAccountName: "spotaya",
      instagramUrl: "https://instagram.com/spotaya",
      tiktokUrl: "https://tiktok.com/@spotaya",
      autoDiscountThreshold: 700,
      autoDiscountPercent: 10,
      codDirectMax: 700,
      activeSeason: "winter" as const,
      announcementEn: "Hi",
      announcementAr: "أهلاً",
      returnWindowDays: 14,
      freeGameEnabled: true,
      trunkOrganizerEnabled: true,
    };

    expect(storeSettingsSchema.safeParse(baseSettings).success).toBe(true);
    expect(
      storeSettingsSchema.safeParse({ ...baseSettings, instagramUrl: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(
      storeSettingsSchema.safeParse({ ...baseSettings, tiktokUrl: "data:text/html,<script>" }).success,
    ).toBe(false);
    expect(productPatchSchema.safeParse({ imageUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(productPatchSchema.safeParse({ imageUrl: "//evil.com/x.png" }).success).toBe(false);
    expect(productPatchSchema.safeParse({ imageUrl: "/api/uploads/123-abcdef.webp" }).success).toBe(true);
  });

  it("rejects invalid promo date strings and inverted date ranges", () => {
    expect(
      promoInputSchema.safeParse({
        code: "BADDATE",
        type: "fixed",
        value: 50,
        endsAt: "not-a-date",
      }).success,
    ).toBe(false);

    expect(
      promoInputSchema.safeParse({
        code: "INVERTED",
        type: "fixed",
        value: 50,
        startsAt: "2026-12-31T00:00:00Z",
        endsAt: "2026-12-01T00:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("strictly validates upload filenames against path traversal", () => {
    expect(SAFE_UPLOAD_FILENAME.test("1795998761490-ff89278a7b04.webp")).toBe(true);
    expect(SAFE_UPLOAD_FILENAME.test("../package.json")).toBe(false);
    expect(SAFE_UPLOAD_FILENAME.test("foo/bar.webp")).toBe(false);
    expect(SAFE_UPLOAD_FILENAME.test("123-abc.svg")).toBe(false);
  });
});
