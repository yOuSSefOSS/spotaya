import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeBundleKey, makeProductKey } from "@/components/CartProvider";
import ar from "@/i18n/dictionaries/ar";
import en from "@/i18n/dictionaries/en";

describe("cart UX keys, bilingual Buy Now copy, and shopping cart icon integrity", () => {
  it("provides authentic Egyptian Arabic and English Buy Now + Add to Cart copy", () => {
    expect(en.common.addToCart).toBe("Add to cart");
    expect(en.common.buyNow).toBe("Buy now");
    expect(ar.common.addToCart).toBe("حط في السلة");
    expect(ar.common.buyNow).toBe("اشتري دلوقتي");
  });

  it("generates deterministic cart keys independent of bundle slot insertion order", () => {
    expect(makeProductKey(4, 12)).toBe("p:4:12");

    const k1 = makeBundleKey(7, [
      { slotKey: "chair_2", productId: 1, variantId: 2 },
      { slotKey: "chair_1", productId: 1, variantId: 1 },
    ]);
    const k2 = makeBundleKey(7, [
      { slotKey: "chair_1", productId: 1, variantId: 1 },
      { slotKey: "chair_2", productId: 1, variantId: 2 },
    ]);
    expect(k1).toBe(k2);
    expect(k1).toBe("b:7:chair_1=1:1,chair_2=1:2");
  });

  it("removes the old trash-can trapezoid icon path across all components (storefront & admin)", () => {
    const componentsDir = path.resolve(import.meta.dirname, "../components");
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return walk(full);
        return entry.name.endsWith(".tsx") ? [full] : [];
      });
    for (const file of walk(componentsDir)) {
      const content = fs.readFileSync(file, "utf8");
      expect(content, `Legacy trapezoid icon found in ${file}`).not.toContain("M6 7h12l-1 13H7L6 7Z");
    }
  });

  it("never defaults addProduct or addBundle to auto-opening the cart drawer", () => {
    const cartProviderPath = path.resolve(import.meta.dirname, "../components/CartProvider.tsx");
    const src = fs.readFileSync(cartProviderPath, "utf8");
    expect(src).toContain("openAfter = false");
    expect(src).not.toContain("openAfter = true");

    for (const file of ["ProductCard.tsx", "ProductDetailClient.tsx", "BundleBuilderClient.tsx"]) {
      const content = fs.readFileSync(
        path.resolve(import.meta.dirname, `../components/${file}`),
        "utf8",
      );
      expect(content, `${file} should never pass openAfter=true`).not.toMatch(
        /add(?:Product|Bundle)\([^)]*,\s*true\s*\)/,
      );
    }
  });

  it("never exposes exact stock counts on storefront and grays out out-of-stock colorways instead of hiding them", () => {
    expect(en.common.soldOut).toBe("Out of stock");
    expect(ar.common.soldOut).toBe("خلصان");
    expect(en.cart.issues.insufficient_stock).not.toContain("{n}");
    expect(ar.cart.issues.insufficient_stock).not.toContain("{n}");

    for (const file of ["ProductCard.tsx", "ProductDetailClient.tsx", "CartDrawer.tsx"]) {
      const content = fs.readFileSync(
        path.resolve(import.meta.dirname, `../components/${file}`),
        "utf8",
      );
      expect(content, `${file} must not display lowStock counts`).not.toContain("dict.common.lowStock");
    }

    const visualSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, "../components/ProductVisual.tsx"),
      "utf8",
    );
    expect(visualSrc).toContain("outOfStock");
    expect(visualSrc).toContain("#8E959C");
    expect(visualSrc).toContain("grayscale");
  });
});
