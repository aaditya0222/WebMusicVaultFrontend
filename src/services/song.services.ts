import api from "../lib/api";
import store from "@/store/store";
import { setLoading } from "@/reduxSlices/ui.slice";

export interface SongPalette {
  vibrant?: string | null;
  muted?: string | null;
  darkVibrant?: string | null;
  lightVibrant?: string | null;
}

export interface Song {
  _id: string;
  title: string;
  fileUrl: string;
  duration: number;
  artist: string;
  isLiked: boolean;
  coverImageUrl: string | undefined;
  palette?: SongPalette;
  searchScore?: number;
  owner: {
    _id: string;
    username: string;
  };
}

export interface songsReturnType {
  songs: Song[];
  hasMoreSongs: boolean;
  nextCursor: cursorT;
}

interface getSongsParams {
  limit?: number;
  cursor?: cursorT;
  sortBy?: sortByT;
  sortOrder?: sortOrderT;
}
interface searchParams {
  limit?: number;
  cursor?: cursorT | string;
  query: string;
  sortBy?: sortByT;
  sortOrder?: sortOrderT;
}

export type SongChanges = {
  songId: string;
} & Partial<{
  title: string;
  artist: string;
  coverImage: File;
  removeCoverImage: boolean;
}>;

const getSongs = async ({
  limit = 10,
  cursor,
  sortOrder = "desc",
  sortBy = "createdAt",
}: getSongsParams): Promise<songsReturnType> => {
  const response = await api.get<apiResponse<songsReturnType>>(`/song`, {
    params: {
      limit,
      cursor: JSON.stringify(cursor),
      sortOrder,
      sortBy,
    },
    timeout: 1000 * 100,
  });
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to fetch songs");
  }
  return response.data.data;
};

const deleteSong = async (id: string): Promise<null> => {
  const response = await api.delete(`song/${id}`);
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to delete the song");
  }
  // Backend responds with data: null on success (song.controller's
  // deleteSongById wraps null in ApiResponse), so the return type is null.
  return response.data.data as null;
};

const getSongsLength = async (): Promise<number> => {
  const response = await api.get(`/public/about`);
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to get songs length");
  }
  return response.data.totalNumOfSongs;
};

const getSongWithId = async (id: string): Promise<Song> => {
  const response = await api.get(`/song/${id}`);
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to get song with songId");
  }
  return response.data.data;
};
const toggleAddToFav = async (
  id: string,
): Promise<{ songId: string; isLiked: boolean }> => {
  const response = await api.post(`/like/${id}/toggle`);
  if (response.data.status !== 200) {
    throw new Error(
      response.data.message ||
      "There was a error while adding song to favourites",
    );
  }
  return { songId: id, isLiked: response.data.data };
};
//without debounce
const searchSong = async ({
  limit = 10,
  cursor,
  query,
  sortOrder = "asc",
  sortBy = "createdAt",
}: searchParams): Promise<songsReturnType> => {
  const response = await api.get<apiResponse<songsReturnType>>(`/song`, {
    params: {
      query,
      limit,
      cursor: JSON.stringify(cursor),
      sortBy,
      sortOrder,
    },
    timeout: 1000 * 100,
  });
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to fetch songs");
  }
  return response.data.data;
};

const uploadSong = async (
  entry: {
    file: File;
    title: string;
    artist: string;
    coverImage?: File;
  },
  signal?: AbortSignal,
): Promise<Song> => {
  const formData = new FormData();
  formData.append("song", entry.file);
  if (entry.title.trim()) formData.append("title", entry.title.trim());
  if (entry.artist.trim()) formData.append("artist", entry.artist.trim());
  if (entry.coverImage) formData.append("coverImage", entry.coverImage);

  const response = await api.post<apiResponse<Song>>("/song", formData, {
    timeout: 1000 * 300,
    signal,
  });

  if (response.data.status !== 201) {
    throw new Error(response.data.message || "Upload failed");
  }
  return response.data.data;
};

const updateSong = async (changes: SongChanges): Promise<Song> => {
  const formData = new FormData();
  if (changes.title?.trim()) formData.append("title", changes.title.trim());
  if (changes.artist?.trim()) formData.append("artist", changes.artist.trim());
  if (changes.coverImage) formData.append("coverImage", changes.coverImage);
  if (changes.removeCoverImage) formData.append("removeCoverImage", "true");
  const response = await api.patch<apiResponse<Song>>(
    `/song/${changes.songId}`,
    formData,
    {
      timeout: 1000 * 300,
    },
  );

  if (response.data.status !== 200) {
    store.dispatch(setLoading(false));
    throw new Error(
      response.data.message || "There was a problem while updating the song",
    );
  }

  return response.data.data;
};

const getPinnedSongs = async (): Promise<Song[] | []> => {
  const response = await api.get(`/song/pinned`);
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to get pinned songs");
  }
  return response.data.data;
};

const togglePinSong = async (id: string, pin: boolean): Promise<string> => {
  const response = pin
    ? await api.put(`/song/${id}/pin`)
    : await api.delete(`/song/${id}/pin`);

  if (response.data.status !== 200) {
    throw new Error(
      response.data.message || `Failed to ${pin ? "pin" : "unpin"} song`,
    );
  }

  return response.data.message || (pin ? "Pinned song" : "Unpinned song");
};

// ── Shuffle feed (see backend/errors.md contract table) ─────────────────────
// All song ids in the DB, newest-first (ids-only projection). The client
// shuffles this list itself and hydrates pages of ≤25 via getSongsByIds —
// one cheap ids query upfront instead of unbounded random batches.
const getAllSongIds = async (): Promise<string[]> => {
  const response = await api.get("/song/ids");
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to get song ids");
  }
  return response.data.data.songIds;
};

// Hydrate a specific set of songs. The backend returns them in the EXACT
// request order, so the client's shuffled order is preserved. Ids that no
// longer exist (deleted songs) are silently dropped — the response may be
// shorter than the request; callers must not assume counts match.
const getSongsByIds = async (songIds: string[]): Promise<Song[]> => {
  const response = await api.post("/song/by-ids", { songIds });
  if (response.data.status !== 200) {
    throw new Error(response.data.message || "Failed to get songs by ids");
  }
  return response.data.data.songs;
};

export {
  getSongs,
  deleteSong,
  searchSong,
  getSongsLength,
  toggleAddToFav,
  getSongWithId,
  uploadSong,
  updateSong,
  getPinnedSongs,
  togglePinSong,
  getAllSongIds,
  getSongsByIds,
};
