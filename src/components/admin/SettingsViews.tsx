import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, MailOpen, Trash2 } from 'lucide-react';
import type {
  ContactMessage,
  NewsletterSubscriber,
  OwnerPublic,
  SeoSettings,
  SiteSettings,
} from '../../types';
import { adminApi, setAuthToken } from '../../lib/api';
import { formatShortDate } from '../../lib/utils';

export function WebsiteSettingsView({ onUpdated }: { onUpdated: () => void }) {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    adminApi.getSettings().then((res) => setSettings(res.settings)).catch(() => {});
  }, []);

  if (!settings) return <div className="p-8 text-xs text-[#6B7280]">Loading website settings...</div>;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateSettings(settings);
      setSettings(res.settings);
      setFeedback({ type: 'success', text: 'Website settings saved and live.' });
      onUpdated();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-semibold text-[#111827]">Website Settings</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Manage branding, contact info, social profiles, and public institutional pages.
        </p>
      </div>

      {feedback && (
        <div className={`p-3 text-xs border rounded-sm ${feedback.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
          {feedback.text}
        </div>
      )}

      <div className="bg-white border border-[#E5E7EB] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111827] border-b border-[#F3F4F6] pb-2">General Identity</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Website Name">
            <input value={settings.siteName} onChange={(e) => setSettings({ ...settings, siteName: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Tagline">
            <input value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Contact Email">
            <input type="email" value={settings.contactEmail} onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Masthead / Location">
            <input value={settings.location} onChange={(e) => setSettings({ ...settings, location: e.target.value })} className={inputCls} />
          </Field>
        </div>
        <Field label="Publication Description">
          <textarea rows={2} value={settings.siteDescription} onChange={(e) => setSettings({ ...settings, siteDescription: e.target.value })} className={inputCls} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Footer Notice">
            <input value={settings.footerText} onChange={(e) => setSettings({ ...settings, footerText: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Articles Per Page">
            <input type="number" min={3} max={36} value={settings.postsPerPage} onChange={(e) => setSettings({ ...settings, postsPerPage: Number(e.target.value) || 12 })} className={inputCls} />
          </Field>
        </div>
      </div>

      <div className="bg-white border border-[#E5E7EB] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111827] border-b border-[#F3F4F6] pb-2">Social Links</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="X / Twitter URL">
            <input type="url" placeholder="https://x.com/yourhandle" value={settings.socialTwitter} onChange={(e) => setSettings({ ...settings, socialTwitter: e.target.value })} className={inputCls} />
          </Field>
          <Field label="LinkedIn URL">
            <input type="url" placeholder="https://linkedin.com/company/..." value={settings.socialLinkedIn} onChange={(e) => setSettings({ ...settings, socialLinkedIn: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Facebook URL">
            <input type="url" placeholder="https://facebook.com/..." value={settings.socialFacebook} onChange={(e) => setSettings({ ...settings, socialFacebook: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Instagram URL">
            <input type="url" placeholder="https://instagram.com/..." value={settings.socialInstagram} onChange={(e) => setSettings({ ...settings, socialInstagram: e.target.value })} className={inputCls} />
          </Field>
        </div>
      </div>

      <div className="bg-white border border-[#E5E7EB] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111827] border-b border-[#F3F4F6] pb-2">Public Page Copy</h3>
        <Field label="About Us Headline">
          <input value={settings.aboutHeading} onChange={(e) => setSettings({ ...settings, aboutHeading: e.target.value })} className={inputCls} />
        </Field>
        <Field label="About Us Body">
          <textarea rows={5} value={settings.aboutBody} onChange={(e) => setSettings({ ...settings, aboutBody: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Privacy Policy Content">
          <textarea rows={6} value={settings.privacyPolicyBody} onChange={(e) => setSettings({ ...settings, privacyPolicyBody: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Terms & Conditions Content">
          <textarea rows={6} value={settings.termsBody} onChange={(e) => setSettings({ ...settings, termsBody: e.target.value })} className={inputCls} />
        </Field>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 rounded-sm cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save Website Settings'}
      </button>
    </form>
  );
}

export function SeoSettingsView({ onUpdated }: { onUpdated: () => void }) {
  const [seo, setSeo] = useState<SeoSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    adminApi.getSettings().then((res) => setSeo(res.seo)).catch(() => {});
  }, []);

  if (!seo) return <div className="p-8 text-xs text-[#6B7280]">Loading SEO settings...</div>;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateSeo(seo);
      setSeo(res.seo);
      setFeedback({ type: 'success', text: 'SEO settings updated. Sitemap and robots.txt are synced automatically.' });
      onUpdated();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#111827]">SEO Settings</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Configure canonical URLs, Google Search Console verification, Open Graph defaults, sitemap, and robots.txt.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#D1D5DB] bg-white hover:border-[#111827] rounded-sm">
            sitemap.xml <ExternalLink className="w-3 h-3" />
          </a>
          <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#D1D5DB] bg-white hover:border-[#111827] rounded-sm">
            robots.txt <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {feedback && (
        <div className={`p-3 text-xs border rounded-sm ${feedback.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
          {feedback.text}
        </div>
      )}

      <div className="bg-white border border-[#E5E7EB] p-6 space-y-4">
        <Field label="Default Meta Title">
          <input value={seo.defaultMetaTitle} onChange={(e) => setSeo({ ...seo, defaultMetaTitle: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Default Meta Description">
          <textarea rows={3} value={seo.defaultMetaDescription} onChange={(e) => setSeo({ ...seo, defaultMetaDescription: e.target.value })} className={inputCls} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Canonical Base Domain URL">
            <input type="url" placeholder="https://www.yourdomain.com" value={seo.canonicalBaseUrl} onChange={(e) => setSeo({ ...seo, canonicalBaseUrl: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Twitter / X Handle">
            <input placeholder="@journalora" value={seo.twitterHandle} onChange={(e) => setSeo({ ...seo, twitterHandle: e.target.value })} className={inputCls} />
          </Field>
        </div>
        <Field label="Google Search Console Verification Code">
          <input placeholder="Paste the content value from google-site-verification meta tag" value={seo.googleSiteVerification} onChange={(e) => setSeo({ ...seo, googleSiteVerification: e.target.value })} className={`${inputCls} font-mono text-xs`} />
        </Field>
        <Field label="Default Open Graph Share Image URL">
          <input placeholder="/uploads/... or https://..." value={seo.ogDefaultImage} onChange={(e) => setSeo({ ...seo, ogDefaultImage: e.target.value })} className={inputCls} />
        </Field>
        <label className="flex items-center gap-2.5 text-sm text-[#111827] pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={seo.allowIndexing}
            onChange={(e) => setSeo({ ...seo, allowIndexing: e.target.checked })}
          />
          <span>Allow search engines to index public pages (recommended when live)</span>
        </label>
        <Field label="Additional robots.txt Directives">
          <textarea rows={4} value={seo.robotsTxtCustom} onChange={(e) => setSeo({ ...seo, robotsTxtCustom: e.target.value })} placeholder="Optional extra lines appended to robots.txt" className={`${inputCls} font-mono text-xs`} />
        </Field>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 rounded-sm cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save SEO Settings'}
      </button>
    </form>
  );
}

export function ProfileSettingsView({
  owner,
  onOwnerUpdated,
}: {
  owner: OwnerPublic;
  onOwnerUpdated: (owner: OwnerPublic) => void;
}) {
  const [name, setName] = useState(owner.name);
  const [email, setEmail] = useState(owner.email);
  const [bio, setBio] = useState(owner.bio);
  const [avatarUrl, setAvatarUrl] = useState(owner.avatarUrl);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateProfile({
        name,
        email,
        bio,
        avatarUrl,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      if (res.token) setAuthToken(res.token);
      onOwnerUpdated(res.owner);
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'success', text: 'Owner profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-semibold text-[#111827]">Admin Profile Settings</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Update your owner display name, email, editorial bio, or rotate your password.
        </p>
      </div>

      {feedback && (
        <div className={`p-3 text-xs border rounded-sm ${feedback.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
          {feedback.text}
        </div>
      )}

      <div className="bg-white border border-[#E5E7EB] p-6 space-y-4">
        <Field label="Display Name (Author Byline)">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Administrator Email">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Editor Bio">
          <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Avatar URL (optional)">
          <input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="/uploads/... or https://..." className={inputCls} />
        </Field>
      </div>

      <div className="bg-white border border-[#E5E7EB] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111827] border-b border-[#F3F4F6] pb-2">Change Password</h3>
        <Field label="Current Password">
          <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputCls} />
        </Field>
        <Field label="New Password (minimum 8 characters)">
          <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputCls} />
        </Field>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 rounded-sm cursor-pointer"
      >
        {saving ? 'Saving...' : 'Update Profile'}
      </button>
    </form>
  );
}

export function InboxView({ onChanged }: { onChanged?: () => void }) {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [tab, setTab] = useState<'messages' | 'subscribers'>('messages');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [mRes, sRes] = await Promise.all([adminApi.listMessages(), adminApi.listSubscribers()]);
      setMessages(mRes.messages);
      setSubscribers(sRes.subscribers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const exportCsv = () => {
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#111827]">Messages &amp; Subscribers</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">Reader correspondence and newsletter signups.</p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#E5E7EB]/60 rounded-sm">
          <button
            type="button"
            onClick={() => setTab('messages')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${tab === 'messages' ? 'bg-white text-[#111827]' : 'text-[#4B5563]'}`}
          >
            Contact Messages ({messages.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('subscribers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${tab === 'subscribers' ? 'bg-white text-[#111827]' : 'text-[#4B5563]'}`}
          >
            Subscribers ({subscribers.length})
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[#6B7280]">Loading...</p>
      ) : tab === 'messages' ? (
        messages.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] p-10 text-center text-xs text-[#6B7280]">
            No contact form messages yet.
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className="bg-white border border-[#E5E7EB] p-5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      {!msg.read && <span className="text-[#1E3A8A] mr-2">[Unread]</span>}
                      {msg.subject}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {msg.name} · {msg.email} · {formatShortDate(msg.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {!msg.read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.markMessageRead(msg.id, true);
                          setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, read: true } : m)));
                          onChanged?.();
                        }}
                        className="inline-flex items-center gap-1 text-[#1E3A8A] hover:underline cursor-pointer"
                      >
                        <MailOpen className="w-3.5 h-3.5" />
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteMessage(msg.id);
                        setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                        onChanged?.();
                      }}
                      className="inline-flex items-center gap-1 text-[#DC2626] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#374151] whitespace-pre-line pt-2 border-t border-[#F3F4F6]">
                  {msg.message}
                </p>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-3">
          {subscribers.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          )}
          <div className="bg-white border border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Subscribed</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {subscribers.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 px-4 text-center text-xs text-[#6B7280]">
                      No newsletter subscribers yet.
                    </td>
                  </tr>
                ) : (
                  subscribers.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-3 px-4 text-xs font-medium text-[#111827]">{sub.email}</td>
                      <td className="py-3 px-4 text-xs font-mono text-[#6B7280]">{formatShortDate(sub.subscribedAt)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.deleteSubscriber(sub.id);
                            setSubscribers((prev) => prev.filter((s) => s.id !== sub.id));
                            onChanged?.();
                          }}
                          className="text-xs text-[#DC2626] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls =
  'w-full min-h-[38px] px-3 py-2 text-sm bg-white border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-[#374151]">{label}</label>
      {children}
    </div>
  );
}
