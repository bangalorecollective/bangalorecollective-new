/**
 * Exact lookup table mapping obfuscated / symbolized brand names to their
 * official real (original) brand names.
 */
export const BRAND_ORIGINAL_NAMES: Record<string, string> = {
  // Exact 34 entries from the brand comparison table
  "CARTIER": "Cartier",
  "AM!RI": "Amiri",
  "ROLEX": "Rolex",
  "B@LMAIN PARIS": "Balmain Paris",
  "BOTTEGA.VENETA": "Bottega Veneta",
  "MIU.MIU": "Miu Miu",
  "SALVATORE FERR@GAMO": "Salvatore Ferragamo",
  "C@RTIER": "Cartier",
  "L()EWE": "Loewe",
  "VANELT!NO": "Valentino",
  "CEL!NE": "Celine",
  "BALLY": "Bally",
  "FEND!": "Fendi",
  "D$G": "Dolce & Gabbana (D&G)",
  "VERS@CE": "Versace",
  "D!OR": "Dior",
  "PR@DA": "Prada",
  "CH!OE": "Chloé",
  "Y$L": "Yves Saint Laurent",
  "MONT BLANC": "Montblanc",
  "HERME$": "Hermès",
  "TORY BURCH": "Tory Burch",
  "M.K": "Michael Kors",
  "PHILIPP PLEIN": "Philipp Plein",
  "TOM FORD": "Tom Ford",
  "CHRISTIAN LOUBOUTIN": "Christian Louboutin",
  "BOSS": "BOSS (Hugo Boss)",
  "HUBLOT": "Hublot",
  "CH@NEL": "Chanel",
  "B@RBERRY": "Burberry",
  "GUCC!": "Gucci",
  "CO@CH": "Coach",
  "GOY@RD": "Goyard",
  "L.V": "Louis Vuitton",

  // Common clean / variant spellings so renamed brands still resolve cleanly
  "AMIRI": "Amiri",
  "BALMAIN PARIS": "Balmain Paris",
  "BALMAIN": "Balmain Paris",
  "BOTTEGA VENETA": "Bottega Veneta",
  "MIU MIU": "Miu Miu",
  "SALVATORE FERRAGAMO": "Salvatore Ferragamo",
  "LOEWE": "Loewe",
  "VALENTINO": "Valentino",
  "CELINE": "Celine",
  "FENDI": "Fendi",
  "D&G": "Dolce & Gabbana (D&G)",
  "DG": "Dolce & Gabbana (D&G)",
  "DOLCE & GABBANA": "Dolce & Gabbana (D&G)",
  "VERSACE": "Versace",
  "DIOR": "Dior",
  "PRADA": "Prada",
  "CHLOE": "Chloé",
  "CHLOÉ": "Chloé",
  "YSL": "Yves Saint Laurent",
  "YVES SAINT LAURENT": "Yves Saint Laurent",
  "SAINT LAURENT": "Yves Saint Laurent",
  "MONTBLANC": "Montblanc",
  "HERMES": "Hermès",
  "HERMÈS": "Hermès",
  "MK": "Michael Kors",
  "MICHAEL KORS": "Michael Kors",
  "HUGO BOSS": "BOSS (Hugo Boss)",
  "CHANEL": "Chanel",
  "BURBERRY": "Burberry",
  "GUCCI": "Gucci",
  "COACH": "Coach",
  "GOYARD": "Goyard",
  "LV": "Louis Vuitton",
  "LOUIS VUITTON": "Louis Vuitton",
};

function normalizeKey(value?: string | null): string {
  return (value || "").trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Looks up the real original brand name from a single string key.
 */
export function lookupOriginalBrandName(raw?: string | null): string | null {
  const key = normalizeKey(raw);
  if (!key) return null;
  if (BRAND_ORIGINAL_NAMES[key]) return BRAND_ORIGINAL_NAMES[key];
  return null;
}

/**
 * Resolves the fixed Original / Real Brand Name for a brand record.
 * Priority:
 * 1. Exact mapping match on brand.name_en (e.g. "L.V" -> "Louis Vuitton", "AM!RI" -> "Amiri")
 * 2. Exact mapping match on brand.alt_text (in case alt_text stored an old obfuscated name)
 * 3. Stored brand.alt_text (if manually set to a custom real name)
 * 4. Fallback to brand.name_en
 */
export function resolveOriginalBrandName(
  brand?: { name_en?: string | null; alt_text?: string | null } | null,
  productNameFallback?: string | null
): string {
  if (brand) {
    const fromName = lookupOriginalBrandName(brand.name_en);
    if (fromName) return fromName;

    const fromAltLookup = lookupOriginalBrandName(brand.alt_text);
    if (fromAltLookup) return fromAltLookup;

    if (brand.alt_text?.trim()) return brand.alt_text.trim();
    if (brand.name_en?.trim()) return brand.name_en.trim();
  }

  // Fallback: detect if any known brand key appears inside the product name
  if (productNameFallback) {
    const upperProduct = normalizeKey(productNameFallback);
    // Check longer keys first so "SALVATORE FERR@GAMO" matches before shorter tokens
    const keys = Object.keys(BRAND_ORIGINAL_NAMES).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      if (upperProduct.includes(k)) {
        return BRAND_ORIGINAL_NAMES[k];
      }
    }
  }

  return "";
}
