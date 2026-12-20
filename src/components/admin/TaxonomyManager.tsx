import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Category, Tag } from '../../types';
import { adminApi } from '../../lib/api';
import { clientSlugify } from '../../lib/utils';

interface TaxonomyManagerProps {
  mode: 'categories' | 'tags';
  onChanged?: () => void;
}

export function TaxonomyManager({ mode, onChanged }: TaxonomyManagerProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'categories') {
        const res = await adminApi.listCategories();
        setCategories(res.categories);
      } else {
        const res = await adminApi.listTags();
        setTags(res.tags);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setConfirmDeleteId(null);
    setSuccess(null);
    load();
  }, [mode]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      if (mode === 'categories') {
        if (editingId) {
          await adminApi.updateCategory(editingId, {
            name: name.trim(),
            slug: slug.trim() || undefined,
            description: description.trim(),
          });
          setSuccess('Category updated.');
        } else {
          await adminApi.createCategory({
            name: name.trim(),
            slug: slug.trim() || undefined,
            description: description.trim(),
          });
          setSuccess('Category created.');
        }
      } else {
        if (editingId) {
          await adminApi.updateTag(editingId, {
            name: name.trim(),
            slug: slug.trim() || undefined,
          });
          setSuccess('Tag updated.');
        } else {
          await adminApi.createTag({
            name: name.trim(),
            slug: slug.trim() || undefined,
          });
          setSuccess('Tag created.');
        }
      }
      resetForm();
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setSuccess(null);
    try {
      if (mode === 'categories') {
        const res = await adminApi.deleteCategory(id);
        setSuccess(`Category deleted (any assigned articles moved to ${res.reassignedTo}).`);
      } else {
        await adminApi.deleteTag(id);
        setSuccess('Tag deleted.');
      }
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const items = mode === 'categories' ? categories : tags;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#111827]">
          {mode === 'categories' ? 'Categories' : 'Tags'}
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          {mode === 'categories'
            ? 'Organize published articles into editorial sections. URLs update automatically.'
            : 'Create cross-cutting topic labels to connect related essays.'}
        </p>
      </div>

      {error && (
        <div className="p-3 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-sm" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 text-xs text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-sm" role="status">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white border border-[#E5E7EB] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#111827]">
              {editingId ? `Edit ${mode === 'categories' ? 'Category' : 'Tag'}` : `Add New ${mode === 'categories' ? 'Category' : 'Tag'}`}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#374151]">Name</label>
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!editingId) setSlug(clientSlugify(e.target.value));
              }}
              placeholder={mode === 'categories' ? 'e.g., Architecture' : 'e.g., Climate Policy'}
              className="w-full min-h-[38px] px-3 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#374151]">URL Slug</label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="auto-generated-from-name"
              className="w-full min-h-[38px] px-3 text-xs font-mono border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          {mode === 'categories' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#374151]">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief editorial summary shown on category archive pages."
                className="w-full p-3 text-xs border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 rounded-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : editingId ? 'Save Changes' : `Add ${mode === 'categories' ? 'Category' : 'Tag'}`}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Slug</th>
                <th className="py-3 px-4 text-right">Articles</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center text-xs text-[#6B7280]">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 px-4 text-center text-xs text-[#6B7280]">
                    No {mode} created yet. Add one using the form on the left.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const itemDesc = 'description' in item && typeof item.description === 'string' ? item.description : '';
                  return (
                  <tr key={item.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111827]">{item.name}</p>
                      {itemDesc && (
                        <p className="text-xs text-[#6B7280] line-clamp-1 mt-0.5">{itemDesc}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#4B5563]">{item.slug}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#374151]">
                      {item.articleCount ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[#4B5563] hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="text-[#DC2626] font-semibold hover:underline cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setName(item.name);
                              setSlug(item.slug);
                              setDescription(itemDesc);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
