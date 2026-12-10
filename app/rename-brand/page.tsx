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
  Tag,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

const supabase = createClient();

interface Brand {
  id: number;
  name_en: string;
  image_url: string | null;
  status?: boolean;
}

export default function RenameBrandPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  // Inline rename states
  const [editingId, setEditingId] = useState<number | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);

  const fetchBrands = async (searchTerm = search) => {
    setLoading(true);
    let query = supabase
      .from("brands")
      .select("id, name_en, image_url, status");
    if (searchTerm.trim()) {
      query = query.ilike("name_en", `%${searchTerm.trim()}%`);
    }
    const { data, error } = await query.order("id", { ascending: false });

    if (error) {
      toast.error("Failed to fetch brands");
    } else {
      setBrands((data || []) as Brand[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchBrands("");
  }, []);

  const startEditing = (brand: Brand) => {
    setEditingId(brand.id);
    setRenameInput(brand.name_en || "");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setRenameInput("");
  };

  const handleSave = async (brand: Brand) => {
    const trimmedNewName = renameInput.trim();
    if (!trimmedNewName) {
      toast.error("Brand name cannot be empty");
      return;
    }

    if (trimmedNewName === (brand.name_en || "").trim()) {
      setEditingId(null);
      return;
    }

    setSavingId(brand.id);
    const { error } = await supabase
      .from("brands")
      .update({ name_en: trimmedNewName })
      .eq("id", brand.id);

    if (error) {
      console.error("Brand rename failed:", error);
      toast.error("Failed to rename brand");
    } else {
      setBrands((prev) =>
        prev.map((b) =>
          b.id === brand.id ? { ...b, name_en: trimmedNewName } : b
        )
      );
      fetch("/api/storefront-cache", { method: "POST" }).catch(() => {});
      toast.success("Brand name saved");
      setEditingId(null);
    }
    setSavingId(null);
  };

  // Split evenly 50-50 into left and right columns (e.g., 17 left + 17 right for 34 brands)
  const mid = Math.ceil(brands.length / 2);
  const leftBrands = brands.slice(0, mid);
  const rightBrands = brands.slice(mid);

  const renderBrandTable = (list: Brand[], startIndex: number) => (
    <div className="bg-white border border-slate-100 rounded-[2rem] overflow-hidden shadow-xl shadow-[#2b2652]/5">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-slate-50/70 border-b border-slate-100">
            <th className="px-5 py-5 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] w-16">
              #
            </th>
            <th className="px-4 py-5 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em]">
              Brand Name
            </th>
            <th className="px-5 py-5 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] text-right">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {list.map((brand, idx) => {
            const globalIndex = startIndex + idx + 1;
            const isEditing = editingId === brand.id;
            const isSaving = savingId === brand.id;

            return (
              <tr
                key={brand.id}
                className="hover:bg-slate-50/60 transition-colors group"
              >
                <td className="px-5 py-4 text-[10px] font-black text-[#c4a174] opacity-70 tracking-widest">
                  #{globalIndex.toString().padStart(2, "0")}
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 relative rounded-xl border border-slate-100 bg-white p-1.5 overflow-hidden group-hover:border-[#c4a174] transition-all shadow-sm shrink-0">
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
                          <ImageIcon className="w-4 h-4 text-slate-200" />
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <input
                        type="text"
                        value={renameInput}
                        onChange={(e) => setRenameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSave(brand);
                          if (e.key === "Escape") cancelEditing();
                        }}
                        autoFocus
                        className="w-full min-w-0 h-10 px-3.5 rounded-xl border-2 border-[#c4a174] bg-white text-xs font-black uppercase tracking-wider text-[#2b2652] focus:outline-none focus:ring-4 focus:ring-[#c4a174]/10"
                        placeholder="NEW BRAND NAME"
                      />
                    ) : (
                      <span className="font-black text-xs uppercase tracking-tight text-[#2b2652] truncate">
                        {brand.name_en}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-5 py-4 text-right whitespace-nowrap">
                  <div className="flex justify-end items-center gap-1.5">
                    {isEditing ? (
                      <>
                        <button
                          onClick={() => handleSave(brand)}
                          disabled={isSaving}
                          className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2b2652] text-[#c4a174] hover:bg-[#c4a174] hover:text-[#2b2652] text-[9px] font-black uppercase tracking-widest transition-all active:scale-95 disabled:opacity-40 shadow-sm"
                        >
                          {isSaving ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          Save
                        </button>
                        <button
                          onClick={cancelEditing}
                          disabled={isSaving}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-[#2b2652] hover:border-slate-300 transition-all"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => startEditing(brand)}
                        className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-[#2b2652] hover:border-[#2b2652] hover:bg-[#2b2652] hover:text-[#c4a174] text-[9px] font-black uppercase tracking-widest transition-all active:scale-95"
                      >
                        <Edit3 className="w-3 h-3" />
                        Rename
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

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

      <div className="max-w-7xl mx-auto px-6 py-10 lg:py-14">
        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 bg-[#c4a174] rounded-full animate-pulse shadow-[0_0_8px_rgba(196,161,116,0.6)]" />
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400">
                Rename Items
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase leading-none text-[#2b2652]">
              Rename <span className="text-[#c4a174] italic">Brands Name</span>
            </h1>
            <p className="text-slate-400 font-medium text-sm">
              Click Rename on any brand to update its name and save directly.
            </p>
          </div>

          <div className="flex items-center gap-3 px-5 py-3.5 bg-white border border-slate-100 rounded-2xl shadow-sm">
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
        <div className="mb-8">
          <div className="relative group">
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 w-4 h-4 group-focus-within:text-[#c4a174] transition-colors" />
            <input
              type="text"
              placeholder="SEARCH BRAND NAME..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                fetchBrands(e.target.value);
              }}
              className="w-full h-14 pl-14 pr-12 bg-white border border-slate-100 rounded-[1.5rem] focus:outline-none focus:ring-4 focus:ring-[#c4a174]/5 focus:border-[#c4a174] text-xs font-black uppercase tracking-widest transition-all shadow-sm"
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

        {/* 50-50 SPLIT TABLES */}
        {loading ? (
          <div className="bg-white border border-slate-100 rounded-[2rem] py-32 text-center shadow-xl shadow-[#2b2652]/5">
            <Loader2 className="w-10 h-10 text-[#c4a174] animate-spin mx-auto" />
          </div>
        ) : brands.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-[2rem] py-32 text-center text-slate-300 font-black text-[10px] uppercase tracking-[0.5em] italic shadow-xl shadow-[#2b2652]/5">
            No Brands Found
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {renderBrandTable(leftBrands, 0)}
            {rightBrands.length > 0 && renderBrandTable(rightBrands, mid)}
          </div>
        )}
      </div>
    </div>
  );
}
