import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { Song } from "../services/song.services";
import { login, signup, clearAuth } from "./auth.slice";
import {
  setTempSongLikedBy,
  updateSong as updateSongInRedux,
  deleteSong as deleteSongInRedux,
} from "./song.slice";

// The shuffle PAGE's session, kept in Redux so leaving /shuffle and coming
// back restores the exact same list instead of re-fetching ids and
// reshuffling. The session can belong to ANY source — the whole library, one
// playlist, or a user's liked songs — and it stays consistent until the user
// intentionally reshuffles (or shuffles a different source).
export interface ShuffleSessionState {
  // Canonical source key: "library" | "playlist:<id>" | "liked:<userId>".
  // Null = no saved session yet.
  source: string | null;
  // Full shuffled id order (the queue).
  orderIds: string[];
  // How many of orderIds have already been turned into Song objects.
  hydratedCount: number;
  // The hydrated songs (mirror of what /shuffle has fetched so far).
  songs: Song[];
  // Highest song index the user has reached (only grows).
  maxVisibleIndex: number;
  // Index of the song currently playing / last played.
  currentIndex: number;
}

const initialState: ShuffleSessionState = {
  source: null,
  orderIds: [],
  hydratedCount: 0,
  songs: [],
  maxVisibleIndex: 0,
  currentIndex: 0,
};

const shuffleSlice = createSlice({
  name: "shuffle",
  initialState,
  reducers: {
    // Fresh pass: replace the whole saved session (any source).
    startShuffle: (
      state,
      action: PayloadAction<{
        source: string;
        orderIds: string[];
        songs: Song[];
        hydratedCount: number;
      }>,
    ) => {
      state.source = action.payload.source;
      state.orderIds = action.payload.orderIds;
      state.songs = action.payload.songs;
      state.hydratedCount = action.payload.hydratedCount;
      state.maxVisibleIndex = 0;
      state.currentIndex = 0;
    },
    // Append the next hydrated batch (dedup guards against a re-run batch).
    appendShuffleSongs: (
      state,
      action: PayloadAction<{ songs: Song[]; hydratedCount: number }>,
    ) => {
      const seen = new Set(state.songs.map((s) => s._id));
      for (const song of action.payload.songs) {
        if (seen.has(song._id)) continue;
        state.songs.push(song);
        seen.add(song._id);
      }
      state.hydratedCount = action.payload.hydratedCount;
    },
    setShuffleMaxVisibleIndex: (state, action: PayloadAction<number>) => {
      if (state.maxVisibleIndex !== action.payload) {
        state.maxVisibleIndex = action.payload;
      }
    },
    setShuffleCurrentIndex: (state, action: PayloadAction<number>) => {
      if (state.currentIndex !== action.payload) {
        state.currentIndex = action.payload;
      }
    },
    // Drop the saved session (used by "Shuffle again", or on auth changes).
    clearShuffle: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(login, () => initialState)
      .addCase(signup, () => initialState)
      .addCase(clearAuth, () => initialState)
      // Keep the saved session in step with the live song data, otherwise a
      // revisit would show stale like state / titles / deleted songs.
      .addCase(setTempSongLikedBy, (state, action) => {
        const song = state.songs.find((s) => s._id === action.payload.songId);
        if (song) song.isLiked = action.payload.isLiked;
      })
      .addCase(updateSongInRedux, (state, action) => {
        const { songId, title, artist, coverImageUrl, removeCoverImage } =
          action.payload;
        const song = state.songs.find((s) => s._id === songId);
        if (!song) return;
        if (title) song.title = title;
        if (artist) song.artist = artist;
        if (
          removeCoverImage ||
          coverImageUrl === null ||
          coverImageUrl === ""
        ) {
          song.coverImageUrl = undefined;
        } else if (coverImageUrl) {
          song.coverImageUrl = coverImageUrl;
        }
      })
      .addCase(deleteSongInRedux, (state, action) => {
        // Only drop it from the hydrated songs — keep it in orderIds so the
        // hydration cursor stays aligned (by-ids silently skips vanished ids).
        state.songs = state.songs.filter((s) => s._id !== action.payload);
      });
  },
});

export const {
  startShuffle,
  appendShuffleSongs,
  setShuffleMaxVisibleIndex,
  setShuffleCurrentIndex,
  clearShuffle,
} = shuffleSlice.actions;

export default shuffleSlice.reducer;
