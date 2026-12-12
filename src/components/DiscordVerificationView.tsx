import React, { useEffect, useState } from 'react';
import { OfficialDiscordSvg, CodeNCoffeeLogoSvg } from './Icons';
import { SpreadingButton } from './SpreadingButton';

export interface DiscordRedirectPayload {
  code: string | null;
  guildId: string | null;
  permissions: string | null;
  state: string | null;
  error: string | null;
  errorDescription: string | null;
}

interface VerifiedDiscordUser {
  id: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
}

interface VerifyResponse {
  verified: boolean;
  mode?: 'oauth' | 'bot_invite' | 'setup_required' | 'error';
  user?: VerifiedDiscordUser | null;
  guildId?: string | null;
  roleAssigned?: boolean;
  message?: string;
  error?: string;
}

interface DiscordVerificationViewProps {
  redirect: DiscordRedirectPayload;
  onDismiss: () => void;
}

export const DiscordVerificationView: React.FC<DiscordVerificationViewProps> = ({
  redirect,
  onDismiss,
}) => {
  const [status, setStatus] = useState<'verifying' | 'success' | 'setup' | 'error'>(
    redirect.error ? 'error' : 'verifying'
  );
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [errorText, setErrorText] = useState<string>(
    redirect.error
      ? redirect.errorDescription || 'Discord authorization was cancelled.'
      : ''
  );

  useEffect(() => {
    if (redirect.error) {
      setStatus('error');
      return;
    }

    let cancelled = false;

    const runVerification = async () => {
      try {
        const res = await fetch('/api/discord-verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            code: redirect.code,
            guildId: redirect.guildId,
            permissions: redirect.permissions,
            state: redirect.state,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          if (!cancelled) {
            if (redirect.guildId) {
              setResult({
                verified: true,
                mode: 'bot_invite',
                guildId: redirect.guildId,
                message: 'Discord bot authorization completed.',
              });
              setStatus('success');
            } else {
              setErrorText(
                'Verification endpoint is available on your deployed Vercel site (https://codencoffee.vercel.app/).'
              );
              setStatus('error');
            }
          }
          return;
        }

        const data = (await res.json()) as VerifyResponse;
        if (cancelled) return;

        setResult(data);

        if (data.verified) {
          setStatus('success');
        } else if (data.mode === 'setup_required') {
          setStatus('setup');
        } else {
          setErrorText(
            data.error ||
              data.message ||
              'Verification could not be completed. Please try again from Discord.'
          );
          setStatus('error');
        }
      } catch {
        if (!cancelled) {
          setErrorText('Network error while verifying with Discord. Please try again.');
          setStatus('error');
        }
      }
    };

    runVerification();
    return () => {
      cancelled = true;
    };
  }, [redirect]);

  return (
    <section
      aria-label="Discord Verification"
      className="w-full min-h-[60vh] flex items-center justify-center py-8 sm:py-14"
    >
      <div className="w-full max-w-xl rounded-3xl bg-[#080808] border border-white/15 p-7 sm:p-10 text-center space-y-6 shadow-[0_24px_90px_rgba(0,0,0,0.85)]">
        {/* Top Monochrome Brand Bridge: codencoffee <-> Discord */}
        <div className="flex items-center justify-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#0E0E0E] border border-white/15 flex items-center justify-center text-white">
            <CodeNCoffeeLogoSvg className="w-6 h-6" />
          </div>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-white/35" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/65" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/35" />
          </div>
          <div className="w-12 h-12 rounded-full bg-[#0E0E0E] border border-white/15 flex items-center justify-center text-white">
            <OfficialDiscordSvg className="w-6 h-6" />
          </div>
        </div>

        {/* State 1: Verifying */}
        {status === 'verifying' && (
          <div className="space-y-3">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Verifying Discord...
            </h1>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
              Validating your Discord authorization redirect securely.
            </p>
            <div className="pt-2 flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-white animate-bounce" />
              <span className="w-2 h-2 rounded-full bg-white/70 animate-bounce [animation-delay:150ms]" />
              <span className="w-2 h-2 rounded-full bg-white/40 animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        )}

        {/* State 2: Verified Successfully */}
        {status === 'success' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white text-black px-3.5 py-1 text-[11px] font-bold">
                <span>✓</span>
                <span>VERIFIED</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight pt-1">
                {result?.mode === 'bot_invite'
                  ? 'Discord Bot Authorized'
                  : 'Discord Verification Complete'}
              </h1>
              <p className="text-xs sm:text-sm text-white/70 leading-relaxed">
                {result?.message ||
                  'Your Discord authorization succeeded. You can safely return to Discord.'}
              </p>
            </div>

            {result?.user && (
              <div className="rounded-2xl bg-[#0D0D0D] border border-white/10 px-5 py-4 flex items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3.5 min-w-0">
                  {result.user.avatarUrl ? (
                    <img
                      src={result.user.avatarUrl}
                      alt={result.user.username}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover border border-white/20 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center text-white shrink-0">
                      <OfficialDiscordSvg className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {result.user.globalName || result.user.username}
                    </div>
                    <div className="text-xs text-white/55 truncate">
                      @{result.user.username}
                    </div>
                  </div>
                </div>
                {result.roleAssigned && (
                  <span className="rounded-full border border-white/25 px-3 py-1 text-[10px] text-white shrink-0">
                    Role Granted
                  </span>
                )}
              </div>
            )}

            {result?.guildId && !result?.user && (
              <div className="rounded-2xl bg-[#0D0D0D] border border-white/10 px-5 py-3.5 text-xs text-white/70">
                Server ID: <span className="text-white font-semibold">{result.guildId}</span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <SpreadingButton
                size="sm"
                href="https://discord.com/app"
                ariaLabel="Return to Discord"
              >
                <OfficialDiscordSvg className="w-4 h-4" />
                <span>Return to Discord</span>
              </SpreadingButton>
              <SpreadingButton size="sm" onClick={onDismiss}>
                Continue to codencoffee
              </SpreadingButton>
            </div>
          </div>
        )}

        {/* State 3: Redirect Received, Awaiting Server Credentials */}
        {status === 'setup' && (
          <div className="space-y-4">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Discord Redirect Received
            </h1>
            <p className="text-xs sm:text-sm text-white/70 leading-relaxed">
              {result?.message ||
                'Add DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in Vercel Environment Variables to finalize OAuth verification.'}
            </p>
            <div className="pt-2 flex justify-center">
              <SpreadingButton size="sm" onClick={onDismiss}>
                Continue to codencoffee
              </SpreadingButton>
            </div>
          </div>
        )}

        {/* State 4: Cancelled or Failed */}
        {status === 'error' && (
          <div className="space-y-4">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {redirect.error ? 'Verification Cancelled' : 'Verification Failed'}
            </h1>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
              {errorText ||
                'Could not verify your Discord request. Please restart verification from Discord.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <SpreadingButton
                size="sm"
                href="https://discord.com/app"
                ariaLabel="Open Discord"
              >
                <OfficialDiscordSvg className="w-4 h-4" />
                <span>Back to Discord</span>
              </SpreadingButton>
              <SpreadingButton size="sm" onClick={onDismiss}>
                Continue to codencoffee
              </SpreadingButton>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
