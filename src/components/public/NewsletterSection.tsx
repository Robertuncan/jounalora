import React, { useState } from 'react';
import { publicApi } from '../../lib/api';

interface NewsletterSectionProps {
  siteName: string;
}

export function NewsletterSection({ siteName }: NewsletterSectionProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await publicApi.subscribeNewsletter(email.trim());
      setMessage({ type: 'success', text: res.message });
      setEmail('');
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to subscribe right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14">
      <div className="border-t border-b border-[#E6E2DC] py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-2">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#78716C]">
            Newsletter
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171614] tracking-tight">
            Receive new dispatches from {siteName}
          </h2>
          <p className="text-sm text-[#57534E] max-w-md leading-relaxed">
            Occasional emails announcing newly published essays, commentary, and reports directly from the editorial desk.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-6 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="newsletter-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="reader@example.com"
              className="flex-1 min-h-[44px] px-4 text-sm bg-white border border-[#D6D3D1] rounded-sm text-[#171614] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? 'Subscribing...' : 'Subscribe'}
            </button>
          </div>
          {message && (
            <p
              className={`text-xs ${
                message.type === 'success' ? 'text-[#14532D]' : 'text-[#991B1B]'
              }`}
              role="status"
            >
              {message.text}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
