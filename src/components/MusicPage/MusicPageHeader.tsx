import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, Check } from "lucide-react";

interface MusicPageHeaderProps {
  sortBy: sortByT;
  sortOrder: sortOrderT;
  HandleSortBy: (value: sortByT, isTemp: boolean) => void;
  HandleSortOrder: (value: sortOrderT, isTemp: boolean) => void;
  isTemp?: boolean;
  showSort?: boolean;
  showSearch?: boolean;
  classname?: string;
}

const MusicHeader: React.FC<MusicPageHeaderProps> = ({
  sortBy,
  sortOrder,
  HandleSortBy,
  HandleSortOrder,
  isTemp = false,
  showSort = false,
  showSearch = true,
  classname,
}) => {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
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
    ...(isTemp ? [{ value: "relevance" as sortByT, label: "Relevance" }] : []),
    { value: "createdAt", label: "Date Added" },
    { value: "duration", label: "Duration" },
    { value: "title", label: "Title" },
    { value: "playCount", label: "Play Count" },
  ];

  return (
    <div
      className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 mb-4 mt-3 ${classname}`}
    >
      <div className="hidden lg:flex items-center gap-3">
        <h2 className="text-2xl font-extrabold text-white tracking-tight">
          Music Collection
        </h2>
        {showSort && (
          <div className="relative" ref={sortRef}>
            <button
              type="button"
              aria-label="Open sorting options"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((open) => !open)}
              className="h-9 px-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 text-sm text-zinc-200 hover:text-white hover:bg-white/10 active:scale-[0.98] transition-all duration-150"
            >
              <SlidersHorizontal size={16} className="text-zinc-400" />
              <span>Sort</span>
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
                      onClick={() => HandleSortBy(option.value, isTemp)}
                      className={`w-full h-9 px-2 rounded-lg flex items-center justify-between text-sm transition-colors ${
                        sortBy === option.value
                          ? "text-white bg-purple-600/30"
                          : "text-zinc-300 hover:text-white hover:bg-white/5"
                      }`}
                    >
                      <span>{option.label}</span>
                      {sortBy === option.value && (
                        <Check size={15} className="text-purple-300" />
                      )}
                    </button>
                  ))}
                </div>

                {sortBy !== "relevance" && (
                  <>
                    <p className="px-2 pt-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                      Order
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(["asc", "desc"] as sortOrderT[]).map((order) => (
                        <button
                          key={order}
                          type="button"
                          onClick={() => HandleSortOrder(order, isTemp)}
                          className={`h-9 rounded-lg text-sm font-medium transition-all ${
                            sortOrder === order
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
        )}
      </div>

      <div className="hidden lg:flex items-center gap-2">
        {showSearch && (
          <Link
            href="/search"
            aria-label="Search songs"
            className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/5 active:scale-95 border border-transparent hover:border-white/10 transition-all duration-150"
          >
            <Search size={18} />
          </Link>
        )}
      </div>
    </div>
  );
};

export default MusicHeader;
