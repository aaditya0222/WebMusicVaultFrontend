"use client";
import { useState, useRef, useLayoutEffect } from "react";
import { setNavHeight } from "@/reduxSlices/ui.slice";
import { useAppDispatch, useAppSelector } from "@/store/hook";
import { logout } from "@/services/auth.services";
import { clearAuth } from "@/reduxSlices/auth.slice";
import { useRouter, usePathname } from "next/navigation";
import {
  Home,
  Search,
  ListMusic,
  Shuffle,
  MoreHorizontal,
  Info,
  CircleUser,
  CloudUpload,
  LogOut,
  LogIn,
  UserPlus,
  SlidersHorizontal,
  Check,
} from "lucide-react";
import AppLogo from "./AppLogo";
import Link from "next/link";
import { toastList } from "@/utils/toastList";
import { handleSortBy, handleSortOrder } from "@/utils/songUtils";

const bottomNavItems = [
  { name: "Music", to: "/", icon: Home },
  { name: "Playlist", to: "/playlist", icon: ListMusic },
  { name: "About", to: "/about", icon: Info },
  { name: "Shuffle", to: "/shuffle", icon: Shuffle },
];

const moreRoutes = [
  { name: "Upload", to: "/upload", icon: CloudUpload },
  { name: "Profile", to: "/me", icon: CircleUser },
];

