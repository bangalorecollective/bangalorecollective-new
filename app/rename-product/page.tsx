"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { createClient } from "@/lib/db/client";
import toast, { Toaster } from "react-hot-toast";
import {
  Pencil,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Check,
  Loader2,
  Layers,
  CheckSquare,
  Square,
  ArrowRight,
} from "lucide-react";
import OptimizedImage from "@/app/userinterface/components/OptimizedImage";

const supabase = createClient();

interface Brand {
  id: number;
  name_en: string;
}

interface Product {
  id: number;
  name: string;
  sku: string | null;
  brand_id: number | null;
  product_images?: { image_url: string }[];
}

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Extracts unique special symbols (such as ., @, !, $, &, -, _, #, /, etc.)
 * from a product name.
 */
function extractSymbols(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/[^a-zA-Z0-9\s]/g);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

/**
 * Detects the brand portion inside a product name so the admin can rename
 * ONLY the brand part (e.g., "L.V" in "L.V Neverfull Bag") without changing
 * the rest of the product name.
 */
function detectBrandSegment(productName: string, brand?: Brand): string {
  const trimmed = (productName || "").trim();
  if (!trimmed) return "";

  if (brand?.name_en?.trim()) {
    const regex = new RegExp(escapeRegExp(brand.name_en.trim()), "i");
    const match = trimmed.match(regex);
    if (match) return match[0];
  }

  return trimmed.split(/\s+/)[0] || "";
}

/**
 * Replaces ONLY the matched brand segment in the product name, keeping the rest intact.
 */
function replaceBrandSegment(
  fullName: string,
  targetSegment: string,
  replacement: string
): string {
  const cleanTarget = targetSegment.trim();
  const cleanReplacement = replacement.trim();
  if (!cleanTarget || !cleanReplacement) return fullName;

  const regex = new RegExp(escapeRegExp(cleanTarget), "i");
  if (regex.test(fullName)) {
    return fullName
      .replace(regex, cleanReplacement)
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return fullName;
}

function RenameProductContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [categories, setCategories] = useState<any[]>([]);
  const [subCategories, setSubCategories] = useState<any[]>([]);
  const [subSubCategories, setSubSubCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandMap, setBrandMap] = useState<Record<number, Brand>>({});

  const [selectedCategory, setSelectedCategory] = usePersistentState(
    "rename_prod_filter_cat",
    ""
  );
  const [selectedSubCategory, setSelectedSubCategory] = usePersistentState(
    "rename_prod_filter_sub",
    ""
  );
  const [selectedSubSubCategory, setSelectedSubSubCategory] =
    usePersistentState("rename_prod_filter_subsub", "");
  const [selectedBrand, setSelectedBrand] = usePersistentState(
    "rename_prod_filter_brand",
    ""
  );
  const [search, setSearch] = usePersistentState(
    "rename_prod_filter_search",
    ""
  );

  const [products, setProducts] = useState<Product[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // Unified Single / Bulk Rename Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"single" | "bulk">("single");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [brandPartToReplace, setBrandPartToReplace] = useState("");
  const [newBrandPart, setNewBrandPart] = useState("");
  const [matchingProducts, setMatchingProducts] = useState<Product[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [saving, setSaving] = useState(false);

  const pageSize = 20;
  const page = Number(searchParams.get("page")) || 1;

  const handleFilterChange = (
    type: "category" | "subcategory" | "subsubcategory" | "search" | "brand",
    value: string
  ) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page");

    if (type === "category") {
      setSelectedCategory(value);
      setSelectedSubCategory("");
      setSelectedSubSubCategory("");
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("rename_prod_filter_sub");
        sessionStorage.removeItem("rename_prod_filter_subsub");
      }
      if (value) params.set("category_id", value);
      else params.delete("category_id");
      params.delete("subcategory_id");
      params.delete("sub_subcategory_id");
    } else if (type === "subcategory") {
      setSelectedSubCategory(value);
      setSelectedSubSubCategory("");
      if (typeof window !== "undefined")
        sessionStorage.removeItem("rename_prod_filter_subsub");
      if (value) params.set("subcategory_id", value);
      else params.delete("subcategory_id");
      params.delete("sub_subcategory_id");
    } else if (type === "subsubcategory") {
      setSelectedSubSubCategory(value);
      if (value) params.set("sub_subcategory_id", value);
      else params.delete("sub_subcategory_id");
    } else if (type === "brand") {
      setSelectedBrand(value);
      if (value) params.set("brand_id", value);
      else params.delete("brand_id");
    } else if (type === "search") {
      setSearch(value);
    }

    router.push(`${pathname}?${params.toString()}`);
  };

  const handleClearFilters = () => {
    setSelectedCategory("");
    setSelectedSubCategory("");
    setSelectedSubSubCategory("");
    setSelectedBrand("");
    setSearch("");
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("rename_prod_filter_cat");
      sessionStorage.removeItem("rename_prod_filter_sub");
      sessionStorage.removeItem("rename_prod_filter_subsub");
      sessionStorage.removeItem("rename_prod_filter_brand");
      sessionStorage.removeItem("rename_prod_filter_search");
    }
    router.push(pathname);
    toast.success("All Filters Cleared");
  };

  const updatePage = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (newPage <= 1) params.delete("page");
    else params.set("page", String(newPage));
    router.push(`${pathname}?${params.toString()}`);
  };

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from("products")
      .select(`id, name, sku, brand_id, product_images(image_url)`, {
        count: "exact",
      });
    if (selectedCategory) query = query.eq("category_id", selectedCategory);
    if (selectedSubCategory)
      query = query.eq("subcategory_id", selectedSubCategory);
    if (selectedSubSubCategory)
      query = query.eq("sub_subcategory_id", selectedSubSubCategory);
    if (selectedBrand) query = query.eq("brand_id", selectedBrand);
    if (search) query = query.or(`name.ilike.%${search}%,sku.ilike.%${search}%`);

    const { data, count, error } = await query
      .order("id", { ascending: true })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (error) {
      console.error(error);
      toast.error("Failed to load products");
    } else {
      setProducts((data || []) as Product[]);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [
    selectedCategory,
    selectedSubCategory,
    selectedSubSubCategory,
    selectedBrand,
    search,
    page,
  ]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    supabase
      .from("categories")
      .select("*")
      .order("priority")
      .then(({ data }) => setCategories(data || []));

    supabase
      .from("brands")
      .select("id, name_en")
      .order("name_en", { ascending: true })
      .then(({ data }) => {
        const list = (data || []) as Brand[];
        setBrands(list);
        const map: Record<number, Brand> = {};
        for (const b of list) map[b.id] = b;
        setBrandMap(map);
      });
  }, []);

  useEffect(() => {
    if (selectedCategory) {
      supabase
        .from("subcategories")
        .select("*")
        .eq("category_id", selectedCategory)
        .then(({ data }) => setSubCategories(data || []));
    } else {
      setSubCategories([]);
    }
  }, [selectedCategory]);

  useEffect(() => {
    if (selectedSubCategory) {
      supabase
        .from("sub_subcategories")
        .select("*")
        .eq("subcategory_id", selectedSubCategory)
        .then(({ data }) => setSubSubCategories(data || []));
    } else {
      setSubSubCategories([]);
    }
  }, [selectedSubCategory]);

  // Fetch ALL matching products across the entire database whenever brandPartToReplace changes in modal
  useEffect(() => {
    if (!isModalOpen) return;
    const term = brandPartToReplace.trim();
    if (!term) {
      setMatchingProducts([]);
      setSelectedIds(new Set());
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingMatches(true);
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, brand_id, product_images(image_url)")
        .ilike("name", `%${term}%`)
        .order("id", { ascending: true })
        .limit(1000);

      if (cancelled) return;
      if (error) {
        console.error("Failed to fetch matching products:", error);
        setMatchingProducts([]);
        setSelectedIds(new Set());
      } else {
        const regex = new RegExp(escapeRegExp(term), "i");
        const exactMatches = ((data || []) as Product[]).filter((p) =>
          regex.test(p.name || "")
        );
        setMatchingProducts(exactMatches);
        setSelectedIds(new Set(exactMatches.map((p) => p.id)));
      }
      setLoadingMatches(false);
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isModalOpen, brandPartToReplace]);

  const getCleanImageUrl = (product: Product) => {
    const images = product.product_images || [];
    for (const item of images) {
      let raw = item?.image_url;
      if (!raw) continue;
      try {
        if (
          typeof raw === "string" &&
          (raw.startsWith("[") || raw.startsWith("{"))
        ) {
          const parsed = JSON.parse(raw);
          raw = Array.isArray(parsed) ? parsed[0] : parsed;
        }
      } catch {}
      let clean = String(raw)
        .split(",")[0]
        .replace(/[\[\]"'\\]/g, "")
        .trim();
      if (clean.startsWith("http:")) clean = clean.replace(/^http:/i, "https:");
      if (!/\.(mp4|webm|ogg|mov)$/i.test(clean)) return clean;
    }
    return null;
  };

  const openSingleRenameModal = (product: Product) => {
    const linkedBrand = product.brand_id
      ? brandMap[product.brand_id]
      : undefined;
    const detected = detectBrandSegment(product.name, linkedBrand);
    setSelectedProduct(product);
    setModalMode("single");
    setBrandPartToReplace(detected);
    setNewBrandPart(detected);
    setIsModalOpen(true);
  };

  const openBulkRenameModal = () => {
    const prefillBrand =
      selectedBrand && brandMap[Number(selectedBrand)]
        ? brandMap[Number(selectedBrand)].name_en
        : "";
    setSelectedProduct(null);
    setModalMode("bulk");
    setBrandPartToReplace(prefillBrand);
    setNewBrandPart(prefillBrand);
    setIsModalOpen(true);
  };

  const toggleSelectProduct = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === matchingProducts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(matchingProducts.map((p) => p.id)));
    }
  };

  const singleTargetMatches =
    !!selectedProduct &&
    !!brandPartToReplace.trim() &&
    new RegExp(escapeRegExp(brandPartToReplace.trim()), "i").test(
      selectedProduct.name
    );

  const singlePreviewName = selectedProduct
    ? replaceBrandSegment(
        selectedProduct.name,
        brandPartToReplace,
        newBrandPart
      )
    : "";

  const handleSaveRename = async () => {
    if (!brandPartToReplace.trim()) {
      toast.error("Enter the brand part to replace");
      return;
    }
    if (!newBrandPart.trim()) {
      toast.error("Enter the new brand name");
      return;
    }

    if (modalMode === "single" && selectedProduct) {
      if (!singleTargetMatches) {
        toast.error(`"${brandPartToReplace}" was not found in the product name`);
        return;
      }

      const updatedName = replaceBrandSegment(
        selectedProduct.name,
        brandPartToReplace,
        newBrandPart
      );

      setSaving(true);
      const { error } = await supabase
        .from("products")
        .update({ name: updatedName })
        .eq("id", selectedProduct.id);

      if (error) {
        console.error("Product rename failed:", error);
        toast.error("Failed to rename product");
      } else {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === selectedProduct.id ? { ...p, name: updatedName } : p
          )
        );
        fetch("/api/storefront-cache", { method: "POST" }).catch(() => {});
        toast.success("Product name saved");
        setIsModalOpen(false);
      }
      setSaving(false);
      return;
    }

    // Bulk mode: update all checked matching products
    const toUpdate = matchingProducts.filter((p) => selectedIds.has(p.id));
    if (toUpdate.length === 0) {
      toast.error("Select at least one product to rename");
      return;
    }

    setSaving(true);
    let successCount = 0;
    let failCount = 0;
    const updatedMap = new Map<number, string>();

    const chunkSize = 10;
    for (let i = 0; i < toUpdate.length; i += chunkSize) {
      const batch = toUpdate.slice(i, i + chunkSize);
      const results = await Promise.all(
        batch.map(async (prod) => {
          const nextName = replaceBrandSegment(
            prod.name,
            brandPartToReplace,
            newBrandPart
          );
          const { error } = await supabase
            .from("products")
            .update({ name: nextName })
            .eq("id", prod.id);
          return { id: prod.id, nextName, error };
        })
      );

      for (const r of results) {
        if (r.error) {
          failCount++;
          console.error(`Failed to update product ${r.id}:`, r.error);
        } else {
          successCount++;
          updatedMap.set(r.id, r.nextName);
        }
      }
    }

    if (successCount > 0) {
      setProducts((prev) =>
        prev.map((p) =>
          updatedMap.has(p.id) ? { ...p, name: updatedMap.get(p.id)! } : p
        )
      );
      fetch("/api/storefront-cache", { method: "POST" }).catch(() => {});
      toast.success(
        `Renamed ${successCount} product${successCount === 1 ? "" : "s"}${
          failCount > 0 ? ` (${failCount} failed)` : ""
        }`
      );
      setIsModalOpen(false);
    } else {
      toast.error("Failed to rename selected products");
    }
    setSaving(false);
  };

  const totalPages = Math.ceil(totalCount / pageSize);
  const hasActiveFilters = !!(
    selectedCategory ||
    selectedSubCategory ||
    selectedSubSubCategory ||
    selectedBrand ||
    search
  );

  return (
    <div className="min-h-screen bg-[#FBFBFC] p-6 md:p-12 text-[#2b2652] selection:bg-[#c4a174] selection:text-white">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto space-y-12">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-[2px] bg-[#c4a174]" />
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400">
                Rename Names
              </span>
            </div>
            <h1 className="text-5xl md:text-6xl font-black tracking-tighter uppercase leading-none">
              Product <span className="text-[#c4a174] italic">Name</span>
            </h1>
            <p className="text-slate-400 font-medium text-sm">
              Rename only the brand part inside a single product or across all matching products at once.
            </p>
          </div>

          <button
            onClick={openBulkRenameModal}
            className="px-8 py-5 bg-[#2b2652] text-[#c4a174] text-[10px] font-black uppercase tracking-widest rounded-2xl shadow-2xl shadow-[#2b2652]/20 hover:bg-[#c4a174] hover:text-[#2b2652] transition-all active:scale-95 flex items-center gap-3 self-start md:self-auto"
          >
            <Layers size={16} />
            Bulk Rename Brand
          </button>
        </div>

        {/* Filters Panel (No Visibility filter) */}
        <div className="bg-white p-4 rounded-[3rem] shadow-2xl shadow-[#2b2652]/5 border border-slate-50">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
            <div className="relative group flex-1">
              <Search
                className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-[#c4a174] transition-colors"
                size={18}
              />
              <input
                type="text"
                placeholder="Search name or SKU..."
                value={search}
                onChange={(e) => handleFilterChange("search", e.target.value)}
                className="w-full pl-16 pr-6 py-5 bg-slate-50/30 rounded-[2rem] outline-none font-bold text-sm text-[#2b2652] placeholder:text-slate-300"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 flex-[2]">
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) =>
                    handleFilterChange("category", e.target.value)
                  }
                  className="w-full px-8 py-5 bg-slate-50/50 border-none rounded-[2rem] outline-none font-black text-[10px] uppercase tracking-widest text-[#2b2652]/60 appearance-none cursor-pointer transition-all hover:bg-slate-50"
                >
                  <option value="">Category</option>
                  {categories.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-6 top-1/2 -translate-y-1/2 text-[#c4a174] pointer-events-none"
                />
              </div>

              <div className="relative">
                <select
                  value={selectedSubCategory}
                  disabled={!subCategories.length}
                  onChange={(e) =>
                    handleFilterChange("subcategory", e.target.value)
                  }
                  className="w-full px-8 py-5 bg-slate-50/50 border-none rounded-[2rem] outline-none font-black text-[10px] uppercase tracking-widest text-[#2b2652]/60 appearance-none cursor-pointer disabled:opacity-30 transition-all hover:bg-slate-50"
                >
                  <option value="">Sub-Category</option>
                  {subCategories.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-6 top-1/2 -translate-y-1/2 text-[#c4a174] pointer-events-none"
                />
              </div>

              <div className="relative">
                <select
                  value={selectedSubSubCategory}
                  disabled={!subSubCategories.length}
                  onChange={(e) =>
                    handleFilterChange("subsubcategory", e.target.value)
                  }
                  className="w-full px-8 py-5 bg-slate-50/50 border-none rounded-[2rem] outline-none font-black text-[10px] uppercase tracking-widest text-[#2b2652]/60 appearance-none cursor-pointer disabled:opacity-30 transition-all hover:bg-slate-50"
                >
                  <option value="">Deep Category</option>
                  {subSubCategories.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-6 top-1/2 -translate-y-1/2 text-[#c4a174] pointer-events-none"
                />
              </div>

              <div className="relative">
                <select
                  value={selectedBrand}
                  onChange={(e) => handleFilterChange("brand", e.target.value)}
                  className="w-full px-8 py-5 bg-slate-50/50 border-none rounded-[2rem] outline-none font-black text-[10px] uppercase tracking-widest text-[#2b2652]/60 appearance-none cursor-pointer transition-all hover:bg-slate-50"
                >
                  <option value="">All Brands</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name_en}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-6 top-1/2 -translate-y-1/2 text-[#c4a174] pointer-events-none"
                />
              </div>
            </div>

            {hasActiveFilters && (
              <button
                onClick={handleClearFilters}
                className="px-6 py-5 bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all rounded-[2rem] text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <X size={14} strokeWidth={3} />
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Results Count */}
        <div className="flex items-center gap-2 -mt-6 px-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Showing
          </span>
          <span className="text-[10px] font-black uppercase tracking-widest text-[#c4a174]">
            {products.length}
          </span>
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            of {totalCount} products
          </span>
        </div>

        {/* Table (No Original Name, No Visibility, No QR, No View Eye) */}
        <div className="bg-white rounded-[3.5rem] shadow-2xl shadow-[#2b2652]/5 border border-slate-50 overflow-x-auto">
          {loading ? (
            <div className="flex justify-center items-center py-24">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-slate-100 border-t-[#c4a174]" />
            </div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-[#2b2652]">
                <tr>
                  <th className="px-8 py-7 text-[9px] font-black uppercase tracking-[0.2em] text-[#c4a174]/70">
                    Product Image
                  </th>
                  <th className="px-8 py-7 text-[9px] font-black uppercase tracking-[0.2em] text-[#c4a174]/70">
                    Product Info
                  </th>
                  <th className="px-8 py-7 text-[9px] font-black uppercase tracking-[0.2em] text-[#c4a174]/70">
                    Symbol
                  </th>
                  <th className="px-8 py-7 text-[9px] font-black uppercase tracking-[0.2em] text-[#c4a174]/70 text-right">
                    Operations
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {products.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="text-center py-16 text-xs uppercase font-black tracking-widest text-slate-300"
                    >
                      No Records Available
                    </td>
                  </tr>
                ) : (
                  products.map((product) => {
                    const symbols = extractSymbols(product.name);

                    return (
                      <tr
                        key={product.id}
                        className="group hover:bg-[#c4a174]/5 transition-all duration-300"
                      >
                        <td className="px-8 py-7">
                          <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 relative shrink-0">
                            <OptimizedImage
                              src={getCleanImageUrl(product)}
                              alt={product.name}
                              className="object-cover"
                              fill
                              sizes="64px"
                            />
                          </div>
                        </td>
                        <td className="px-8 py-7">
                          <div className="font-black text-[#2b2652] text-base tracking-tight uppercase group-hover:text-[#c4a174] transition-colors">
                            {product.name}
                          </div>
                          {product.sku && (
                            <div className="text-[10px] font-bold text-slate-400 tracking-wider mt-1">
                              SKU: {product.sku}
                            </div>
                          )}
                        </td>
                        <td className="px-8 py-7">
                          {symbols.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {symbols.map((sym, idx) => (
                                <span
                                  key={`${sym}-${idx}`}
                                  className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-lg bg-[#2b2652] text-[#c4a174] font-mono font-black text-xs shadow-sm"
                                  title={`Symbol: ${sym}`}
                                >
                                  {sym}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">
                              None
                            </span>
                          )}
                        </td>
                        <td className="px-8 py-7">
                          <div className="flex justify-end">
                            <button
                              onClick={() => openSingleRenameModal(product)}
                              className="inline-flex items-center gap-2 px-5 py-3 rounded-[1.2rem] border border-slate-200 bg-white text-[#2b2652] hover:bg-[#2b2652] hover:text-[#c4a174] hover:border-[#2b2652] text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-sm"
                            >
                              <Pencil size={14} />
                              Rename
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-6 mt-16">
            <button
              onClick={() => updatePage(page - 1)}
              disabled={page === 1}
              className="p-5 bg-white border border-slate-100 rounded-[1.5rem] disabled:opacity-20 hover:border-[#c4a174] transition shadow-sm active:scale-90"
            >
              <ChevronLeft size={20} className="text-[#c4a174]" />
            </button>
            <div className="flex items-center bg-[#2b2652] px-6 py-3 rounded-[1.5rem] shadow-xl shadow-[#2b2652]/10">
              <span className="text-[9px] font-black uppercase tracking-[0.3em] text-[#c4a174] opacity-60 mr-4">
                Protocol
              </span>
              <span className="text-xl font-black text-white">{page}</span>
              <span className="mx-3 text-[#c4a174]/30 font-light">/</span>
              <span className="text-sm font-bold text-[#c4a174]">
                {totalPages}
              </span>
            </div>
            <button
              onClick={() => updatePage(page + 1)}
              disabled={page === totalPages}
              className="p-5 bg-white border border-slate-100 rounded-[1.5rem] disabled:opacity-20 hover:border-[#c4a174] transition shadow-sm active:scale-90"
            >
              <ChevronRight size={20} className="text-[#c4a174]" />
            </button>
          </div>
        )}
      </div>

      {/* UNIFIED SINGLE + BULK RENAME POPUP */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-[#2b2652]/55 backdrop-blur-xl flex items-center justify-center z-50 p-4 md:p-6">
          <div className="bg-white border border-white/20 rounded-[2.5rem] w-full max-w-2xl max-h-[90vh] flex flex-col shadow-[0_30px_100px_-20px_rgba(43,38,82,0.4)] overflow-hidden animate-in fade-in zoom-in duration-300">
            {/* Modal Header */}
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
              <div>
                <h3 className="text-[10px] font-black text-[#2b2652] uppercase tracking-[0.35em]">
                  {modalMode === "bulk"
                    ? "Bulk Rename Brand Across Products"
                    : "Rename Brand Part in Product"}
                </h3>
                <p className="text-[11px] text-slate-400 font-medium mt-1">
                  Only the brand portion changes — the rest of each product name stays untouched.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors text-slate-400 hover:text-[#2b2652] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-8 space-y-6 overflow-y-auto flex-1">
              {/* Quick Brand Picker (in Bulk mode) */}
              {modalMode === "bulk" && brands.length > 0 && (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] ml-1">
                    Quick Pick Existing Brand
                  </label>
                  <div className="relative">
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          setBrandPartToReplace(e.target.value);
                          setNewBrandPart(e.target.value);
                        }
                      }}
                      className="w-full h-12 px-5 bg-slate-50 border border-slate-200 rounded-2xl outline-none font-black text-[11px] uppercase tracking-widest text-[#2b2652] appearance-none cursor-pointer"
                    >
                      <option value="">Select a brand to find products...</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.name_en}>
                          {b.name_en}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={14}
                      className="absolute right-5 top-1/2 -translate-y-1/2 text-[#c4a174] pointer-events-none"
                    />
                  </div>
                </div>
              )}

              {/* Inputs Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] ml-1">
                    Brand Part to Find
                  </label>
                  <input
                    type="text"
                    value={brandPartToReplace}
                    onChange={(e) => setBrandPartToReplace(e.target.value)}
                    className={`w-full h-14 px-5 rounded-2xl border text-xs font-black uppercase tracking-widest transition-all focus:outline-none ${
                      modalMode === "single" &&
                      brandPartToReplace.trim() &&
                      !singleTargetMatches
                        ? "border-red-400 bg-red-50/40 text-red-600"
                        : "border-slate-200 bg-slate-50/60 text-[#2b2652] focus:border-[#c4a174] focus:bg-white"
                    }`}
                    placeholder="E.G. L.V"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] ml-1">
                    New Brand Name
                  </label>
                  <input
                    type="text"
                    value={newBrandPart}
                    onChange={(e) => setNewBrandPart(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && modalMode === "single") {
                        handleSaveRename();
                      }
                    }}
                    className="w-full h-14 px-5 rounded-2xl border border-slate-200 bg-white focus:outline-none focus:border-[#c4a174] focus:ring-4 focus:ring-[#c4a174]/10 text-xs font-black uppercase tracking-widest transition-all text-[#2b2652]"
                    placeholder="E.G. LV OR LOUIS VUITTON"
                    autoFocus
                  />
                </div>
              </div>

              {/* Scope Switcher (when opened from a single product row) */}
              {selectedProduct && (
                <div className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl bg-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalMode("single")}
                    className={`py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                      modalMode === "single"
                        ? "bg-[#2b2652] text-[#c4a174] shadow-md"
                        : "text-slate-500 hover:text-[#2b2652]"
                    }`}
                  >
                    Only This Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalMode("bulk")}
                    className={`py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
                      modalMode === "bulk"
                        ? "bg-[#2b2652] text-[#c4a174] shadow-md"
                        : "text-slate-500 hover:text-[#2b2652]"
                    }`}
                  >
                    <Layers size={13} />
                    All Matching (
                    {loadingMatches ? "..." : matchingProducts.length})
                  </button>
                </div>
              )}

              {/* SINGLE MODE PREVIEW */}
              {modalMode === "single" && selectedProduct && (
                <div className="space-y-3">
                  {brandPartToReplace.trim() && !singleTargetMatches && (
                    <p className="text-[11px] font-bold text-red-500">
                      &ldquo;{brandPartToReplace}&rdquo; was not found in this product name.
                    </p>
                  )}
                  <div className="p-5 rounded-2xl bg-[#2b2652] text-white space-y-2">
                    <div className="text-[9px] font-black uppercase tracking-[0.3em] text-[#c4a174]/80">
                      Before → After Preview
                    </div>
                    <div className="text-xs font-bold uppercase text-white/50 line-through">
                      {selectedProduct.name}
                    </div>
                    <div className="font-black text-sm uppercase tracking-wide text-white break-words">
                      {singlePreviewName || selectedProduct.name}
                    </div>
                  </div>
                </div>
              )}

              {/* BULK MODE CHECKLIST OF ALL MATCHING PRODUCTS */}
              {modalMode === "bulk" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#2b2652]">
                      Matching Products{" "}
                      <span className="text-[#c4a174]">
                        ({selectedIds.size} of {matchingProducts.length} selected)
                      </span>
                    </div>
                    {matchingProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-[10px] font-black uppercase tracking-widest text-[#c4a174] hover:text-[#2b2652] transition-colors"
                      >
                        {selectedIds.size === matchingProducts.length
                          ? "Deselect All"
                          : "Select All"}
                      </button>
                    )}
                  </div>

                  <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/40 max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {loadingMatches ? (
                      <div className="py-12 flex items-center justify-center gap-3 text-xs font-bold text-slate-400">
                        <Loader2 className="w-5 h-5 text-[#c4a174] animate-spin" />
                        Finding all products with &ldquo;{brandPartToReplace}&rdquo;...
                      </div>
                    ) : !brandPartToReplace.trim() ? (
                      <div className="py-12 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                        Type or pick a brand name above to see all matching products
                      </div>
                    ) : matchingProducts.length === 0 ? (
                      <div className="py-12 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                        No products found containing &ldquo;{brandPartToReplace}&rdquo;
                      </div>
                    ) : (
                      matchingProducts.map((prod) => {
                        const checked = selectedIds.has(prod.id);
                        const afterName = replaceBrandSegment(
                          prod.name,
                          brandPartToReplace,
                          newBrandPart
                        );

                        return (
                          <label
                            key={prod.id}
                            className={`flex items-start gap-3.5 p-4 cursor-pointer transition-colors ${
                              checked
                                ? "bg-white hover:bg-[#c4a174]/5"
                                : "bg-slate-50/70 opacity-60 hover:opacity-90"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleSelectProduct(prod.id)}
                              className="mt-0.5 text-[#2b2652] shrink-0"
                            >
                              {checked ? (
                                <CheckSquare className="w-5 h-5 text-[#2b2652]" />
                              ) : (
                                <Square className="w-5 h-5 text-slate-300" />
                              )}
                            </button>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-[11px] font-bold uppercase text-slate-400 break-words">
                                {prod.name}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs font-black uppercase text-[#2b2652] break-words">
                                <ArrowRight className="w-3.5 h-3.5 text-[#c4a174] shrink-0" />
                                <span>{afterName}</span>
                              </div>
                              {prod.sku && (
                                <div className="text-[9px] font-bold text-slate-400">
                                  SKU: {prod.sku}
                                </div>
                              )}
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-8 py-6 border-t border-slate-100 bg-slate-50/50 flex gap-4 shrink-0">
              <button
                onClick={() => setIsModalOpen(false)}
                disabled={saving}
                className="flex-1 h-14 bg-slate-100 text-slate-500 rounded-2xl font-black text-[10px] uppercase tracking-[0.25em] hover:bg-slate-200 hover:text-[#2b2652] transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRename}
                disabled={
                  saving ||
                  !brandPartToReplace.trim() ||
                  !newBrandPart.trim() ||
                  (modalMode === "single"
                    ? !singleTargetMatches
                    : selectedIds.size === 0)
                }
                className="flex-[2] h-14 bg-[#2b2652] text-[#c4a174] rounded-2xl font-black text-[10px] uppercase tracking-[0.25em] hover:bg-[#c4a174] hover:text-[#2b2652] shadow-xl shadow-[#2b2652]/20 transition-all flex items-center justify-center gap-2.5 disabled:opacity-40 active:scale-95"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {modalMode === "bulk"
                  ? `Save & Rename (${selectedIds.size} Product${
                      selectedIds.size === 1 ? "" : "s"
                    })`
                  : "Save Rename"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function usePersistentState(key: string, defaultValue: string) {
  const [value, setValue] = useState(() => {
    if (typeof window !== "undefined")
      return sessionStorage.getItem(key) || defaultValue;
    return defaultValue;
  });
  const keyRef = useRef(key);
  useEffect(() => {
    keyRef.current = key;
  }, [key]);
  useEffect(() => {
    sessionStorage.setItem(keyRef.current, value);
  }, [value]);
  return [value, setValue] as const;
}

export default function RenameProductPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="w-8 h-8 rounded-full border-2 border-brand-gold border-t-transparent animate-spin" />
        </div>
      }
    >
      <RenameProductContent />
    </Suspense>
  );
}
