"use client";

import { useState, useCallback, useEffect, useMemo, useRef, memo } from "react";
import OptimizedImage from "./OptimizedImage";
import { Eye, ShoppingBag, Heart } from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import toast from "react-hot-toast";
import supabase from "@/lib/supabase";
import ShareButton from "../components/ShareButton";

interface ProductCardProps {
  product: any;
  userId: string | null;
  priority?: boolean;
  returnUrl?: string;
  // ── Bulk-fetched once by the parent instead of per-card queries ──
  isWishlistedInitial?: boolean;
  isInCartInitial?: boolean;
  // Size picked in the page's size filter: that variation starts selected.
  preferredSize?: string;
}

function ProductCard({
  product,
  userId,
  priority = false,
  returnUrl,
  isWishlistedInitial = false,
  isInCartInitial = false,
  preferredSize,
}: ProductCardProps) {
  const router = useRouter();
  const pathname = usePathname();

  const videoRef = useRef<HTMLVideoElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [isWishlisted, setIsWishlisted] = useState(isWishlistedInitial);
  const [isInCart, setIsInCart] = useState(isInCartInitial);
  const [loading, setLoading] = useState(false);
  // Start on the filtered size if there is one, otherwise on the first size in stock.
  const [selectedVar, setSelectedVar] = useState<any>(() => {
    const variations = product.product_variations || [];
    const ofSize = preferredSize ? variations.filter((v: any) => v.attributes?.name === preferredSize) : [];
    return (
      ofSize.find((v: any) => v.stock > 0) ||
      ofSize[0] ||
      variations.find((v: any) => v.stock > 0) ||
      variations[0] ||
      null
    );
  });

  // Scroll the size chips so the filtered size is in view.
  useEffect(() => {
    if (!preferredSize) return;
    const box = scrollContainerRef.current;
    const chip = box?.querySelector<HTMLElement>('[data-selected="true"]');
    if (box && chip) box.scrollLeft += chip.getBoundingClientRect().left - box.getBoundingClientRect().left - 8;
  }, [preferredSize]);

  const cleanProductImage = useMemo(() => {
    let rawImageString = product?.image || product?.product_images?.[0]?.image_url;

    if (!rawImageString) return "/placeholder.png";

    try {
      if (typeof rawImageString === "string" && (rawImageString.startsWith("[") || rawImageString.startsWith("{"))) {
        const parsed = JSON.parse(rawImageString);
        if (Array.isArray(parsed) && parsed.length > 0) {
          rawImageString = parsed[0];
        } else if (typeof parsed === "string") {
          rawImageString = parsed;
        }
      }
    } catch (e) {}

    let cleanStr = String(rawImageString);
    let firstUrl = cleanStr.split(",")[0].trim();
    firstUrl = firstUrl.replace(/[\[\]"'\\]/g, "").trim();

    if (firstUrl.startsWith("http:")) {
      firstUrl = firstUrl.replace(/^http:/i, "https:");
    }

    if (!firstUrl || firstUrl === "undefined" || firstUrl === "null") {
      return "/placeholder.png";
    }

    return firstUrl;
  }, [product?.image, product?.product_images]);

  const isVideo = useMemo(() => {
    return cleanProductImage?.match(/\.(mp4|webm|ogg|mov)$/i);
  }, [cleanProductImage]);

  const isCurrentVarOutOfStock = !selectedVar || selectedVar.stock <= 0;

  const variationsWithLabels = useMemo(() => {
    if (!product.product_variations || product.product_variations.length === 0) return [];

    return product.product_variations
      .map((v: any) => {
        const sizeLabel = v.attributes?.name || v.size?.name || "";
        const colorLabel = v.colors?.name || "";
        const displayLabel = [sizeLabel, colorLabel].filter(Boolean).join(" - ").trim();
        return { ...v, displayLabel };
      })
      .filter((v: any) => v.displayLabel.length > 0);
  }, [product.product_variations]);

  const handleWheel = (e: React.WheelEvent) => {
    if (scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      const isOverflowing = container.scrollWidth > container.clientWidth;
      if (isOverflowing) {
        e.stopPropagation();
        container.scrollLeft += e.deltaY;
      }
    }
  };

  const handleAddToCart = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();

      if (!userId) {
        toast.error("Please login to add items to cart");
        return;
      }

      if (isInCart) return router.push("/userinterface/cart");
      if (isCurrentVarOutOfStock) return toast.error("This variant is out of stock");

      setLoading(true);
      const { error } = await supabase.from("cart").insert([
        {
          user_id: userId,
          product_id: product.id,
          variation_id: selectedVar.id,
          quantity: 1,
        },
      ]);

      setLoading(false);
      if (error) {
        console.error(error);
        toast.error("Could not add to cart");
      } else {
        setIsInCart(true);
        toast.success("Added to cart");
        window.dispatchEvent(new Event("cartUpdated"));
      }
    },
    [userId, isInCart, isCurrentVarOutOfStock, product.id, selectedVar, router]
  );

  const handleWishlist = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();

      if (!userId) {
        toast.error("Please login to save to wishlist");
        return;
      }

      setLoading(true);
      try {
        if (isWishlisted) {
          await supabase.from("wishlists").delete().eq("user_id", userId).eq("product_id", product.id);
          setIsWishlisted(false);
          toast.success("Removed from wishlist");
        } else {
          await supabase.from("wishlists").insert([{ user_id: userId, product_id: product.id }]);
          setIsWishlisted(true);
          toast.success("Added to wishlist");
        }
      } catch (err) {
        toast.error("Wishlist update failed");
      } finally {
        setLoading(false);
      }
    },
    [userId, isWishlisted, product.id]
  );

  // returnUrl is always supplied by the parent now; pathname is just a safety fallback.
  const currentUrl = returnUrl ?? pathname;

  const handleNavigate = () => {
    router.push(`/userinterface/product/${product.id}?returnUrl=${encodeURIComponent(currentUrl)}`);
  };

  // Canonical, query-free link — this is what gets shared (and what the
  // smart app banner uses to try to hand off into the installed app).
  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/userinterface/product/${product.id}` : "";

  return (
    <div
      onClick={handleNavigate}
      className="product-card group relative bg-white dark:bg-[#111] rounded-[1.5rem] p-3 border border-slate-100 dark:border-[#2a2a2a] hover:shadow-xl dark:hover:shadow-white/5 transition-all duration-500 cursor-pointer flex flex-col"
    >
      {/* Media Window Container */}
      <div
        className="relative w-full rounded-[1.1rem] overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100 dark:from-[#1c1c1c] dark:to-[#111] transition-colors duration-300"
        style={{ aspectRatio: "1/1" }}
      >
        {isVideo ? (
          <video
            ref={videoRef}
            src={cleanProductImage}
            className="w-full h-full object-contain"
            muted
            playsInline
            loop
            onMouseEnter={() => videoRef.current?.play()}
            onMouseLeave={() => {
              videoRef.current?.pause();
              videoRef.current!.currentTime = 0;
            }}
          />
        ) : (
          <OptimizedImage
            src={cleanProductImage}
            alt={product?.name || "Product Image"}
            fill
            priority={priority}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
            className="object-contain transition-transform group-hover:scale-105"
          />
        )}

        {isCurrentVarOutOfStock && (
          <div className="absolute top-3 right-3 z-10 bg-gray-100/90 dark:bg-[#222]/90 backdrop-blur-sm text-gray-600 dark:text-gray-300 text-[10px] font-bold uppercase px-3 py-1 rounded-sm border border-gray-200 dark:border-[#444] transition-colors duration-300">
            Out of Stock
          </div>
        )}
      </div>

      {/* Meta Text details panel layout */}
      <div className="pt-4 flex flex-col flex-1">
        {/* Phones: price under the name, so the name gets the full card width. */}
        <div className="flex flex-col sm:flex-row sm:justify-between items-start sm:gap-2 mb-1">
          <h3 className="text-sm font-black text-brand-blue dark:text-white uppercase truncate max-w-full sm:max-w-[70%] transition-colors duration-300">
            {product.name}
          </h3>

          <span
            className={`shrink-0 text-sm font-black ${
              isCurrentVarOutOfStock
                ? "text-red-400 line-through decoration-red-500"
                : "text-brand-blue dark:text-white transition-colors duration-300"
            }`}
          >
            ₹{selectedVar?.sale_price || selectedVar?.price || "N/A"}
          </span>
        </div>

        <p className="text-[10px] text-slate-400 dark:text-gray-400 line-clamp-2 mb-3 transition-colors duration-300">
          {product.description}
        </p>

        {/* VARIATIONS UI */}
        <div
          ref={scrollContainerRef}
          onWheel={handleWheel}
          onClick={(e) => e.stopPropagation()}
          className="flex gap-1 overflow-x-auto custom-mini-scroll mb-3 pb-1.5 min-h-[32px] items-center"
        >
          {variationsWithLabels.length > 0 ? (
            variationsWithLabels.map((v: any) => (
              <button
                key={v.id}
                data-selected={selectedVar?.id === v.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedVar(v);
                }}
                className={`text-[9px] font-bold px-2 py-1 rounded-md border transition-all relative whitespace-nowrap duration-300 ${
                  selectedVar?.id === v.id
                    ? v.stock <= 0
                      ? "bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-500 line-through"
                      : "bg-brand-blue dark:bg-white text-white dark:text-black border-brand-blue dark:border-white"
                    : v.stock <= 0
                    ? "bg-red-50 dark:bg-red-900/10 text-red-400 border-red-200 dark:border-red-900/50 line-through"
                    : "bg-white dark:bg-[#1a1a1a] text-slate-400 dark:text-gray-400 border-slate-200 dark:border-[#333] hover:border-slate-300 dark:hover:border-[#555]"
                }`}
              >
                {v.displayLabel}
              </button>
            ))
          ) : (
            <span className="text-[9px] font-medium px-2 py-1 rounded-md bg-slate-50 dark:bg-[#111] text-slate-400 dark:text-gray-500 border border-slate-100 dark:border-[#222] cursor-not-allowed select-none transition-colors duration-300">
              Standard Edition
            </span>
          )}
        </div>

        {/* FOOTER: Details + Action Buttons. On phones, show the Eye icon button inline with
            the other action icons so all 4 fit cleanly without overflowing; on sm+, show the
            "Eye Details" label on the left. */}
        <div className="mt-auto border-t dark:border-[#222] pt-3 flex justify-between items-center transition-colors duration-300">
          <span className="hidden sm:flex text-[10px] font-black uppercase text-slate-400 dark:text-gray-500 items-center gap-1 transition-colors duration-300">
            <Eye size={12} /> Details
          </span>

          <div className="flex items-center justify-between w-full sm:w-auto sm:justify-start sm:gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNavigate();
              }}
              aria-label="View details"
              title="View details"
              className="sm:hidden flex h-9 min-w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-brand-blue shadow-sm transition-colors duration-300 hover:bg-slate-100 dark:border-[#444] dark:bg-[#222] dark:text-white dark:hover:bg-[#333]"
            >
              <Eye size={16} />
            </button>
            <ShareButton
              url={shareUrl}
              title={product?.name}
              text={`Check out ${product?.name}`}
              variant="icon"
            />
            <button
              onClick={handleWishlist}
              disabled={loading}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#222] transition-colors duration-300"
            >
              <Heart size={16} className={isWishlisted ? "text-red-500 fill-red-500" : "text-slate-400 dark:text-gray-500"} />
            </button>
            <button
              onClick={handleAddToCart}
              disabled={isCurrentVarOutOfStock || loading}
              className={`p-1.5 rounded-full transition-colors duration-300 ${
                isInCart ? "bg-brand-gold text-white" : "hover:bg-slate-100 dark:hover:bg-[#222] text-brand-blue dark:text-white"
              }`}
            >
              <ShoppingBag size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Custom comparator: re-render only when the product itself, its stock status
// inputs, or its wishlist/cart membership actually change — not on every
// parent state change (loading toggles, other filters, etc).
function areEqual(prev: ProductCardProps, next: ProductCardProps) {
  return (
    prev.product === next.product &&
    prev.userId === next.userId &&
    prev.priority === next.priority &&
    prev.returnUrl === next.returnUrl &&
    prev.isWishlistedInitial === next.isWishlistedInitial &&
    prev.isInCartInitial === next.isInCartInitial &&
    prev.preferredSize === next.preferredSize
  );
}

export default memo(ProductCard, areEqual);