const Navbar = () => {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const [moreOpen, setMoreOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const sortBy = useAppSelector((state) => state.song.sortBy);
  const sortOrder = useAppSelector((state) => state.song.sortOrder);
  const tempSortBy = useAppSelector((state) => state.song.tempSortBy);
  const tempSortOrder = useAppSelector((state) => state.song.tempSortOrder);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement | null>(null);
  const isTempSort = pathname === "/search";
  const activeSortBy = isTempSort ? tempSortBy : sortBy;
  const activeSortOrder = isTempSort ? tempSortOrder : sortOrder;

  const isSearchActive = pathname === "/search";

  const handleLogout = async () => {
    try {
      await logout();
      toastList.loggedOut();
    } catch {
      toastList.genericError(
        "Logout failed on the server, but you're signed out here.",
      );
    } finally {
      dispatch(clearAuth());
      setMoreOpen(false);
      router.replace("/login");
    }
  };

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const updateHeight = () => {
      if (navRef.current) dispatch(setNavHeight(navRef.current.offsetHeight));
    };
    updateHeight();
    window.addEventListener("resize", updateHeight);
    return () => window.removeEventListener("resize", updateHeight);
  }, [dispatch]);

  useLayoutEffect(() => {
    if (!sortOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!sortRef.current?.contains(event.target as Node)) {
        setSortOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSortOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sortOpen]);

  const sortOptions: Array<{ value: sortByT; label: string }> = [
    ...(isTempSort
      ? [{ value: "relevance" as sortByT, label: "Relevance" }]
      : []),
    { value: "createdAt", label: "Date Added" },
    { value: "duration", label: "Duration" },
    { value: "title", label: "Title" },
    { value: "playCount", label: "Play Count" },
  ];

  return (
    <>
      {/* ── Top navbar — mobile only (hidden on lg where sidebar takes over) ── */}
      <nav
        className="lg:hidden bg-[#1a0635] border-b border-purple-500/10 sticky top-0 z-50 rounded-b-xl"
        ref={navRef}
      >
        <div className="max-w-7xl mx-auto px-5 py-3 flex items-center justify-between">
          <AppLogo />

          <div className="flex items-center gap-2">
            <Link
              href="/search"
              aria-label="Search songs"
              className={`h-9 w-9 flex items-center justify-center rounded-lg transition-all duration-150 active:scale-95 ${
                isSearchActive
                  ? "text-white bg-purple-600/40"
                  : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <Search size={24} />
            </Link>

            <div className="relative" ref={sortRef}>
              <button
                type="button"
                aria-label="Open sorting options"
                aria-expanded={sortOpen}
                onClick={() => setSortOpen((open) => !open)}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/5 active:scale-95 transition-all duration-150"
              >
                <SlidersHorizontal size={24} />
              </button>

              {sortOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 z-[80] rounded-xl border border-purple-500/20 bg-[#17142b] shadow-2xl shadow-black/50 p-3">
                  <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    Sort by
                  </p>
                  <div className="space-y-0.5">
                    {sortOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() =>
                          handleSortBy(option.value, dispatch, isTempSort)
                        }
                        className={`w-full h-9 px-2 rounded-lg flex items-center justify-between text-sm transition-colors ${
                          activeSortBy === option.value
                            ? "text-white bg-purple-600/30"
                            : "text-zinc-300 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        <span>{option.label}</span>
                        {activeSortBy === option.value && (
                          <Check size={15} className="text-purple-300" />
                        )}
                      </button>
                    ))}
                  </div>

                  {activeSortBy !== "relevance" && (
                    <>
                      <p className="px-2 pt-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                        Order
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {(["asc", "desc"] as sortOrderT[]).map((order) => (
                          <button
                            key={order}
                            type="button"
                            onClick={() =>
                              handleSortOrder(order, dispatch, isTempSort)
                            }
                            className={`h-9 rounded-lg text-sm font-medium transition-all ${
                              activeSortOrder === order
                                ? "bg-purple-600 text-white"
                                : "bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            {order === "asc" ? "Asc" : "Desc"}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* ── Mobile bottom nav ── */}
      <>
        {moreOpen && (
          <div
            className="fixed inset-0 z-[110]"
            onClick={() => setMoreOpen(false)}
          >
            <div
              className="absolute bottom-16 left-0 right-0 mx-4 bg-[#1a0635] border border-purple-500/20 rounded-2xl shadow-[0_-4px_30px_rgba(0,0,0,0.5)] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {moreRoutes.map(({ name, to, icon: Icon }) => (
                <Link
                  key={to}
                  href={to}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 px-5 py-4 text-sm text-zinc-300 hover:bg-purple-500/10 active:bg-purple-500/20 border-b border-purple-500/10 transition-colors group"
                >
                  <Icon className="w-4 h-4 text-purple-300/60 group-hover:text-purple-300 transition-colors" />
                  {name}
                </Link>
              ))}
              {accessToken ? (
                <button
                  onClick={handleLogout}
                  className="w-full text-left flex items-center gap-3 px-5 py-4 text-sm text-red-400 hover:bg-red-950/20 active:bg-red-950/40 transition-colors group"
                >
                  <LogOut className="w-4 h-4 text-red-400/60 group-hover:text-red-400 transition-colors" />
                  Logout
                </button>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 px-5 py-4 text-sm text-zinc-300 hover:bg-purple-500/10 active:bg-purple-500/20 border-b border-purple-500/10 transition-colors group"
                  >
                    <LogIn className="w-4 h-4 text-purple-300/60 group-hover:text-purple-300 transition-colors" />
                    Login
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 px-5 py-4 text-sm text-zinc-300 hover:bg-purple-500/10 active:bg-purple-500/20 border-b border-purple-500/10 transition-colors group"
                  >
                    <UserPlus className="w-4 h-4 text-purple-300/60 group-hover:text-purple-300 transition-colors" />
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        )}

        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#1a0635] border-t border-purple-500/20">
          <div className="flex items-center justify-around px-2 py-2">
            {bottomNavItems.map(({ name, to, icon: Icon }) => {
              const isActive = pathname === to;
              return (
                <Link
                  key={to}
                  href={to}
                  className="flex flex-col items-center gap-1 px-4 py-1 rounded-xl transition-all duration-150 active:scale-95 active:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60"
                >
                  <Icon
                    size={22}
                    className={`transition-colors ${isActive ? "text-white" : "text-white/40"}`}
                    strokeWidth={isActive ? 2.5 : 1.8}
                  />
                  <span
                    className={`text-[10px] font-medium transition-colors ${isActive ? "text-white" : "text-white/40"}`}
                  >
                    {name}
                  </span>
                  {isActive && (
                    <span className="w-1 h-1 rounded-full bg-orange-400" />
                  )}
                </Link>
              );
            })}

            <button
              onClick={() => setMoreOpen(!moreOpen)}
              aria-label={moreOpen ? "Close menu" : "Open more options"}
              aria-expanded={moreOpen}
              className="flex flex-col items-center gap-1 px-4 py-1 rounded-xl transition-all duration-150 active:scale-95 active:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60"
            >
              <MoreHorizontal
                size={22}
                className={`transition-colors ${moreOpen ? "text-white" : "text-white/40"}`}
                strokeWidth={moreOpen ? 2.5 : 1.8}
              />
              <span
                className={`text-[10px] font-medium transition-colors ${moreOpen ? "text-white" : "text-white/40"}`}
              >
                More
              </span>
              {moreOpen && (
                <span className="w-1 h-1 rounded-full bg-orange-400" />
              )}
            </button>
          </div>
        </div>
      </>
    </>
  );
};

export default Navbar;
