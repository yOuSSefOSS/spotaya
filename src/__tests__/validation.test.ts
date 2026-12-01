import { describe, expect, it } from "vitest";
import { SAFE_UPLOAD_FILENAME } from "@/lib/uploads";
import {
  bundleInputSchema,
  bundlePatchSchema,
  manualOrderSchema,
  productInputSchema,
  productPatchSchema,
  promoInputSchema,
  promoPatchSchema,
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

    expect(
      promoPatchSchema.safeParse({
        type: "percent",
        value: 150,
      }).success,
    ).toBe(false);

    expect(
      promoPatchSchema.safeParse({
        startsAt: "2026-12-31T00:00:00Z",
        endsAt: "2026-12-01T00:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("strictly validates upload filenames against path traversal and allows -thumb.webp", () => {
    expect(SAFE_UPLOAD_FILENAME.test("1795998761490-ff89278a7b04.webp")).toBe(true);
    expect(SAFE_UPLOAD_FILENAME.test("1795998761490-ff89278a7b04-thumb.webp")).toBe(true);
    expect(SAFE_UPLOAD_FILENAME.test("../package.json")).toBe(false);
    expect(SAFE_UPLOAD_FILENAME.test("foo/bar.webp")).toBe(false);
    expect(SAFE_UPLOAD_FILENAME.test("123-abc.svg")).toBe(false);
  });

  it("validates galleryUrls, pixel IDs, and manualOrderSchema strictly", () => {
    expect(
      productInputSchema.safeParse({
        slug: "test-chair",
        name: "Test Chair",
        category: "chairs",
        price: 500,
        galleryUrls: ["/api/uploads/123-abcdef.webp", "https://example.supabase.co/storage/v1/object/public/x.webp"],
      }).success,
    ).toBe(true);

    expect(
      productPatchSchema.safeParse({
        galleryUrls: ["javascript:alert(1)"],
      }).success,
    ).toBe(false);

    expect(
      storeSettingsSchema.safeParse({
        whatsappNumber: "201000000000",
        instapayHandle: "spotaya@instapay",
        instapayAccountName: "spotaya",
        instagramUrl: "",
        tiktokUrl: "",
        autoDiscountThreshold: 700,
        autoDiscountPercent: 10,
        codDirectMax: 850,
        activeSeason: "winter",
        announcementEn: "",
        announcementAr: "",
        returnWindowDays: 14,
        freeGameEnabled: true,
        trunkOrganizerEnabled: true,
        metaPixelId: "1234567890",
        tiktokPixelId: "CABCDEF123",
        gaMeasurementId: "G-1234ABCD",
      }).success,
    ).toBe(true);

    expect(
      storeSettingsSchema.safeParse({
        whatsappNumber: "201000000000",
        instapayHandle: "spotaya@instapay",
        instapayAccountName: "spotaya",
        instagramUrl: "",
        tiktokUrl: "",
        autoDiscountThreshold: 700,
        autoDiscountPercent: 10,
        codDirectMax: 850,
        activeSeason: "winter",
        announcementEn: "",
        announcementAr: "",
        returnWindowDays: 14,
        freeGameEnabled: true,
        trunkOrganizerEnabled: true,
        metaPixelId: "123');alert(1)//",
      }).success,
    ).toBe(false);

    expect(
      manualOrderSchema.safeParse({
        items: [{ key: "p:1:1", kind: "product", productId: 1, variantId: 1, quantity: 1 }],
        customerName: "Test Buyer",
        phone: "01012345678",
        governorateCode: "CAI",
        city: "Maadi",
        address: "12 Road 9, Maadi",
        paymentMethod: "cod",
        locale: "ar",
        source: "instagram",
        markConfirmed: true,
      }).success,
    ).toBe(true);

    expect(
      manualOrderSchema.safeParse({
        items: [{ key: "p:1:1", kind: "product", productId: 1, variantId: 1, quantity: 1 }],
        customerName: "Test Buyer",
        phone: "01012345678",
        governorateCode: "CAI",
        city: "Maadi",
        address: "12 Road 9, Maadi",
        paymentMethod: "cod",
        locale: "ar",
        source: "invalid_channel",
      }).success,
    ).toBe(false);
  });
});
