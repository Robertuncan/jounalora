import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { AppearanceSettings, MenuItem, PublicThemeId, SiteSettings } from '../../types';
import { adminApi } from '../../lib/api';

interface AppearanceManagerProps {
  subView: 'themes' | 'menus' | 'customize';
  onUpdated: () => void;
}

const THEMES: Array<{
  id: PublicThemeId;
  name: string;
  desc: string;
  swatches: string[];
}> = [
  {
    id: 'broadsheet',
    name: 'Broadsheet Classic',
    desc: 'Crisp pure white canvas with antique charcoal serif typography and deep lapis links.',
    swatches: ['#FFFFFF', '#F8F7F4', '#171614', '#1E3A8A'],
  },
  {
    id: 'archival',
    name: 'Archival Paper',
    desc: 'Warm museum alabaster paper tones inspired by classic literary quarterlies and monographs.',
    swatches: ['#F7F4EE', '#EEE9E0', '#1C1917', '#78350F'],
  },
  {
    id: 'modern-ink',
    name: 'Modern Ink',
    desc: 'Gallery-minimal light gray surface with stark ink black headlines and high contrast.',
    swatches: ['#FAFAFA', '#F1F1F1', '#0A0A0A', '#14532D'],
  },
];

export function AppearanceManager({ subView, onUpdated }: AppearanceManagerProps) {
  const [appearance, setAppearance] = useState<AppearanceSettings | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [newPath, setNewPath] = useState('');

  useEffect(() => {
    Promise.all([adminApi.getAppearance(), adminApi.getSettings()])
      .then(([appRes, setRes]) => {
        setAppearance(appRes.appearance);
        setSettings(setRes.settings);
      })
      .catch(() => {});
  }, []);

  if (!appearance || !settings) {
    return <p className="text-xs text-[#646970] p-4">Loading appearance settings...</p>;
  }

  const saveAppearance = async (next: AppearanceSettings, message = 'Appearance updated on the live website.') => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await adminApi.updateAppearance(next);
      setAppearance(res.appearance);
      setNotice({ type: 'success', text: message });
      onUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const moveMenu = (idx: number, dir: -1 | 1) => {
    const next = [...appearance.menuItems];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setAppearance({ ...appearance, menuItems: next });
  };

  const addMenuItem = () => {
    if (!newLabel.trim() || !newPath.trim()) return;
    const item: MenuItem = {
      id: `menu_${Date.now()}`,
      label: newLabel.trim(),
      path: newPath.trim(),
      isExternal: /^https?:\/\//i.test(newPath.trim()),
    };
    setAppearance({ ...appearance, menuItems: [...appearance.menuItems, item] });
    setNewLabel('');
    setNewPath('');
  };

  const saveCustomize = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await Promise.all([
        adminApi.updateAppearance(appearance),
        adminApi.updateSettings(settings),
      ]);
      setNotice({ type: 'success', text: 'Website customization published live.' });
      onUpdated();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-[23px] font-normal text-[#1d2327]">
          {subView === 'themes' ? 'Themes' : subView === 'menus' ? 'Menus' : 'Customize Website'}
        </h1>
        <p className="text-xs text-[#646970] mt-0.5">
          {subView === 'themes'
            ? 'Choose the active visual theme applied to your public journal.'
            : subView === 'menus'
              ? 'Manage and reorder the top header navigation menu displayed to readers.'
              : 'Adjust masthead identity, accent color, date ribbon, and footer notice.'}
        </p>
      </div>

      {notice && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 ${notice.type === 'success' ? 'border-l-[#00a32a]' : 'border-l-[#d63638]'}`}>
          {notice.text}
        </div>
      )}

      {subView === 'themes' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {THEMES.map((t) => {
            const active = appearance.themeId === t.id;
            return (
              <div
                key={t.id}
                className={`bg-white border flex flex-col ${active ? 'border-[#2271b1] ring-1 ring-[#2271b1]' : 'border-[#c3c4c7]'}`}
              >
                <div className="grid grid-cols-4 h-24 border-b border-[#dcdcde]">
                  {t.swatches.map((hex) => (
                    <div key={hex} style={{ backgroundColor: hex }} />
                  ))}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d2327]">
                      {t.name}
                      {active && <span className="ml-2 text-xs font-normal text-[#2271b1]">(Active)</span>}
                    </h2>
                    <p className="text-xs text-[#50575e] mt-1 leading-relaxed">{t.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={active || saving}
                    onClick={() => saveAppearance({ ...appearance, themeId: t.id }, `Activated theme: ${t.name}`)}
                    className={`w-full py-1.5 text-xs font-semibold rounded-[3px] cursor-pointer ${
                      active
                        ? 'bg-[#f0f0f1] text-[#646970] cursor-default'
                        : 'bg-[#2271b1] text-white hover:bg-[#135e96]'
                    }`}
                  >
                    {active ? 'Active Theme' : 'Activate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subView === 'menus' && (
        <div className="bg-white border border-[#c3c4c7] p-5 space-y-5">
          <div className="space-y-2">
            {appearance.menuItems.map((item, idx) => (
              <div key={item.id} className="flex flex-wrap items-center gap-2 p-2.5 bg-[#f6f7f7] border border-[#dcdcde]">
                <input
                  value={item.label}
                  onChange={(e) => {
                    const next = [...appearance.menuItems];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setAppearance({ ...appearance, menuItems: next });
                  }}
                  aria-label="Menu label"
                  className="w-40 px-2 py-1 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                />
                <input
                  value={item.path}
                  onChange={(e) => {
                    const next = [...appearance.menuItems];
                    next[idx] = { ...next[idx], path: e.target.value };
                    setAppearance({ ...appearance, menuItems: next });
                  }}
                  aria-label="Menu URL"
                  className="flex-1 min-w-[160px] px-2 py-1 text-xs font-mono bg-white border border-[#8c8f94] rounded-[3px]"
                />
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => moveMenu(idx, -1)} className="p-1 bg-white border border-[#c3c4c7] rounded-[2px] cursor-pointer" aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveMenu(idx, 1)} className="p-1 bg-white border border-[#c3c4c7] rounded-[2px] cursor-pointer" aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button
                    type="button"
                    disabled={appearance.menuItems.length <= 1}
                    onClick={() => setAppearance({ ...appearance, menuItems: appearance.menuItems.filter((m) => m.id !== item.id) })}
                    className="p-1 bg-white border border-[#c3c4c7] text-[#b32d2e] disabled:opacity-40 rounded-[2px] cursor-pointer"
                    aria-label="Remove menu item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#dcdcde]">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="New link label"
              className="w-40 px-2.5 py-1.5 text-xs border border-[#8c8f94] rounded-[3px]"
            />
            <input
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              placeholder="/page/slug or https://..."
              className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs font-mono border border-[#8c8f94] rounded-[3px]"
            />
            <button
              type="button"
              onClick={addMenuItem}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#2271b1] text-[#2271b1] bg-[#f6f7f7] rounded-[3px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Link
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => saveAppearance(appearance, 'Header menu saved and published live.')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Menu'}
          </button>
        </div>
      )}

      {subView === 'customize' && (
        <form onSubmit={saveCustomize} className="bg-white border border-[#c3c4c7] p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#1d2327]">Publication Name</span>
              <input value={settings.siteName} onChange={(e) => setSettings({ ...settings, siteName: e.target.value })} className="w-full px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1d2327]">Tagline</span>
              <input value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className="w-full px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1d2327]">Accent Color</span>
              <div className="flex items-center gap-2">
                <input type="color" value={appearance.accentColor} onChange={(e) => setAppearance({ ...appearance, accentColor: e.target.value })} className="h-8 w-12 border border-[#8c8f94] rounded-[2px]" />
                <input value={appearance.accentColor} onChange={(e) => setAppearance({ ...appearance, accentColor: e.target.value })} className="flex-1 px-2.5 py-1.5 font-mono border border-[#8c8f94] rounded-[3px]" />
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1d2327]">Footer Copyright Notice</span>
              <input value={settings.footerText} onChange={(e) => setSettings({ ...settings, footerText: e.target.value })} className="w-full px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#1d2327] cursor-pointer">
            <input
              type="checkbox"
              checked={appearance.showDateRibbon}
              onChange={(e) => setAppearance({ ...appearance, showDateRibbon: e.target.checked })}
            />
            <span>Display masthead date &amp; tagline ribbon on the homepage</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
          >
            {saving ? 'Publishing...' : 'Publish Changes'}
          </button>
        </form>
      )}
    </div>
  );
}
