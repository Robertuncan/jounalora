import React, { useState } from 'react';
import type { SiteSettings } from '../../types';
import { publicApi } from '../../lib/api';
import { sanitizeArticleHtml } from '../../lib/sanitize';
import { EDITORIAL_LIBRARY_IMAGE } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';

interface StaticPageProps {
  settings: SiteSettings;
  contentHtml?: string;
}

function renderParagraphs(text: string) {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, idx) => {
      const lines = block.split('\n');
      if (lines.length > 1 && lines[0].length < 60 && !lines[0].endsWith('.')) {
        return (
          <div key={idx} className="space-y-2">
            <h2 className="font-serif text-2xl font-semibold text-[#171614] pt-4">{lines[0]}</h2>
            <p className="text-base leading-relaxed text-[#44403C]">{lines.slice(1).join(' ')}</p>
          </div>
        );
      }
      return (
        <p key={idx} className="text-base leading-relaxed text-[#44403C]">
          {block}
        </p>
      );
    });
}

export function AboutPage({ settings, contentHtml }: StaticPageProps) {
  const safeHtml = contentHtml && contentHtml.trim() ? sanitizeArticleHtml(contentHtml) : '';
  return (
    <div className="max-w-[1100px] mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#1E3A8A]">
            About {settings.siteName}
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold leading-[1.12] tracking-tight text-[#171614]">
            {settings.aboutHeading}
          </h1>
          <p className="text-sm text-[#78716C]">{settings.location}</p>
        </div>
        <div className="lg:col-span-6">
          <div className="w-full h-full min-h-[280px] aspect-[4/3] border border-[#E6E2DC] bg-[#F2EFE9] overflow-hidden">
            <SafeImage
              src={EDITORIAL_LIBRARY_IMAGE}
              alt="Quiet architectural reading room and editorial press archive"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {safeHtml ? (
        <div
          className="journal-prose max-w-[68ch] pt-6 border-t border-[#E6E2DC]"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      ) : (
        <div className="max-w-[68ch] space-y-5 pt-6 border-t border-[#E6E2DC]">
          {renderParagraphs(settings.aboutBody)}
        </div>
      )}
    </div>
  );
}

export function ContactPage({ settings, contentHtml }: StaticPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const safeIntroHtml = contentHtml && contentHtml.trim() ? sanitizeArticleHtml(contentHtml) : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await publicApi.sendContact({ name, email, subject, message });
      setFeedback({ type: 'success', text: res.message });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-5 sm:px-8 py-14 sm:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-5">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#1E3A8A]">
            Editorial Desk
          </p>
          <h1 className="font-serif text-4xl font-semibold text-[#171614]">Contact Us</h1>
          {safeIntroHtml ? (
            <div
              className="journal-prose text-base leading-relaxed text-[#57534E]"
              dangerouslySetInnerHTML={{ __html: safeIntroHtml }}
            />
          ) : (
            <p className="text-base leading-relaxed text-[#57534E]">
              Send story inquiries, corrections, licensing questions, or reader correspondence directly to the {settings.siteName} administration inbox.
            </p>
          )}
          <div className="border-t border-[#E6E2DC] pt-5 space-y-2 text-sm text-[#44403C]">
            <div>
              <span className="block text-xs uppercase tracking-wider text-[#78716C] mb-0.5">Email</span>
              <a href={`mailto:${settings.contactEmail}`} className="text-[#1E3A8A] hover:underline">
                {settings.contactEmail}
              </a>
            </div>
            {settings.location && (
              <div className="pt-2">
                <span className="block text-xs uppercase tracking-wider text-[#78716C] mb-0.5">Masthead</span>
                <span>{settings.location}</span>
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-5 border border-[#E6E2DC] bg-[#F8F7F4] p-6 sm:p-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="contact-name" className="block text-xs font-semibold text-[#171614]">
                Full Name
              </label>
              <input
                id="contact-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contact-email" className="block text-xs font-semibold text-[#171614]">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[42px] px-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="contact-subject" className="block text-xs font-semibold text-[#171614]">
              Subject
            </label>
            <input
              id="contact-subject"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-[42px] px-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="contact-message" className="block text-xs font-semibold text-[#171614]">
              Message
            </label>
            <textarea
              id="contact-message"
              required
              minLength={10}
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          {feedback && (
            <p
              className={`text-sm ${
                feedback.type === 'success' ? 'text-[#14532D]' : 'text-[#991B1B]'
              }`}
              role="status"
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-6 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors rounded-sm cursor-pointer"
          >
            {submitting ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function LegalPage({
  title,
  kicker,
  body,
  contentHtml,
}: {
  title: string;
  kicker: string;
  body: string;
  contentHtml?: string;
}) {
  const safeHtml = contentHtml && contentHtml.trim() ? sanitizeArticleHtml(contentHtml) : '';
  return (
    <div className="max-w-[780px] mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-8">
      <div className="border-b border-[#E6E2DC] pb-6 space-y-2">
        <p className="text-xs font-semibold tracking-widest uppercase text-[#1E3A8A]">{kicker}</p>
        <h1 className="font-serif text-4xl font-semibold text-[#171614]">{title}</h1>
      </div>
      {safeHtml ? (
        <div className="journal-prose" dangerouslySetInnerHTML={{ __html: safeHtml }} />
      ) : (
        <div className="space-y-5">{renderParagraphs(body)}</div>
      )}
    </div>
  );
}
