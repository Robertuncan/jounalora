import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Plus, RefreshCw, Trash2, AlertTriangle } from 'lucide-react';
import type {
  NewsletterSubscriber,
  OwnerPublic,
  PluginSettings,
  SiteHealthReport,
  UserRole,
} from '../../types';
import { adminApi } from '../../lib/api';
import { formatShortDate } from '../../lib/utils';

const PLUGIN_LIST: Array<{
  key: keyof PluginSettings;
  title: string;
  description: string;
}> = [
  { key: 'enableSitemap', title: 'Dynamic XML Sitemap', description: 'Automatically generates /sitemap.xml from published posts, pages, and categories.' },
  { key: 'enableSchemaMarkup', title: 'Schema.org JSON-LD Markup', description: 'Injects Organization, Article, and BreadcrumbList structured data into public HTML.' },
  { key: 'enableComments', title: 'Reader Comments System', description: 'Displays approved comments and the comment submission form on published articles.' },
  { key: 'autoApproveComments', title: 'Auto-Approve Comments', description: 'When disabled (recommended), new comments wait in moderation under Comments → Pending.' },
  { key: 'enableNewsletter', title: 'Newsletter Subscriptions', description: 'Enables the newsletter signup band across the homepage and article pages.' },
  { key: 'enableReadingProgress', title: 'Reading Progress Bar', description: 'Shows a minimal reading depth progress hairline across the top of article pages.' },
  { key: 'enableViewCounter', title: 'Article View Counter', description: 'Tracks anonymous article reads to power Popular Articles rankings and analytics.' },
  { key: 'enableSocialSharing', title: 'Social Sharing Controls', description: 'Displays X, LinkedIn, Facebook, Email, and Copy Link buttons on articles.' },
];

export function PluginsManager({ currentRole, onChanged }: { currentRole: UserRole; onChanged: () => void }) {
  const [plugins, setPlugins] = useState<PluginSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    adminApi.getPlugins().then((res) => setPlugins(res.plugins)).catch(() => {});
  }, []);

  if (!plugins) return <p className="text-xs text-[#646970]">Loading plugins...</p>;

  const toggle = async (key: keyof PluginSettings) => {
    if (currentRole !== 'owner') {
      setNotice({ type: 'error', text: 'Only the permanent Owner can enable or disable modules.' });
      return;
    }
    const next = { ...plugins, [key]: !plugins[key] };
    setSaving(true);
    setNotice(null);
    try {
      const res = await adminApi.updatePlugins(next);
      setPlugins(res.plugins);
      setNotice({ type: 'success', text: 'Module settings updated live.' });
      onChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="text-[23px] font-normal text-[#1d2327]">Plugins / Integrations</h1>
        <p className="text-xs text-[#646970] mt-0.5">
          Built-in editorial modules wired directly to your live site. Toggle any module on or off immediately.
        </p>
      </div>

      {notice && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 ${notice.type === 'success' ? 'border-l-[#00a32a]' : 'border-l-[#d63638]'}`}>
          {notice.text}
        </div>
      )}

      <div className="bg-white border border-[#c3c4c7] overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#c3c4c7] bg-white">
              <th className="py-2.5 px-4 font-semibold">Module</th>
              <th className="py-2.5 px-4 font-semibold">Description</th>
              <th className="py-2.5 px-4 font-semibold text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f0f1]">
            {PLUGIN_LIST.map((mod) => {
              const active = plugins[mod.key];
              return (
                <tr key={mod.key} className={active ? 'bg-[#f0f6fc]/60 border-l-4 border-l-[#2271b1]' : 'bg-white'}>
                  <td className="py-3.5 px-4 font-semibold text-[#1d2327] whitespace-nowrap">{mod.title}</td>
                  <td className="py-3.5 px-4 text-xs text-[#50575e]">{mod.description}</td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => toggle(mod.key)}
                      className={`px-3 py-1 text-xs font-medium border rounded-[3px] cursor-pointer ${
                        active
                          ? 'text-[#b32d2e] border-[#b32d2e] bg-white hover:bg-[#fcf0f1]'
                          : 'text-[#2271b1] border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1]'
                      }`}
                    >
                      {active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function UsersManager({ currentOwner }: { currentOwner: OwnerPublic }) {
  const [users, setUsers] = useState<OwnerPublic[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('editor');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = () => {
    adminApi.listUsers().then((res) => setUsers(res.users)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.createUser({ name: name.trim(), email: email.trim(), password, role });
      setName('');
      setEmail('');
      setPassword('');
      setNotice({ type: 'success', text: 'New authorized user created.' });
      load();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not create user.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-[23px] font-normal text-[#1d2327]">Users</h1>
        <p className="text-xs text-[#646970] mt-0.5">
          Only authorized accounts listed here can access /admin. The permanent Owner account cannot be removed.
        </p>
      </div>

      {notice && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 ${notice.type === 'success' ? 'border-l-[#00a32a]' : 'border-l-[#d63638]'}`}>
          {notice.text}
        </div>
      )}

      <div className="bg-white border border-[#c3c4c7] overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#c3c4c7]">
              <th className="py-2.5 px-4 font-semibold">Name</th>
              <th className="py-2.5 px-4 font-semibold">Email</th>
              <th className="py-2.5 px-4 font-semibold">Role</th>
              <th className="py-2.5 px-4 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f0f1]">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4 font-semibold text-[#1d2327]">{u.name}</td>
                <td className="py-3 px-4 text-xs text-[#50575e]">{u.email}</td>
                <td className="py-3 px-4 text-xs capitalize text-[#2271b1] font-medium">
                  {u.role === 'owner' ? 'Administrator (Owner)' : u.role}
                </td>
                <td className="py-3 px-4 text-right text-xs">
                  {u.role === 'owner' ? (
                    <span className="text-[#646970]">Permanent</span>
                  ) : currentOwner.role === 'owner' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteUser(u.id);
                        setNotice({ type: 'success', text: `Removed ${u.name}.` });
                        load();
                      }}
                      className="inline-flex items-center gap-1 text-[#b32d2e] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  ) : (
                    <span className="text-[#646970]">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {currentOwner.role === 'owner' && (
        <form onSubmit={handleAdd} className="bg-white border border-[#c3c4c7] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#1d2327]">Add New User</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 characters)" className="px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="px-2.5 py-1.5 bg-white border border-[#8c8f94] rounded-[3px]">
              <option value="editor">Editor (posts, pages, comments, settings)</option>
              <option value="author">Author (posts &amp; media)</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {saving ? 'Adding...' : 'Add User'}
          </button>
        </form>
      )}
    </div>
  );
}

