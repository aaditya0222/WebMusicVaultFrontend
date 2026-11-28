"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hook";
import { usePlaySong } from "@/hooks/usePlaySong";
import {
  setTempSongs,
  replaceTempSongs,
  setSongsType,
} from "@/reduxSlices/song.slice";
import {
  setPlaying,
  setExpandedPanelOpen,
  setPlayingSong,
  setMiniPanelOpen,
  setPlayNextContext,
} from "@/reduxSlices/player.slice";
import { setLoading } from "@/reduxSlices/ui.slice";
import SongList from "@/components/SongList/SongList";
import SongListSkeleton from "@/components/SongList/SongListSkeleton";
import { getAllSongIds, getSongsByIds } from "@/services/song.services";
import {
  getPlaylistSongIds,
  getLikedSongIds,
} from "@/services/playlist.services";
import { Shuffle, ListMusic } from "lucide-react";

// Fisher–Yates: unbiased in-place shuffle of the id order.
const shuffleIds = (ids: string[]): string[] => {
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};

// ?src= decides whose songs the shuffle draws from:
//   (none)         → the whole library (guest-safe)
//   playlist:<id>  → one playlist (backend guard: owner-or-public)
//   liked:<userId> → a user's favourites (guests may fetch the OWNER's)
type ShuffleSource =
  | { kind: "library" }
  | { kind: "playlist"; id: string }
  | { kind: "liked"; userId: string };

const parseSource = (src: string | null): ShuffleSource => {
  const [kind, id] = (src ?? "").split(":");
  if (kind === "playlist" && id) return { kind: "playlist", id };
  if (kind === "liked" && id) return { kind: "liked", userId: id };
  return { kind: "library" };
};

const SHUFFLE_BATCH_SIZE = 25; // backend /song/by-ids cap
const HYDRATE_AHEAD_THRESHOLD = 5; // refill when ≤5 unplayed songs remain

