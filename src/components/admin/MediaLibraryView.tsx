import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import type { MediaItem } from '../../types';
import { adminApi } from '../../lib/api';
import { formatBytes, formatShortDate } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';

interface MediaLibraryViewProps {
  onSelect?: (item: MediaItem) => void;
  pickerMode?: boolean;
  onClosePicker?: () => void;
  onChanged?: () => void;
}

export function MediaLibraryView({
  onSelect,
  pickerMode = false,
  onClosePicker,
  onChanged,
}: MediaLibraryViewProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [altDraft, setAltDraft] = useState('');
  const [captionDraft, setCaptionDraft] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listMedia();
      setItems(res.media);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load media library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded: MediaItem[] = [];
      for (const file of Array.from(fileList)) {
        const res = await adminApi.uploadMedia(file);
        uploaded.push(res.media);
      }
      setItems((prev) => [...uploaded, ...prev]);
      if (uploaded[0]) {
        setSelected(uploaded[0]);
        setAltDraft(uploaded[0].altText);
        setCaptionDraft(uploaded[0].caption);
      }
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveMeta = async () => {
    if (!selected) return;
    setSavingMeta(true);
    setError(null);
    try {
      const res = await adminApi.updateMedia(selected.id, {
        altText: altDraft,
        caption: captionDraft,
      });
      setItems((prev) => prev.map((m) => (m.id === selected.id ? res.media : m)));
      setSelected(res.media);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save metadata.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await adminApi.deleteMedia(id);
      setItems((prev) => prev.filter((m) => m.id !== id));
      if (selected?.id === id) setSelected(null);
      setConfirmDeleteId(null);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCopy = async (item: MediaItem) => {
    try {
      const fullUrl = `${window.location.origin}${item.url}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className={pickerMode ? 'bg-white flex flex-col h-full max-h-[82vh]' : 'space-y-6'}>
      <div className={`flex flex-wrap items-center justify-between gap-4 ${pickerMode ? 'p-5 border-b border-[#E5E7EB]' : ''}`}>
        <div>
          <h2 className="text-xl font-semibold text-[#111827]">
            {pickerMode ? 'Select or Upload Image' : 'Media Library'}
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            JPEG, PNG, WebP, or GIF up to 8 MB each. Validated server-side.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172E6E] disabled:opacity-60 rounded-sm cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : 'Upload Images'}
          </button>
          {pickerMode && onClosePicker && (
            <button
              type="button"
              onClick={onClosePicker}
              className="p-2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
              aria-label="Close media picker"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className={`text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] p-3 rounded-sm ${pickerMode ? 'mx-5 mt-4' : ''}`} role="alert">
          {error}
        </div>
      )}

      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 ${pickerMode ? 'flex-1 overflow-y-auto p-5' : ''}`}>
        <div className={selected ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="aspect-square bg-[#E5E7EB] animate-pulse" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFiles(e.dataTransfer.files);
              }}
              className="border border-dashed border-[#D1D5DB] bg-white p-12 text-center space-y-3"
            >
              <ImageIcon className="w-8 h-8 mx-auto text-[#9CA3AF]" strokeWidth={1.5} />
              <p className="text-sm font-medium text-[#111827]">No uploaded images yet</p>
              <p className="text-xs text-[#6B7280]">
                Drop images here or click Upload Images to build your journal media library.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {items.map((item) => {
                const isActive = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setAltDraft(item.altText);
                      setCaptionDraft(item.caption);
                      setConfirmDeleteId(null);
                    }}
                    className={`group text-left bg-white border transition-colors overflow-hidden cursor-pointer ${
                      isActive ? 'border-[#1E3A8A] ring-1 ring-[#1E3A8A]' : 'border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <div className="aspect-square bg-[#F3F4F6] overflow-hidden">
                      <SafeImage src={item.url} alt={item.altText || item.originalName} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-medium text-[#111827] truncate">{item.originalName}</p>
                      <p className="text-[11px] font-mono tabular-nums text-[#6B7280] mt-0.5">
                        {formatBytes(item.size)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selected && (
          <aside className="lg:col-span-4 bg-white border border-[#E5E7EB] p-4 space-y-4 self-start">
            <div className="aspect-[4/3] bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden">
              <SafeImage src={selected.url} alt={selected.altText || selected.originalName} className="w-full h-full object-contain" />
            </div>

            <div className="space-y-1 text-xs text-[#4B5563]">
              <p className="font-semibold text-[#111827] break-all">{selected.originalName}</p>
              <p className="font-mono tabular-nums">
                {selected.mimeType} · {formatBytes(selected.size)} · {formatShortDate(selected.uploadedAt)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={selected.url}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#F9FAFB] border border-[#E5E7EB] rounded-sm"
              />
              <button
                type="button"
                onClick={() => handleCopy(selected)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#D1D5DB] hover:bg-[#F3F4F6] rounded-sm cursor-pointer"
              >
                {copiedId === selected.id ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === selected.id ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#F3F4F6]">
              <div>
                <label className="block text-[11px] font-semibold text-[#374151] mb-1">Alt Text (SEO)</label>
                <input
                  value={altDraft}
                  onChange={(e) => setAltDraft(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#374151] mb-1">Caption</label>
                <textarea
                  rows={2}
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <button
                type="button"
                disabled={savingMeta}
                onClick={handleSaveMeta}
                className="w-full py-2 text-xs font-semibold text-[#111827] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-sm cursor-pointer"
              >
                {savingMeta ? 'Saving...' : 'Save Image Details'}
              </button>
            </div>

            {pickerMode && onSelect && (
              <button
                type="button"
                onClick={() => onSelect({ ...selected, altText: altDraft, caption: captionDraft })}
                className="w-full py-2.5 text-xs font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer"
              >
                Use Selected Image
              </button>
            )}

            <div className="pt-2 border-t border-[#F3F4F6]">
              {confirmDeleteId === selected.id ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#991B1B] font-medium">Delete permanently?</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 border border-[#D1D5DB] rounded-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(selected.id)}
                      className="px-2.5 py-1 bg-[#DC2626] text-white font-semibold rounded-sm cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selected.id)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#DC2626] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete File
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