export function ToolsManager({ currentRole }: { currentRole: UserRole }) {
  const [health, setHealth] = useState<SiteHealthReport | null>(null);
  const [sitemapInfo, setSitemapInfo] = useState<{
    enabled: boolean;
    urlCount: number;
    entries: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }>;
    robotsTxt: string;
  } | null>(null);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = async () => {
    const [h, s, subs] = await Promise.all([
      adminApi.siteHealth(),
      adminApi.sitemapCheck(),
      adminApi.listSubscribers(),
    ]);
    setHealth(h);
    setSitemapInfo(s);
    setSubscribers(subs.subscribers);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleExportJson = async () => {
    try {
      const blob = await adminApi.exportBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `journalora-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('Backup JSON downloaded.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleExportCsv = () => {
    const rows = ['email,subscribed_at', ...subscribers.map((s) => `${s.email},${s.subscribedAt}`)];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'journalora-subscribers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[23px] font-normal text-[#1d2327]">Tools</h1>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#c3c4c7] bg-white hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Run Checks
        </button>
      </div>

      {notice && (
        <div className="px-3 py-2 text-xs bg-white border-l-4 border-l-[#00a32a]">{notice}</div>
      )}

      {/* Export Tools */}
      <div className="bg-white border border-[#c3c4c7] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#1d2327]">Export Site Data</h2>
        <div className="flex flex-wrap gap-3">
          {currentRole === 'owner' && (
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download Full Backup (JSON)
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Subscribers CSV ({subscribers.length})
          </button>
        </div>
      </div>

      {/* Site Health */}
      <div className="bg-white border border-[#c3c4c7]">
        <div className="px-5 py-3 border-b border-[#c3c4c7] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1d2327]">Site Health Diagnostics</h2>
          <span className="text-xs font-medium text-[#50575e]">
            {health?.status === 'good' ? 'All checks passing' : 'Recommendations available'}
          </span>
        </div>
        <div className="divide-y divide-[#f0f0f1]">
          {health?.checks.map((c) => (
            <div key={c.name} className="px-5 py-3 flex items-start gap-3 text-xs">
              {c.status === 'pass' ? (
                <CheckCircle2 className="w-4 h-4 text-[#00a32a] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#dba617] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold text-[#1d2327]">{c.name}</p>
                <p className="text-[#50575e] mt-0.5">{c.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Sitemap Inspector */}
      {sitemapInfo && (
        <div className="bg-white border border-[#c3c4c7]">
          <div className="px-5 py-3 border-b border-[#c3c4c7] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1d2327]">Dynamic XML Sitemap Status</h2>
              <p className="text-xs text-[#646970]">
                {sitemapInfo.enabled ? `${sitemapInfo.urlCount} live indexed URLs` : 'Disabled'} · Excludes drafts, scheduled posts &amp; /admin
              </p>
            </div>
            <div className="flex gap-2 text-xs">
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#2271b1] text-[#2271b1] rounded-[3px]">
                Open /sitemap.xml <ExternalLink className="w-3 h-3" />
              </a>
              <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#c3c4c7] text-[#50575e] rounded-[3px]">
                /robots.txt <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#dcdcde] bg-[#f6f7f7]">
                  <th className="py-2 px-4 font-semibold">URL</th>
                  <th className="py-2 px-4 font-semibold">Last Modified</th>
                  <th className="py-2 px-4 font-semibold text-right">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f1] font-mono">
                {sitemapInfo.entries.map((entry) => (
                  <tr key={entry.loc}>
                    <td className="py-2 px-4 text-[#2271b1] truncate max-w-md">{entry.loc}</td>
                    <td className="py-2 px-4 text-[#50575e] tabular-nums">{formatShortDate(entry.lastmod)}</td>
                    <td className="py-2 px-4 text-right text-[#50575e] tabular-nums">{entry.priority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
