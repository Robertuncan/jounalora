import React, { useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import type { OwnerPublic } from '../../types';
import { authApi, setAuthToken } from '../../lib/api';

interface AdminAuthGateProps {
  siteName: string;
  setupRequired: boolean;
  onAuthenticated: (owner: OwnerPublic) => void;
  onBackToSite: () => void;
}

export function AdminAuthGate({
  siteName,
  setupRequired,
  onAuthenticated,
  onBackToSite,
}: AdminAuthGateProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (setupRequired && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      if (setupRequired) {
        const res = await authApi.setupOwner({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.owner);
      } else {
        const res = await authApi.login({
          email: email.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.owner);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-center items-center px-5 py-12">
      <div className="w-full max-w-[440px]">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#171614] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to {siteName}
        </button>

        <div className="bg-white border border-[#E5E7EB] p-8 sm:p-9 space-y-6">
          <div className="space-y-2 border-b border-[#F3F4F6] pb-5">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#1E3A8A]">
              {setupRequired ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>{setupRequired ? 'Initial Owner Setup' : 'Administrator Access'}</span>
            </div>
            <h1 className="font-serif text-3xl font-semibold text-[#171614]">
              {siteName}
            </h1>
            <p className="text-sm text-[#57534E] leading-relaxed">
              {setupRequired
                ? 'Register the permanent owner email and password for your journal CMS. Once created, public setup is permanently locked.'
                : 'Sign in with your administrator email and password to manage articles, media, categories, and SEO settings.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {setupRequired && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-semibold text-[#171614]">
                  Owner / Editor Display Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-semibold text-[#171614]">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourdomain.com"
                className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-xs font-semibold text-[#171614]">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={setupRequired ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {setupRequired && (
              <div className="space-y-1.5">
                <label htmlFor="auth-confirm" className="block text-xs font-semibold text-[#171614]">
                  Confirm Password
                </label>
                <input
                  id="auth-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            {error && (
              <div className="p-3 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-sm" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors rounded-sm cursor-pointer"
            >
              {submitting
                ? setupRequired
                  ? 'Creating Owner Account...'
                  : 'Signing In...'
                : setupRequired
                  ? 'Create Owner Account & Enter CMS'
                  : 'Sign In to Dashboard'}
            </button>
          </form>

          <p className="text-[11px] text-[#6B7280] leading-relaxed pt-2 border-t border-[#F3F4F6]">
            Sessions are authenticated with signed Bearer tokens held securely in memory. Passwords are stored exclusively as salted scrypt hashes on the server.
          </p>
        </div>
      </div>
    </div>
  );
}
