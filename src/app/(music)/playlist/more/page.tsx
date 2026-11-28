"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAppDispatch, useAppSelector } from "@/store/hook";
import PlaylistCard from "@/components/PlaylistPage/PlaylistCard";
import PlaylistSkeleton from "@/components/PlaylistPage/PlaylistPageSkeleton";
import { getMoreDefaultPlaylists } from "@/services/playlist.services";
import { setMorePlaylists } from "@/reduxSlices/song.slice";
import { ListMusic, Globe, ArrowLeft } from "lucide-react";
import { LinkPending } from "@/components/ui/link-pending";

// Owner's public playlists beyond the defaults shown on /playlist.
// The backend /playlist/more endpoint also returns isDefault playlists,
// so they are filtered here — those already live on the playlists page.
const MoreDefaultPlaylistsPage = () => {
  const dispatch = useAppDispatch();
  const shouldFetchUser = useAppSelector((state) => state.auth.shouldFetchUser);
  // Cached in Redux (not local state) so opening a playlist and coming back
  // reuses the list instead of refetching and flashing a skeleton.
  const playlists = useAppSelector((state) => state.song.morePlaylists);
  const [loading, setLoading] = useState(playlists.length === 0);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    document.title = "More Playlists | WmV";
    if (shouldFetchUser) return;

    if (playlists.length > 0) {
      setLoading(false);
      return;
    }

    const init = async () => {
      try {
        setError(false);
        setLoading(true);
        const data = await getMoreDefaultPlaylists();
        dispatch(setMorePlaylists(data.filter((p) => !p.isDefault)));
      } catch (err) {
        console.error(err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [shouldFetchUser, retryTick, dispatch, playlists.length]);

  return (
    <>
      {/* Header */}
      <div className="mb-3 sm:mb-6">
        <Link
          href="/playlist"
          aria-label="Back to Playlists"
          className="inline-flex items-center gap-2 text-purple-300 hover:text-white active:scale-95 active:text-white transition-all duration-150 mb-2 sm:mb-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          <span className="text-sm hidden sm:inline">Back to Playlists</span>
          <LinkPending label="Going back" />
        </Link>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-purple-600/25 border border-white/10 flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-purple-300" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-2xl font-bold tracking-tight truncate">
              More default playlists
            </h1>
            <p className="text-xs sm:text-sm text-purple-300/70 truncate">
              The vault owner&apos;s other public playlists
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <PlaylistSkeleton />
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <ListMusic className="w-10 h-10 text-red-300/60" />
          <p className="text-red-300 text-sm">
            Couldn&apos;t load playlists. Please check your connection and try
            again.
          </p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="px-4 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-500 active:scale-95 active:bg-purple-700 rounded-lg transition-all duration-150"
          >
            Retry
          </button>
        </div>
      ) : playlists.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <div className="w-16 h-16 rounded-2xl bg-purple-600/20 border border-white/10 flex items-center justify-center">
            <Globe className="w-8 h-8 text-purple-300/80" />
          </div>
          <p className="text-white/60 text-sm">Nothing more here yet.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {playlists.map((playlist) => (
            <li key={playlist._id}>
              {/* These belong to the vault owner, not the viewer — never
                  render the edit pencil. */}
              <PlaylistCard playlist={playlist} showEdit={false} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export default MoreDefaultPlaylistsPage;
