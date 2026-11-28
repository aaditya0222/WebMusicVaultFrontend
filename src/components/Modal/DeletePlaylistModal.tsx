"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hook";
import { setMountDeletePlaylistModal } from "@/reduxSlices/ui.slice";
import { fadeInPanel, fadeOutPanel } from "@/lib/animations";
import { X, ListMusic, Trash2 } from "lucide-react";
import { deletePlaylist } from "@/services/playlist.services";
import { removePlaylist } from "@/reduxSlices/song.slice";
import { showToast } from "@/hooks/useToast";
import getApiErrorMessage from "@/utils/getApiErrorMessage";

// Confirmation sheet for deleting a playlist (owner playlists only — the
// delete button never renders for default playlists). On success the cached
// playlists list is pruned in Redux and the user is sent back to /playlist.
const DeletePlaylistModal = () => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);

  const mountDeletePlaylistModal = useAppSelector(
    (state) => state.ui.mountDeletePlaylistModal,
  );
  const playlist = useAppSelector((state) => state.ui.actionPlaylist);

  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!mountDeletePlaylistModal || !playlist) return;
    if (panelRef.current) {
      fadeInPanel(panelRef.current);
    }
  }, [mountDeletePlaylistModal, playlist]);

  const handleClose = () => {
    if (deleting) return; // don't yank the sheet mid-request
    if (!panelRef.current) {
      dispatch(setMountDeletePlaylistModal(false));
      return;
    }
    fadeOutPanel(panelRef.current, () => {
      dispatch(setMountDeletePlaylistModal(false));
    });
  };

  const handleConfirm = async () => {
    if (deleting || !playlist) return;
    setDeleting(true);
    try {
      await deletePlaylist(playlist._id);
      dispatch(removePlaylist(playlist._id));
      showToast({
        message: `Playlist "${playlist.name}" deleted`,
        type: "success",
      });
      dispatch(setMountDeletePlaylistModal(false));
      router.push("/playlist");
    } catch (err) {
      // One toast per failure: null means the axios interceptor already
      // showed this status (403/404/429/500) with the backend's message.
      const message = getApiErrorMessage(
        err,
        "Couldn't delete the playlist. Please try again.",
      );
      if (message) showToast({ message, type: "error" });
      setDeleting(false);
    }
  };

  if (!mountDeletePlaylistModal || !playlist) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-110 mobile-no-blur"
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        style={{ transform: "translateY(100%)", opacity: 0 }}
        className="fixed bottom-0 left-0 w-full max-w-md mx-auto right-0 bg-gradient-to-tr from-purple-900/95 via-purple-800/95 to-purple-700/95 border-t border-white/10 rounded-t-2xl shadow-[0_-8px_30px_rgba(0,0,0,0.4)] text-white z-120 py-4 px-4 lg:rounded-2xl lg:bottom-6 gpu-hint"
      >
        {/* Drag handle (mobile affordance) */}
        <div className="flex justify-center mb-3 lg:hidden">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* Panel Top Header Controls */}
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-400/20 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5 text-red-300" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-purple-200/70 tracking-[0.2em] uppercase font-medium">
                Playlists
              </span>
              <h2 className="text-base font-bold text-white leading-tight">
                Delete Playlist
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <hr className="border-white/10 mb-4" />

        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-lg bg-purple-600 flex items-center justify-center shrink-0">
            <ListMusic className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{playlist.name}</p>
            <p className="text-xs text-purple-300">
              {playlist.songs} song{playlist.songs === 1 ? "" : "s"} ·{" "}
              {playlist.status === "public" ? "Public" : "Private"}
            </p>
          </div>
        </div>

        <p className="text-sm text-purple-200/80 mb-5">
          This permanently deletes the playlist. The songs themselves are{" "}
          <span className="text-white font-medium">not deleted</span> — they
          stay in your library. This can&apos;t be undone.
        </p>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={deleting}
            className="flex-1 px-4 py-2.5 text-sm font-bold rounded-xl bg-white/10 hover:bg-white/20 active:scale-[0.98] active:bg-white/25 disabled:opacity-40 disabled:active:scale-100 transition-all duration-150"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={deleting}
            aria-label={`Delete playlist ${playlist.name}`}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.98] active:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 transition-all duration-150"
          >
            {deleting ? (
              <i className="ri-loader-2-line text-lg animate-spin" />
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                Delete
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
};

export default DeletePlaylistModal;