const ShufflePlayer: React.FC = () => {
  const dispatch = useAppDispatch();
  const loading = useAppSelector((state) => state.ui.loading);
  const playing = useAppSelector((state) => state.player.playing);
  const playingSong = useAppSelector((state) => state.player.playingSong);
  const deleting = useAppSelector((state) => state.ui.deleting);

  const songs = useAppSelector((state) => state.song.tempSongs);
  const shouldFetchUser = useAppSelector((state) => state.auth.shouldFetchUser);

  const searchParams = useSearchParams();
  const src = searchParams?.get("src") ?? null;
  const source = parseSource(src);

  const orderRef = useRef<string[]>([]);
  const hydratedCountRef = useRef(0);
  const hydratingRef = useRef(false);

  // Tracks the highest song index the user has reached — only grows, never shrinks
  const [maxVisibleIndex, setMaxVisibleIndex] = useState(0);
  const [initLoading, setInitLoading] = useState(true);
  const [initError, setInitError] = useState(false);
  const [isEmpty, setIsEmpty] = useState(false);
  const [fetchingNext, setFetchingNext] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const { handlePlayClick } = usePlaySong();

  // Consume the next ≤25 ids from the shuffled order and append them to the
  // buffer. by-ids answers in request order (order preserved) and silently
  // drops deleted ids (response may be shorter — advance by requested count).
  const hydrateNextBatch = useCallback(async (): Promise<void> => {
    if (hydratingRef.current) return;
    const order = orderRef.current;
    const start = hydratedCountRef.current;
    if (start >= order.length) return;
    hydratingRef.current = true;
    setFetchingNext(true);
    try {
      const batch = order.slice(start, start + SHUFFLE_BATCH_SIZE);
      const nextSongs = await getSongsByIds(batch);
      hydratedCountRef.current = start + batch.length;
      if (nextSongs.length > 0) {
        dispatch(setTempSongs(nextSongs));
      }
    } catch (err) {
      console.error("Failed to hydrate next shuffle batch", err);
    } finally {
      hydratingRef.current = false;
      setFetchingNext(false);
    }
  }, [dispatch]);

  // ── Init: fetch the source's ids, shuffle, hydrate first window, auto-play ──
  useEffect(() => {
    document.title = "Shuffle Mode | WmV";
    if (shouldFetchUser) return;
    dispatch(setSongsType("tempSongs"));
    let mounted = true;
    const init = async () => {
      try {
        setInitLoading(true);
        setInitError(false);
        setIsEmpty(false);

        // 1) Full id list for the selected source…
        const ids =
          source.kind === "playlist"
            ? await getPlaylistSongIds(source.id)
            : source.kind === "liked"
              ? await getLikedSongIds(source.userId)
              : await getAllSongIds();
        if (!mounted) return;
        if (ids.length === 0) {
          setIsEmpty(true);
          return;
        }

        // 2) …shuffled client-side — this order is the whole queue.
        orderRef.current = shuffleIds(ids);
        hydratedCountRef.current = 0;

        // 3) Hydrate the first window.
        const firstBatch = orderRef.current.slice(0, SHUFFLE_BATCH_SIZE);
        const firstSongs = await getSongsByIds(firstBatch);
        if (!mounted) return;
        hydratedCountRef.current = firstBatch.length;
        dispatch(replaceTempSongs(firstSongs));
        dispatch(setPlayNextContext("tempSongs"));
        if (firstSongs.length === 0) {
          setIsEmpty(true);
          return;
        }
        dispatch(setPlayingSong(firstSongs[0]));
        setMaxVisibleIndex(0); // start by showing only the first song
        dispatch(setPlaying(true));
        dispatch(setMiniPanelOpen(true));
      } catch (err) {
        console.error("Failed to start shuffle mode", err);
        if (mounted) setInitError(true);
      } finally {
        if (mounted) setInitLoading(false);
      }
    };
    init();

    return () => {
      mounted = false;
      dispatch(replaceTempSongs([]));
      dispatch(setExpandedPanelOpen(false));
      dispatch(setLoading(false));
    };
  }, [dispatch, shouldFetchUser, retryTick, hydrateNextBatch, src]);

  // ── Grow the visible window as playback advances, and keep the hydrated
  // buffer ≥ HYDRATE_AHEAD_THRESHOLD ahead of the playing position. ──
  useEffect(() => {
    if (!playingSong || songs.length === 0) return;
    const currentIdx = songs.findIndex((s) => s._id === playingSong._id);
    if (currentIdx === -1) return;
    // Only grow — going back to a previous song won't shrink the visible list
    setMaxVisibleIndex((prev) => Math.max(prev, currentIdx));

    const songsRemaining = songs.length - currentIdx - 1;
    const orderExhausted = hydratedCountRef.current >= orderRef.current.length;
    if (songsRemaining <= HYDRATE_AHEAD_THRESHOLD && !orderExhausted) {
      hydrateNextBatch();
    }
  }, [playingSong?._id, songs, hydrateNextBatch]);

  const subtitle =
    source.kind === "playlist"
      ? "Shuffling this playlist"
      : source.kind === "liked"
        ? "Shuffling favourites"
        : "Shuffling the whole library";

  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
        <div>
          <h2 className="text-3xl font-extrabold text-white tracking-tight leading-tight">
            🔀 Shuffle Mode
          </h2>
          <p className="text-sm text-purple-200/70 mt-1">{subtitle}</p>
        </div>
      </div>

      {/* Song List */}
      {initLoading ? (
        <SongListSkeleton rows={10} />
      ) : initError ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <Shuffle className="w-10 h-10 text-red-300/60" />
          <p className="text-red-300 text-sm">
            Couldn&apos;t start shuffle mode. Please check your connection and
            try again.
          </p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="px-4 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-500 active:scale-95 active:bg-purple-700 rounded-lg transition-all duration-150"
          >
            Retry
          </button>
        </div>
      ) : isEmpty ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <div className="w-16 h-16 rounded-2xl bg-purple-600/20 border border-white/10 flex items-center justify-center">
            <ListMusic className="w-8 h-8 text-purple-300/80" />
          </div>
          <p className="text-white/60 text-sm">Nothing to shuffle here yet.</p>
        </div>
      ) : (
        <SongList
          handlePlayClick={handlePlayClick}
          playing={playing}
          playingSong={playingSong}
          songs={songs.slice(0, maxVisibleIndex + 1)}
          isTemp={true}
        />
      )}

      {loading && (
        <p className="text-center mt-4 text-purple-200 whitespace-pre-line">
          <i className="ri-loader-2-line text-purple-300 text-6xl animate-spin inline-block" />
        </p>
      )}

      {fetchingNext && (
        <p className="text-center mt-4 text-purple-200">
          <i className="ri-loader-2-line text-purple-300 text-3xl animate-spin inline-block" />
        </p>
      )}

      {deleting && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-50">
          <i className="ri-loader-2-line text-purple-300 text-6xl animate-spin" />
        </div>
      )}
    </>
  );
};

export default ShufflePlayer;
