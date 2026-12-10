"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/db/client";
import Image from "next/image";
import {
  Search,
  Edit3,
  Image as ImageIcon,
  X,
  Check,
  Loader2,
  Lock,
  Unlock,
  Tag,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

const supabase = createClient();

interface Brand {
  id: number;
  name_en: string;
  alt_text?: string | null;
  image_url: string | null;
  status?: boolean;
}

export default function RenameBrandPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  // Rename modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [originalNameInput, setOriginalNameInput] = useState("");
  const [unlockOriginal, setUnlockOriginal] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchBrands = async (searchTerm = search) => {
    setLoading(true);
    let query = supabase.from("brands").select("*");
    if (searchTerm.trim()) {
      query = query.or(
        `name_en.ilike.%${searchTerm.trim()}%,alt_text.ilike.%${searchTerm.trim()}%`
      );
    }
    const { data, error } = await query.order("id", { ascending: false });

    if (error) {
      toast.error("Failed to fetch brands");
    } else {
      setBrands(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchBrands("");
  }, []);

  const getOriginalName = (brand: Brand) => {
    return brand.alt_text?.trim() || brand.name_en;
  };

  const openRenameModal = (brand: Brand) => {
    setSelectedBrand(brand);
    setRenameInput(brand.name_en || "");
    setOriginalNameInput(getOriginalName(brand));
    setUnlockOriginal(false);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!selectedBrand) return;
    const trimmedNewName = renameInput.trim();
    if (!trimmedNewName) {
      toast.error("Brand name cannot be empty");
      return;
    }

    const fixedOriginal =
      originalNameInput.trim() ||
      selectedBrand.alt_text?.trim() ||
      selectedBrand.name_en;

    setSaving(true);
    const { error } = await supabase
      .from("brands")
      .update({
        name_en: trimmedNewName,
        alt_text: fixedOriginal,
      })
      .eq("id", selectedBrand.id);

    if (error) {
      console.error("Brand rename failed:", error);
      toast.error("Failed to rename brand");
    } else {
      setBrands((prev) =>
        prev.map((b) =>
          b.id === selectedBrand.id
            ? { ...b, name_en: trimmedNewName, alt_text: fixedOriginal }
            : b
        )
      );
      // Invalidate storefront cache so live site reflects renamed brand
      fetch("/api/storefront-cache", { method: "POST" }).catch(() => {});
      toast.success("Brand renamed successfully");
      setIsModalOpen(false);
    }
    setSaving(false);
  };

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-[#2b2652] font-sans selection:bg-[#c4a174] selection:text-white">
      <Toaster
        toastOptions={{
          style: {
            background: "#2b2652",
            color: "#c4a174",
            border: "1px solid #c4a174",
          },
        }}
        position="bottom-right"
      />

      <div className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-14">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 bg-[#c4a174] rounded-full animate-pulse shadow-[0_0_8px_rgba(196,161,116,0.6)]" />
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400">
                Brand Name Manager
              </span>
            </div>
            <h1 className="text-5xl md:text-6xl font-black tracking-tighter uppercase leading-none text-[#2b2652]">
              Rename <span className="text-[#c4a174] italic">Brand Name</span>
            </h1>
            <p className="text-slate-400 font-medium text-sm">
              Rename brand display names while keeping each brand&apos;s real original name fixed for reference.
            </p>
          </div>

          <div className="flex items-center gap-3 px-6 py-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
            <Tag className="w-4 h-4 text-[#c4a174]" />
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
              Total Brands:
            </span>
            <span className="text-sm font-black text-[#2b2652]">
              {brands.length}
            </span>
          </div>
        </div>

        {/* SEARCH */}
        <div className="flex flex-col md:flex-row gap-4 mb-10">
          <div className="flex-1 relative group">
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 w-4 h-4 group-focus-within:text-[#c4a174] transition-colors" />
            <input
              type="text"
              placeholder="SEARCH BY BRAND NAME OR ORIGINAL NAME..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                fetchBrands(e.target.value);
              }}
              className="w-full h-16 pl-14 pr-12 bg-white border border-slate-100 rounded-[1.5rem] focus:outline-none focus:ring-4 focus:ring-[#c4a174]/5 focus:border-[#c4a174] text-xs font-black uppercase tracking-widest transition-all shadow-sm"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch("");
                  fetchBrands("");
                }}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-[#2b2652] transition-colors"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* DATA TABLE */}
        <div className="bg-white border border-slate-100 rounded-[2.5rem] overflow-hidden shadow-2xl shadow-[#2b2652]/5">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="px-10 py-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.3em]">
                  Index
                </th>
                <th className="px-10 py-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.3em]">
                  Brand Name
                </th>
                <th className="px-10 py-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.3em]">
                  Original Name (Fixed)
                </th>
                <th className="px-10 py-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.3em] text-right">
                  Operations
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-40 text-center">
                    <Loader2 className="w-10 h-10 text-[#c4a174] animate-spin mx-auto" />
                  </td>
                </tr>
              ) : brands.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-40 text-center text-slate-300 font-black text-[10px] uppercase tracking-[0.5em] italic"
                  >
                    No Brands Found
                  </td>
                </tr>
              ) : (
                brands.map((brand, index) => {
                  const originalName = getOriginalName(brand);
                  const isRenamed =
                    originalName.toLowerCase() !==
                    (brand.name_en || "").trim().toLowerCase();

                  return (
                    <tr
                      key={brand.id}
                      className="hover:bg-slate-50/50 transition-colors group"
                    >
                      <td className="px-10 py-7 text-[10px] font-black text-[#c4a174] opacity-60 tracking-widest">
                        #{(index + 1).toString().padStart(2, "0")}
                      </td>
                      <td className="px-10 py-7">
                        <div className="flex items-center gap-6">
                          <div className="w-16 h-16 relative rounded-2xl border border-slate-100 bg-white p-2.5 overflow-hidden group-hover:border-[#c4a174] transition-all shadow-sm shrink-0">
                            {brand.image_url ? (
                              <Image
                                src={brand.image_url}
                                alt={brand.name_en}
                                fill
                                className="object-contain"
                                unoptimized
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-50">
                                <ImageIcon className="w-5 h-5 text-slate-200" />
                              </div>
                            )}
                          </div>
                          <div>
                            <span className="font-black text-sm uppercase tracking-tight text-[#2b2652] block">
                              {brand.name_en}
                            </span>
                            {isRenamed && (
                              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-[#c4a174]/15 text-[#9a7848] text-[9px] font-black uppercase tracking-widest">
                                Renamed
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-7">
                        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-slate-50 border border-slate-100">
                          <Lock className="w-3.5 h-3.5 text-[#c4a174] shrink-0" />
                          <span className="font-bold text-xs uppercase tracking-wider text-[#2b2652]">
                            {originalName}
                          </span>
                        </div>
                      </td>
                      <td className="px-10 py-7 text-right">
                        <div className="flex justify-end">
                          <button
                            onClick={() => openRenameModal(brand)}
                            className="h-11 px-5 inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 text-[#2b2652] hover:border-[#2b2652] hover:bg-[#2b2652] hover:text-[#c4a174] text-[10px] font-black uppercase tracking-widest transition-all active:scale-95"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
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
        </div>
      </div>

      {/* RENAME MODAL */}
      {isModalOpen && selectedBrand && (
        <div className="fixed inset-0 bg-[#2b2652]/40 backdrop-blur-xl flex items-center justify-center z-50 p-6">
          <div className="bg-white border border-white/20 rounded-[2.5rem] w-full max-w-lg shadow-[0_30px_100px_-20px_rgba(43,38,82,0.3)] overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-[10px] font-black text-[#2b2652] uppercase tracking-[0.35em]">
                Rename Brand Name
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors text-slate-400 hover:text-[#2b2652]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-8 space-y-6">
              {/* Brand Preview */}
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="w-14 h-14 relative rounded-xl border border-slate-200 bg-white p-2 overflow-hidden shrink-0">
                  {selectedBrand.image_url ? (
                    <Image
                      src={selectedBrand.image_url}
                      alt={selectedBrand.name_en}
                      fill
                      className="object-contain"
                      unoptimized
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[9px] font-black uppercase tracking-[0.25em] text-slate-400">
                    Current Display Name
                  </div>
                  <div className="font-black text-base uppercase text-[#2b2652] truncate">
                    {selectedBrand.name_en}
                  </div>
                </div>
              </div>

              {/* Fixed Original Name */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-[#c4a174]" />
                    Original / Real Brand Name (Fixed)
                  </label>
                  <button
                    type="button"
                    onClick={() => setUnlockOriginal((prev) => !prev)}
                    className="text-[9px] font-black uppercase tracking-widest text-[#c4a174] hover:text-[#2b2652] flex items-center gap-1 transition-colors"
                  >
                    {unlockOriginal ? (
                      <>
                        <Lock className="w-3 h-3" /> Lock
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" /> Edit Real Name
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="text"
                  value={originalNameInput}
                  disabled={!unlockOriginal}
                  onChange={(e) => setOriginalNameInput(e.target.value)}
                  className={`w-full h-14 px-6 rounded-2xl border text-xs font-black uppercase tracking-widest transition-all ${
                    unlockOriginal
                      ? "border-[#c4a174] bg-white text-[#2b2652] focus:outline-none focus:ring-4 focus:ring-[#c4a174]/10"
                      : "border-slate-100 bg-slate-100/70 text-slate-500 cursor-not-allowed"
                  }`}
                  placeholder="REAL BRAND NAME (E.G. LOUIS VUITTON)"
                />
              </div>

              {/* New / Renamed Brand Name */}
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] ml-1">
                  Rename Brand Name
                </label>
                <input
                  type="text"
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSave()}
                  className="w-full h-14 px-6 rounded-2xl border border-slate-200 bg-white focus:outline-none focus:border-[#c4a174] focus:ring-4 focus:ring-[#c4a174]/10 text-xs font-black uppercase tracking-widest transition-all text-[#2b2652]"
                  placeholder="NEW BRAND NAME (E.G. L.V)"
                  autoFocus
                />
              </div>

              <div className="flex gap-4 pt-2">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 h-14 bg-slate-100 text-slate-500 rounded-2xl font-black text-[10px] uppercase tracking-[0.25em] hover:bg-slate-200 hover:text-[#2b2652] transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-[2] h-14 bg-[#2b2652] text-[#c4a174] rounded-2xl font-black text-[10px] uppercase tracking-[0.25em] hover:bg-[#c4a174] hover:text-[#2b2652] shadow-xl shadow-[#2b2652]/20 transition-all flex items-center justify-center gap-2.5 disabled:opacity-40 active:scale-95"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  Save Rename
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
