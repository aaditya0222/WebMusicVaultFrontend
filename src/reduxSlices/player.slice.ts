import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { Song } from "../services/song.services";
import { login, signup, clearAuth } from "./auth.slice";

export type repeatType = "repeat" | "noRepeat" | "single";

// Hard cap on the Play Next queue.
export const MAX_UP_NEXT_QUEUE_SIZE = 15;

export type playNextContextType = "songs" | "tempSongs";

interface PlayerState {
  playing: boolean;
  playingSong: Song | null;
  duration: number;
  currentTime: number;
  expandedPanelOpen: boolean;
  expandedPanelTrigger: number;
  miniPanelOpen: boolean;
  repeat: repeatType;
  shuffle: boolean;
  upNextQueue: Song[];
  upNextIds: string[];
  shuffleOrderIds: string[];
  shufflePlayedIds: string[];
  playNextContext: playNextContextType | null;
}

const initialState: PlayerState = {
  playing: false,
  playingSong: null,
  duration: 0,
  currentTime: 0,
  expandedPanelOpen: false,
  expandedPanelTrigger: 0,
  miniPanelOpen: false,
  repeat: "repeat",
  shuffle: false,
  upNextQueue: [],
  upNextIds: [],
  shuffleOrderIds: [],
  shufflePlayedIds: [],
  playNextContext: null,
};

const playerSlice = createSlice({
  name: "player",
  initialState,
  reducers: {
    setPlaying: (state, action: PayloadAction<boolean>) => {
      state.playing = action.payload;
    },
    setPlayingSong: (state, action: PayloadAction<Song | null>) => {
      state.playingSong = action.payload;
    },
    setDuration: (state, action: PayloadAction<number>) => {
      state.duration = action.payload;
    },
    setCurrentTime: (state, action: PayloadAction<number>) => {
      state.currentTime = action.payload;
    },
    setExpandedPanelOpen: (state, action: PayloadAction<boolean>) => {
      state.expandedPanelOpen = action.payload;
    },
    setExpandedPanelTrigger: (state) => {
      state.expandedPanelTrigger += 1;
    },
    setMiniPanelOpen: (state, action: PayloadAction<boolean>) => {
      state.miniPanelOpen = action.payload;
    },
    setRepeat: (state, action: PayloadAction<repeatType>) => {
      state.repeat = action.payload;
    },
    setShuffle: (state) => {
      state.shuffle = !state.shuffle;
    },

    addToPlayNext: (state, action: PayloadAction<Song>) => {
      if (state.upNextQueue.length >= MAX_UP_NEXT_QUEUE_SIZE) return;
      if (state.upNextQueue.some((s) => s._id === action.payload._id)) return;
      if (state.playingSong?._id === action.payload._id) return;
      state.upNextQueue.push(action.payload);
      state.upNextIds.push(action.payload._id);
    },
    dequeueUpNext: (state) => {
      state.upNextQueue.shift();
      state.upNextIds.shift();
    },
    removeFromUpNext: (state, action: PayloadAction<string>) => {
      state.upNextQueue = state.upNextQueue.filter(
        (s) => s._id !== action.payload,
      );
      state.upNextIds = state.upNextIds.filter((id) => id !== action.payload);
    },
    clearPlayNext: (state) => {
      state.upNextQueue = [];
      state.upNextIds = [];
    },
    // Rebuild the queue from freshly fetched songs after a reload, MERGING
    // with anything the user queued meanwhile (their adds win, persisted
    // entries that are still missing get prepended), capped at the limit.
    mergeRestoredUpNext: (state, action: PayloadAction<Song[]>) => {
      const existingIds = new Set(state.upNextQueue.map((s) => s._id));
      const restored = action.payload.filter((s) => !existingIds.has(s._id));
      const merged = [...restored, ...state.upNextQueue].slice(
        0,
        MAX_UP_NEXT_QUEUE_SIZE,
      );
      state.upNextQueue = merged;
      state.upNextIds = merged.map((s) => s._id);
    },
    // Mark which context the queue belongs to. If the context changes
    // (i.e. a different page's song starts playing), the queue resets and
    // belongs to the new context.
    setPlayNextContext: (state, action: PayloadAction<playNextContextType>) => {
      if (state.playNextContext !== action.payload) {
        state.upNextQueue = [];
        state.upNextIds = [];
        state.playNextContext = action.payload;
      }
    },
    // Fresh shuffle pass: replace the order AND reset the played set.
    setShuffleOrder: (state, action: PayloadAction<string[]>) => {
      state.shuffleOrderIds = action.payload;
      state.shufflePlayedIds = [];
    },
    // Keep the order in step with the live song list (prune vanished ids,
    // effect has already woven new ones in). The played set is only pruned
    // of vanished ids — played songs STAY played within this pass.
    updateShuffleOrder: (state, action: PayloadAction<string[]>) => {
      const valid = new Set(action.payload);
      state.shuffleOrderIds = action.payload;
      state.shufflePlayedIds = state.shufflePlayedIds.filter((id) =>
        valid.has(id),
      );
    },
    // Mark a pick as played. The order itself is untouched — eligibility is
    // computed from this set.
    markShufflePlayed: (state, action: PayloadAction<string>) => {
      if (!state.shufflePlayedIds.includes(action.payload)) {
        state.shufflePlayedIds.push(action.payload);
      }
    },
  },
  extraReducers: (builder) => {
    const clearPlayerState = (state: PlayerState) => {
      state.playing = false;
      state.playingSong = null;
      state.duration = 0;
      state.currentTime = 0;
      state.expandedPanelOpen = false;
      state.miniPanelOpen = false;
      state.upNextQueue = [];
      state.upNextIds = [];
      state.shuffleOrderIds = [];
      state.shufflePlayedIds = [];
      state.playNextContext = null;
    };

    builder
      .addCase(login, clearPlayerState)
      .addCase(signup, clearPlayerState)
      .addCase(clearAuth, clearPlayerState);
  },
});

export const {
  setPlaying,
  setPlayingSong,
  setDuration,
  setCurrentTime,
  setExpandedPanelOpen,
  setExpandedPanelTrigger,
  setRepeat,
  setShuffle,
  setMiniPanelOpen,
  addToPlayNext,
  dequeueUpNext,
  removeFromUpNext,
  clearPlayNext,
  mergeRestoredUpNext,
  setPlayNextContext,
  setShuffleOrder,
  updateShuffleOrder,
  markShufflePlayed,
} = playerSlice.actions;

export default playerSlice.reducer;
