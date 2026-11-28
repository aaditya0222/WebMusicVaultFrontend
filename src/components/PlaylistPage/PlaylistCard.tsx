// PlaylistCard.tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ListMusic, Music2, Pencil, User } from "lucide-react";
import { LinkPending } from "@/components/ui/link-pending";
import type { Playlist } from "@/services/playlist.services";
import { useAppDispatch, useAppSelector } from "@/store/hook";
import {
  setMountEditPlaylistModal,
  setActionPlaylist,
  setAuthPromptString,
  setMountAuthPromptModal,
} from "@/reduxSlices/ui.slice";

const PlaylistCard: React.FC<{ playlist: Playlist; showEdit?: boolean }> = ({
  playlist,
  showEdit = true,
}) => {
  const dispatch = useAppDispatch();
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const pathname = usePathname();

  const fromMore = pathname === "/playlist/more";

  const route = playlist.isDefault
    ? `/liked-songs/${playlist._id}`
    : `/playlist/${playlist._id}${fromMore ? "?from=more" : ""}`;

  const handleEditClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!accessToken) {
      dispatch(setAuthPromptString("edit playlists"));
      dispatch(setMountAuthPromptModal(true));
      return;
    }
    dispatch(setActionPlaylist(playlist));
    dispatch(setMountEditPlaylistModal(true));
  };

  return (
    <div className="relative w-full rounded-xl bg-[#6b30c2]/40 border border-white/10 hover:bg-[#6b30c2]/60 hover:border-purple-400/30 active:scale-[0.99] active:bg-[#6b30c2]/70 transition-all duration-150 cursor-pointer group">
      {/* Real <Link>: Next prefetches the route + its loading.tsx while the
          card is on screen, so the skeleton paints the moment it's clicked.
          Also gives middle-click / open-in-new-tab for free. */}
      <Link
        href={route}
        prefetch
        // Remember the list this card was opened from. The query string is
        // the primary signal; this is a fallback for the detail page's back
        // button (more → playlist, otherwise playlist).
        onClick={() => {
          try {
            sessionStorage.setItem("wmw:playlist-from", pathname);
          } catch {
            // storage disabled (private mode) — the query param still works
          }
        }}
        aria-label={`Open playlist: ${playlist.name}`}
        className={`w-full text-left flex items-center gap-4 px-4 py-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60 focus-visible:ring-inset ${
          playlist.isDefault ? "" : "pr-14"
        }`}
      >
        <div className="w-11 h-11 rounded-lg bg-purple-600 flex items-center justify-center shrink-0 group-hover:bg-purple-500 transition-colors">
          <ListMusic className="w-5 h-5 text-white" aria-hidden="true" />
        </div>

        <div className="flex flex-col flex-1 min-w-0">
          <span className="font-semibold text-white truncate">
            {playlist.name}
          </span>
          <div className="flex items-center gap-3 mt-0.5">
            <span className="flex items-center gap-1 text-xs text-purple-300">
              <User className="w-3 h-3" aria-hidden="true" />
              {playlist.owner.username}
            </span>
            <span className="flex items-center gap-1 text-xs text-purple-300">
              <Music2 className="w-3 h-3" aria-hidden="true" />
              {playlist.songs} songs
            </span>
          </div>
        </div>

        {/* The edit pencil owns the top-right corner on personal playlists,
            so the hover chevron only appears on default playlists where it
            can never collide with it. */}
        {playlist.isDefault && (
          <span
            className="text-purple-400 text-lg opacity-0 group-hover:opacity-100 transition-opacity"
            aria-hidden="true"
          >
            →
          </span>
        )}
        {/* Instant feedback while the route compiles/loads — loading.tsx can
            only appear once the server responds. */}
        <LinkPending variant="overlay" label="Opening playlist" />
      </Link>

      {/* showEdit=false for other users' playlists (e.g. /playlist/more) —
          the edit pencil must only appear on playlists you can actually edit. */}
      {showEdit && !playlist.isDefault && (
        <button
          type="button"
          onClick={handleEditClick}
          aria-label={`Edit playlist: ${playlist.name}`}
          title="Edit playlist"
          className="absolute top-2 right-2 flex items-center justify-center w-8 h-8 rounded-lg bg-white/5 border border-white/10 text-purple-200/80 hover:text-white hover:bg-purple-600/40 active:scale-95 active:bg-purple-600/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60 transition-all duration-150 shrink-0"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default PlaylistCard;
