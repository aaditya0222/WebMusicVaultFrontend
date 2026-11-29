"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import {
  startShuffle,
  appendShuffleSongs,
  setShuffleMaxVisibleIndex,
  setShuffleCurrentIndex,
  clearShuffle,
} from "@/reduxSlices/shuffle.slice";
import { setLoading } from "@/reduxSlices/ui.slice";
import SongList from "@/components/SongList/SongList";
import SongListSkeleton from "@/components/SongList/SongListSkeleton";
import { getAllSongIds, getSongsByIds } from "@/services/song.services";
import {
  getPlaylistSongIds,
  getLikedSongIds,
} from "@/services/playlist.services";
import store from "@/store/store";
import { Shuffle, ListMusic, RefreshCw } from "lucide-react";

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

// Canonical key used to decide whether the saved session belongs to the
// source currently in the URL.
const sourceKeyOf = (source: ShuffleSource): string =>
  source.kind === "playlist"
    ? `playlist:${source.id}`
    : source.kind === "liked"
      ? `liked:${source.userId}`
      : "library";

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
  // The page's position lives in Redux (not refs) so it survives navigation.
  const maxVisibleIndex = useAppSelector(
    (state) => state.shuffle.maxVisibleIndex,
  );
  const currentIndex = useAppSelector((state) => state.shuffle.currentIndex);

  const searchParams = useSearchParams();
  const router = useRouter();
  const src = searchParams?.get("src") ?? null;
  const source = parseSource(src);
  const isLibrary = source.kind === "library";

  const orderRef = useRef<string[]>([]);
  const hydratedCountRef = useRef(0);
  const hydratingRef = useRef(false);
  // Bumped on every fresh session so an in-flight hydration batch from the
  // previous source can't append its songs to the new one.
  const sessionIdRef = useRef(0);
  // True only once init has finished populating songs/order for this source.
  // Stops the "grow window" effect from acting on the previous page's stale
  // tempSongs while a fresh session is still loading.
  const sessionReadyRef = useRef(false);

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
    const sessionId = sessionIdRef.current;
    const sourceAtStart = store.getState().shuffle.source;
    hydratingRef.current = true;
    setFetchingNext(true);
    try {
      const batch = order.slice(start, start + SHUFFLE_BATCH_SIZE);
      const nextSongs = await getSongsByIds(batch);
      // A different source started shuffling (same page, or a remount with a
      // different instance) while this batch was in flight — drop it instead
      // of polluting the new session.
      if (sessionId !== sessionIdRef.current) return;
      if (store.getState().shuffle.source !== sourceAtStart) return;
      const nextCount = start + batch.length;
      hydratedCountRef.current = nextCount;
      if (nextSongs.length > 0) dispatch(setTempSongs(nextSongs));
      // Always persist the cursor, even for an all-deleted batch, so a later
      // restore doesn't re-request the same empty range.
      dispatch(
        appendShuffleSongs({ songs: nextSongs, hydratedCount: nextCount }),
      );
    } catch (err) {
      console.error("Failed to hydrate next shuffle batch", err);
    } finally {
      hydratingRef.current = false;
      setFetchingNext(false);
    }
  }, [dispatch]);

  // ── Init: restore the saved session for this source, or shuffle fresh ──
  useEffect(() => {
    document.title = "Shuffle Mode | WmV";
    if (shouldFetchUser) return;
    dispatch(setSongsType("tempSongs"));
    let mounted = true;

    const init = async () => {
      let ready = false;
      try {
        sessionIdRef.current += 1; // invalidate any in-flight batch
        sessionReadyRef.current = false;
        setInitLoading(true);
        setInitError(false);
        setIsEmpty(false);

        // Re-parsed from the primitive `src` so this effect doesn't depend on
        // the per-render `source` object (which would loop forever).
        const parsedSource = parseSource(src);
        const parsedSourceKey = sourceKeyOf(parsedSource);

        // Read the saved session straight from the store — putting it in the
        // deps would re-run this effect on every hydration batch.
        const stored = store.getState().shuffle;
        const canRestore =
          stored.source === parsedSourceKey &&
          stored.orderIds.length > 0 &&
          stored.songs.length > 0;

        // ── Revisit: rebuild from state, no id fetch, no reshuffle ──
        if (canRestore) {
          orderRef.current = stored.orderIds;
          hydratedCountRef.current = stored.hydratedCount;
          dispatch(replaceTempSongs(stored.songs));
          dispatch(setPlayNextContext("tempSongs"));
          // Don't hijack playback that is already on this shuffle session
          // (e.g. the mini player kept playing while the user browsed away).
          const player = store.getState().player;
          const alreadyOnSessionSong =
            !!player.playingSong &&
            stored.songs.some((s) => s._id === player.playingSong?._id);
          if (!alreadyOnSessionSong) {
            const resume =
              stored.songs[stored.currentIndex] ?? stored.songs[0];
            dispatch(setPlayingSong(resume));
            dispatch(setPlaying(true));
            dispatch(setMiniPanelOpen(true));
          }
          ready = true;
          return;
        }

        // ── Fresh session ──
        // A different source (or "Shuffle again") replaces the saved session.
        // 1) Full id list for the selected source…
        const ids =
          parsedSource.kind === "playlist"
            ? await getPlaylistSongIds(parsedSource.id)
            : parsedSource.kind === "liked"
              ? await getLikedSongIds(parsedSource.userId)
              : await getAllSongIds();
        if (!mounted) return;
        if (ids.length === 0) {
          setIsEmpty(true);
          return;
        }

        // 2) …shuffled client-side — this order is the whole queue.
        const shuffled = shuffleIds(ids);
        orderRef.current = shuffled;
        hydratedCountRef.current = 0;

        // 3) Hydrate the first window.
        const firstBatch = shuffled.slice(0, SHUFFLE_BATCH_SIZE);
        const firstSongs = await getSongsByIds(firstBatch);
        if (!mounted) return;
        if (firstSongs.length === 0) {
          setIsEmpty(true);
          return;
        }
        hydratedCountRef.current = firstBatch.length;
        dispatch(replaceTempSongs(firstSongs));
        dispatch(setPlayNextContext("tempSongs"));
        dispatch(
          startShuffle({
            source: parsedSourceKey,
            orderIds: shuffled,
            songs: firstSongs,
            hydratedCount: firstBatch.length,
          }),
        );
        dispatch(setPlayingSong(firstSongs[0]));
        dispatch(setPlaying(true));
        dispatch(setMiniPanelOpen(true));
        ready = true;
      } catch (err) {
        console.error("Failed to start shuffle mode", err);
        if (mounted) setInitError(true);
      } finally {
        if (mounted) {
          sessionReadyRef.current = ready;
          setInitLoading(false);
        }
      }
    };
    init();

    return () => {
      mounted = false;
      // NOTE: tempSongs / the stored session are intentionally NOT cleared —
      // that is what lets the page restore itself on the next visit.
      dispatch(setExpandedPanelOpen(false));
      dispatch(setLoading(false));
    };
  }, [dispatch, shouldFetchUser, retryTick, hydrateNextBatch, src]);

  // ── Grow the visible window as playback advances, and keep the hydrated
  // buffer ≥ HYDRATE_AHEAD_THRESHOLD ahead of the playing position. ──
  const playingSongId = playingSong?._id;
  useEffect(() => {
    if (initLoading || !sessionReadyRef.current) return;
    if (!playingSongId || songs.length === 0) return;
    const currentIdx = songs.findIndex((s) => s._id === playingSongId);
    if (currentIdx === -1) return;
    // Only grow — going back to a previous song won't shrink the visible list
    if (currentIdx > maxVisibleIndex) {
      dispatch(setShuffleMaxVisibleIndex(currentIdx));
    }
    if (currentIdx !== currentIndex) {
      dispatch(setShuffleCurrentIndex(currentIdx));
    }

    const songsRemaining = songs.length - currentIdx - 1;
    const orderExhausted = hydratedCountRef.current >= orderRef.current.length;
    if (songsRemaining <= HYDRATE_AHEAD_THRESHOLD && !orderExhausted) {
      hydrateNextBatch();
    }
  }, [
    initLoading,
    playingSongId,
    songs,
    maxVisibleIndex,
    currentIndex,
    hydrateNextBatch,
    dispatch,
  ]);

  // "Shuffle again": drop the stored session and re-run init for this source
  // (fresh ids + fresh client-side shuffle).
  const handleReshuffle = () => {
    if (initLoading || fetchingNext) return;
    dispatch(clearShuffle());
    setRetryTick((t) => t + 1);
  };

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
        <div className="flex items-center gap-2">
          {!isLibrary && (
            <button
              type="button"
              onClick={() => router.push("/shuffle")}
              disabled={initLoading || fetchingNext}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold bg-white/5 border border-white/10 hover:bg-white/10 active:scale-95 disabled:opacity-50 disabled:pointer-events-none rounded-lg transition-all duration-150"
            >
              <Shuffle className="w-4 h-4" />
              Shuffle all songs
            </button>
          )}
          <button
            type="button"
            onClick={handleReshuffle}
            disabled={initLoading || fetchingNext}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-500 active:scale-95 active:bg-purple-700 disabled:opacity-50 disabled:pointer-events-none rounded-lg transition-all duration-150"
          >
            <RefreshCw className="w-4 h-4" />
            Shuffle again
          </button>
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
