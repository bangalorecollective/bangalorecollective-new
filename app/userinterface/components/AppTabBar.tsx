"use client";

import { Home, ShoppingBag, ShoppingCart, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/db/client";
import AuthModal from "./AuthModal";
import { useIsNativeApp } from "./useIsNativeApp";

const supabase = createClient();

// Bottom tab bar, shown only inside the Capacitor app on phone widths.
export default function AppTabBar() {
  const isNativeApp = useIsNativeApp();
  const pathname = usePathname() || "";
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Same session check as Header.tsx
  useEffect(() => {
    if (!isNativeApp) return;
    supabase.auth.getSession().then(({ data }) => setIsAuthenticated(!!data.session));
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
    });
    return () => authListener.subscription.unsubscribe();
  }, [isNativeApp]);

  // Same cart count as Header.tsx (refreshes on the "cartUpdated" event)
  useEffect(() => {
    if (!isNativeApp) return;
    const fetchCartCount = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) {
        setCartCount(0);
        return;
      }
      const { count, error } = await supabase
        .from("cart")
        .select("*", { count: "exact", head: true })
        .eq("user_id", session.user.id);
      if (error) return;
      setCartCount(count || 0);
    };
    fetchCartCount();
    window.addEventListener("cartUpdated", fetchCartCount);
    return () => window.removeEventListener("cartUpdated", fetchCartCount);
  }, [isNativeApp, isAuthenticated]);

  if (!isNativeApp) return null;

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const tabClass = (active: boolean) =>
    `flex-1 flex flex-col items-center justify-center gap-0.5 h-14 text-[10px] font-bold tracking-wide transition-colors ${
      active ? "text-brand-gold dark:text-amber-500" : "text-slate-500 dark:text-slate-400"
    }`;

  const accountActive = isActive("/userinterface/order");

  return (
    <>
      <nav
        className="bc-app-tabbar lg:hidden fixed bottom-0 left-0 right-0 z-[55] flex bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl border-t border-slate-200/70 dark:border-slate-800/70"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="App navigation"
      >
        <Link prefetch={false} href="/userinterface/home" className={tabClass(isActive("/userinterface/home"))}>
          <Home size={22} />
          <span>Home</span>
        </Link>
        <Link prefetch={false} href="/userinterface/Gproducts" className={tabClass(isActive("/userinterface/Gproducts"))}>
          <ShoppingBag size={22} />
          <span>Shop</span>
        </Link>
        <Link prefetch={false} href="/userinterface/cart" className={tabClass(isActive("/userinterface/cart"))}>
          <span className="relative">
            <ShoppingCart size={22} />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[9px] font-black rounded-full flex items-center justify-center shadow-sm">
                {cartCount}
              </span>
            )}
          </span>
          <span>Cart</span>
        </Link>
        <button
          type="button"
          onClick={() => (isAuthenticated ? router.push("/userinterface/order") : setIsAuthModalOpen(true))}
          className={tabClass(accountActive)}
        >
          <User size={22} />
          <span>Account</span>
        </button>
      </nav>
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
}
