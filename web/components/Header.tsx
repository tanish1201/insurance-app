"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Bell, { useDismiss } from "./Bell";

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx="8" fill="#2457D6" />
      <path d="M16 7l8 3v6c0 5-3.5 8.5-8 9.5C11.5 24.5 8 21 8 16v-6z" fill="#fff" />
      <path d="M12.5 16.2l2.4 2.4 4.6-4.8" stroke="#2457D6" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const icon = (d: string, s = 20) => (
  <svg aria-hidden width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const CART = "M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21.5 7H6M9 21h.01M18 21h.01";

export default function Header() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const userRef = useRef<HTMLDivElement>(null);
  const userBtn = useRef<HTMLButtonElement>(null);
  const isCustomer = user?.role === "customer";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Cart badge: refresh on mount and on every route change.
  useEffect(() => {
    if (!isCustomer) return;
    let live = true;
    api<{ items: unknown[] }>("/cart")
      .then((r) => live && setCartCount(r.items?.length ?? 0))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isCustomer, pathname]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu]);

  const closeUser = useCallback((esc: boolean) => {
    setUserMenu(false);
    if (esc) userBtn.current?.focus();
  }, []);
  useDismiss(userRef, userMenu, closeUser);

  const links =
    user?.role === "insurer"
      ? [{ href: "/insurer", label: "Dashboard" }]
      : [
          { href: "/#quote", label: "Get quotes" },
          { href: "/advisor", label: "AI Advisor" },
          { href: "/documents", label: "Policy docs" },
          { href: "/compare", label: "Compare" },
          ...(user ? [{ href: "/my-policies", label: "My policies" }] : []),
        ];
  const isActive = (href: string) => {
    const path = href.split("#")[0];
    return path !== "/" && (pathname === path || pathname.startsWith(`${path}/`));
  };

  const logout = () => {
    signOut();
    setMenu(false);
    setUserMenu(false);
    setCartCount(0);
    router.push("/");
  };

  const initials = user?.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <header
      className={`sticky top-0 z-20 border-b bg-white/85 backdrop-blur-md transition-[box-shadow,border-color] duration-200 ${
        scrolled || menu ? "border-line shadow-sm" : "border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 rounded-lg text-lg font-bold tracking-tight text-ink">
          <Logo />
          InsureAI
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="Main">
          {links.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "text-primary" : "text-muted hover:bg-bg hover:text-ink"
                }`}
              >
                {l.label}
                <span
                  aria-hidden
                  className={`absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-primary transition-transform duration-200 ${active ? "scale-x-100" : "scale-x-0"}`}
                />
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          {isCustomer && (
            <Link
              href="/cart"
              aria-label={`Cart${cartCount ? `, ${cartCount} ${cartCount === 1 ? "item" : "items"}` : ""}`}
              aria-current={pathname === "/cart" ? "page" : undefined}
              className={`relative rounded-lg p-2 transition-colors hover:bg-bg ${pathname === "/cart" ? "text-primary" : "text-ink"}`}
            >
              {icon(CART)}
              {cartCount > 0 && (
                <span key={cartCount} className="animate-fade-up absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                  {cartCount > 9 ? "9+" : cartCount}
                </span>
              )}
            </Link>
          )}
          {user && <Bell />}
          {user ? (
            <div className="relative hidden md:block" ref={userRef}>
              <button
                ref={userBtn}
                type="button"
                onClick={() => setUserMenu((o) => !o)}
                aria-expanded={userMenu}
                aria-haspopup="true"
                className="ml-1 flex items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-2 text-sm font-medium text-ink transition-colors hover:bg-bg"
              >
                <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full bg-ai text-xs font-bold text-primary-hover">{initials}</span>
                <span className="max-w-32 truncate">{user.name}</span>
                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`text-muted transition-transform ${userMenu ? "rotate-180" : ""}`}>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              {userMenu && (
                <div className="absolute right-0 z-30 mt-2 w-60 origin-top-right rounded-2xl border border-line bg-white p-2 shadow-xl transition duration-200 starting:-translate-y-1 starting:scale-95 starting:opacity-0 motion-reduce:transition-none">
                  <div className="px-3 py-2">
                    <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                    <span className="mt-1.5 inline-block rounded-full bg-bg px-2 py-0.5 text-xs font-semibold capitalize text-ink">{user.role}</span>
                  </div>
                  <div className="my-1 h-px bg-line" />
                  <Link
                    href={user.role === "insurer" ? "/insurer" : "/my-policies"}
                    onClick={() => setUserMenu(false)}
                    className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-bg"
                  >
                    {user.role === "insurer" ? "Dashboard" : "My policies"}
                  </Link>
                  <button type="button" onClick={logout} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-danger hover:bg-danger-bg">
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="ml-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover">
              Log in
            </Link>
          )}
          <button
            type="button"
            className="rounded-lg p-2 text-ink hover:bg-bg md:hidden"
            aria-label="Menu"
            aria-expanded={menu}
            aria-controls="mobile-nav"
            onClick={() => setMenu((m) => !m)}
          >
            {icon(menu ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16", 22)}
          </button>
        </div>
      </div>
      <div
        id="mobile-nav"
        inert={!menu}
        className={`grid transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none md:hidden ${menu ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <nav className="overflow-hidden" aria-label="Mobile">
          <div className="flex flex-col gap-0.5 border-t border-line px-4 py-2">
            {user && (
              <div className="flex items-center gap-3 px-2 py-3">
                <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-ai text-sm font-bold text-primary-hover">{initials}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                  <p className="text-xs capitalize text-muted">{user.role}</p>
                </div>
              </div>
            )}
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMenu(false)}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={`rounded-lg px-2 py-3 text-sm font-medium ${isActive(l.href) ? "bg-ai text-primary-hover" : "text-ink hover:bg-bg"}`}
              >
                {l.label}
              </Link>
            ))}
            {user && (
              <button type="button" onClick={logout} className="rounded-lg px-2 py-3 text-left text-sm font-semibold text-danger hover:bg-danger-bg">
                Log out
              </button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
