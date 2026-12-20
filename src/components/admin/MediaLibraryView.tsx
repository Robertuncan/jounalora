import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Grid, Image as ImageIcon, List, Search, Trash2, Upload, X } from 'lucide-react';
import type { MediaItem } from '../../types';
import { adminApi } from '../../lib/api';
import { formatBytes, formatShortDate } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';

interface MediaLibraryViewProps {
  onSelect?: (item: MediaItem) => void;
  pickerMode?: boolean;
  uploadOnlyMode?: boolean;
  onClosePicker?: () => void;
  onChanged?: () => void;
}

export function MediaLibraryView({
  onSelect,
  pickerMode = false,
  uploadOnlyMode = false,
  onClosePicker,
  onChanged,
}: MediaLibraryViewProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
    setNotice(null);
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
      setNotice(`Uploaded ${uploaded.length} image${uploaded.length === 1 ? '' : 's'} successfully.`);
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
      const res = await adminApi.updateMedia(selected.id, { altText: altDraft, caption: captionDraft });
      setItems((prev) => prev.map((m) => (m.id === selected.id ? res.media : m)));
      setSelected(res.media);
      setNotice('Image details saved.');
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
      setNotice('Media file deleted.');
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCopy = async (item: MediaItem) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${item.url}`);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const filtered = search.trim()
    ? items.filter((m) => `${m.originalName} ${m.altText} ${m.caption}`.toLowerCase().includes(search.toLowerCase()))
    : items;

  return (
    <div className={pickerMode ? 'bg-white flex flex-col h-full max-h-[82vh]' : 'space-y-4'}>
      <div className={`flex flex-wrap items-center justify-between gap-3 ${pickerMode ? 'p-4 border-b border-[#c3c4c7]' : ''}`}>
        <div className="flex items-center gap-3">
          <h2 className={pickerMode ? 'text-base font-semibold text-[#1d2327]' : 'text-[23px] font-normal text-[#1d2327]'}>
            {pickerMode ? 'Select or Upload Media' : uploadOnlyMode ? 'Upload New Media' : 'Media Library'}
          </h2>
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
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : 'Add New Media File'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!uploadOnlyMode && (
            <>
              <div className="flex border border-[#c3c4c7] bg-white rounded-[3px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 cursor-pointer ${viewMode === 'list' ? 'bg-[#dcdcde] text-[#1d2327]' : 'text-[#646970]'}`}
                  aria-label="List view"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 cursor-pointer ${viewMode === 'grid' ? 'bg-[#dcdcde] text-[#1d2327]' : 'text-[#646970]'}`}
                  aria-label="Grid view"
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#646970] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search media..."
                  className="pl-7 pr-2.5 py-1 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                />
              </div>
            </>
          )}
          {pickerMode && onClosePicker && (
            <button type="button" onClick={onClosePicker} className="p-1.5 text-[#646970] hover:text-[#1d2327] cursor-pointer" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 border-l-[#d63638] ${pickerMode ? 'mx-4 mt-3' : ''}`} role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 border-l-[#00a32a] ${pickerMode ? 'mx-4 mt-3' : ''}`} role="status">
          {notice}
        </div>
      )}

      {/* Upload Dropzone */}
      {(uploadOnlyMode || items.length === 0) && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          className={`bg-white border-2 border-dashed border-[#c3c4c7] p-10 text-center space-y-3 ${pickerMode ? 'mx-4 mt-4' : ''}`}
        >
          <ImageIcon className="w-8 h-8 mx-auto text-[#8c8f94]" strokeWidth={1.5} />
          <p className="text-base font-medium text-[#1d2327]">Drop image files to upload</p>
          <p className="text-xs text-[#646970]">JPEG, PNG, WebP, or GIF · Maximum upload file size: 8 MB.</p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="px-4 py-1.5 text-xs font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            {uploading ? 'Uploading...' : 'Select Files'}
          </button>
        </div>
      )}

      {!uploadOnlyMode && (
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${pickerMode ? 'flex-1 overflow-y-auto p-4' : ''}`}>
          <div className={selected ? 'lg:col-span-8' : 'lg:col-span-12'}>
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => <div key={i} className="aspect-square bg-[#dcdcde] animate-pulse" />)}
              </div>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-[#646970] py-6">No matching media items.</p>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {filtered.map((item) => {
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
                      className={`text-left bg-white border overflow-hidden cursor-pointer ${
                        isActive ? 'border-[#2271b1] ring-2 ring-[#2271b1]' : 'border-[#c3c4c7] hover:border-[#2271b1]'
                      }`}
                    >
                      <div className="aspect-square bg-[#f0f0f1] overflow-hidden">
                        <SafeImage src={item.url} alt={item.altText || item.originalName} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-2">
                        <p className="text-[11px] font-medium text-[#1d2327] truncate">{item.originalName}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white border border-[#c3c4c7] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#c3c4c7]">
                      <th className="py-2 px-3 font-semibold">File</th>
                      <th className="py-2 px-3 font-semibold">Type</th>
                      <th className="py-2 px-3 font-semibold text-right">Size</th>
                      <th className="py-2 px-3 font-semibold text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f0f1]">
                    {filtered.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => {
                          setSelected(item);
                          setAltDraft(item.altText);
                          setCaptionDraft(item.caption);
                        }}
                        className={`cursor-pointer ${selected?.id === item.id ? 'bg-[#f0f6fc]' : 'hover:bg-[#f6f7f7]'}`}
                      >
                        <td className="py-2 px-3 flex items-center gap-2.5">
                          <div className="w-10 h-10 bg-[#f0f0f1] shrink-0 overflow-hidden">
                            <SafeImage src={item.url} alt={item.originalName} className="w-full h-full object-cover" />
                          </div>
                          <span className="font-medium text-[#2271b1] truncate max-w-xs">{item.originalName}</span>
                        </td>
                        <td className="py-2 px-3 font-mono text-[#50575e]">{item.mimeType}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#50575e]">{formatBytes(item.size)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#50575e]">{formatShortDate(item.uploadedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selected && (
            <aside className="lg:col-span-4 bg-white border border-[#c3c4c7] p-4 space-y-3 self-start">
              <div className="aspect-[4/3] bg-[#f0f0f1] border border-[#dcdcde] overflow-hidden">
                <SafeImage src={selected.url} alt={selected.altText || selected.originalName} className="w-full h-full object-contain" />
              </div>
              <div className="text-xs text-[#50575e] space-y-0.5">
                <p className="font-semibold text-[#1d2327] break-all">{selected.originalName}</p>
                <p className="font-mono tabular-nums">{selected.mimeType} · {formatBytes(selected.size)} · {formatShortDate(selected.uploadedAt)}</p>
              </div>
              <div className="flex gap-1.5">
                <input readOnly value={selected.url} className="flex-1 min-w-0 px-2 py-1 text-xs font-mono bg-[#f6f7f7] border border-[#c3c4c7] rounded-[3px]" />
                <button type="button" onClick={() => handleCopy(selected)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#c3c4c7] bg-white rounded-[3px] cursor-pointer">
                  {copiedId === selected.id ? <Check className="w-3 h-3 text-[#00a32a]" /> : <Copy className="w-3 h-3" />}
                  {copiedId === selected.id ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="space-y-2 pt-2 border-t border-[#f0f0f1] text-xs">
                <input value={altDraft} onChange={(e) => setAltDraft(e.target.value)} placeholder="Alt text" className="w-full px-2 py-1.5 border border-[#8c8f94] rounded-[3px]" />
                <textarea rows={2} value={captionDraft} onChange={(e) => setCaptionDraft(e.target.value)} placeholder="Caption" className="w-full p-2 border border-[#8c8f94] rounded-[3px]" />
                <button type="button" disabled={savingMeta} onClick={handleSaveMeta} className="w-full py-1.5 bg-[#f6f7f7] border border-[#c3c4c7] hover:bg-[#f0f0f1] font-medium rounded-[3px] cursor-pointer">
                  {savingMeta ? 'Saving...' : 'Update Details'}
                </button>
              </div>
              {pickerMode && onSelect && (
                <button
                  type="button"
                  onClick={() => onSelect({ ...selected, altText: altDraft, caption: captionDraft })}
                  className="w-full py-2 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
                >
                  Select Image
                </button>
              )}
              <div className="pt-2 border-t border-[#f0f0f1]">
                {confirmDeleteId === selected.id ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#b32d2e] font-medium">Delete permanently?</span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setConfirmDeleteId(null)} className="cursor-pointer">Cancel</button>
                      <button type="button" onClick={() => handleDelete(selected.id)} className="text-[#b32d2e] font-semibold cursor-pointer">Delete</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmDeleteId(selected.id)} className="inline-flex items-center gap-1 text-xs text-[#b32d2e] hover:underline cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" /> Delete permanently
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
