import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { MetaTags } from '../hooks/useMetaTags';
import { getEnv } from '../utils/env';

const ConnectedAccounts = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isLoading } = useAuth();
  const [linkedProviders, setLinkedProviders] = useState<string[]>([]);
  const [fluxerConfigured, setFluxerConfigured] = useState(false);
  const [discordConfigured, setDiscordConfigured] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const fluxerClientId = getEnv('VITE_FLUXER_CLIENT_ID');
  const discordClientId = getEnv('VITE_DISCORD_CLIENT_ID');

  useEffect(() => {
    // Determine which providers are already linked from the user object
    const providers: string[] = [];
    if (user?.discordId) providers.push('discord');
    if (user?.fluxerId) providers.push('fluxer');
    setLinkedProviders(providers);

    // Check query params for status messages
    const linked = searchParams.get('linked');
    const error = searchParams.get('error');
    if (linked) {
      setMessage(`${linked.charAt(0).toUpperCase() + linked.slice(1)} account linked successfully.`);
    } else if (error) {
      const errorMessages: Record<string, string> = {
        invalid_state: 'Invalid security state. Please try again.',
        fluxer_link_failed: 'Failed to link Fluxer account. Please try again.',
        discord_link_failed: 'Failed to link Discord account. Please try again.',
      };
      setMessage(errorMessages[error] || 'An error occurred. Please try again.');
    }

    // Check which providers are configured (have client IDs)
    setFluxerConfigured(!!fluxerClientId);
    setDiscordConfigured(!!discordClientId);
  }, [user, searchParams, fluxerClientId, discordClientId]);

  const handleLinkFluxer = async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ url: string; state: string }>('/auth/link/fluxer/url');
      localStorage.setItem('link_fluxer_state', data.state);
      window.location.href = data.url;
    } catch (error) {
      console.error('Failed to start Fluxer link', error);
      setMessage('Failed to start Fluxer account linking.');
      setLoading(false);
    }
  };

  const handleLinkDiscord = async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ url: string; state: string }>('/auth/link/discord/url');
      localStorage.setItem('link_discord_state', data.state);
      window.location.href = data.url;
    } catch (error) {
      console.error('Failed to start Discord link', error);
      setMessage('Failed to start Discord account linking.');
      setLoading(false);
    }
  };

  // Don't redirect while auth is still resolving — a logged-in user whose token
  // is still being validated would otherwise be kicked to login unnecessarily.
  if (isLoading) {
    return null;
  }

  if (!user) {
    navigate('/login', { state: { from: { pathname: '/settings/connected-accounts' } } });
    return null;
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <MetaTags
        title="Connected Accounts"
        description="Manage your connected Discord and Fluxer accounts."
        noindex
      />
      <div className="w-full max-w-2xl bg-card p-8 rounded-2xl border border-border shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-black">Connected Accounts</h1>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to home
          </Link>
        </div>

        {message && (
          <div className="mb-6 p-4 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
            {message}
          </div>
        )}

        <p className="text-muted-foreground mb-6">
          Connect your Discord and/or Fluxer accounts to log in with either provider.
          Linked accounts share the same profile, favourites, albums, and API keys.
        </p>

        <div className="space-y-4">
          {/* Discord */}
          <div className="p-4 rounded-xl border border-border bg-secondary/30 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Discord</h3>
              <p className="text-sm text-muted-foreground">
                {linkedProviders.includes('discord')
                  ? `Connected as ${user?.name}`
                  : 'Not connected'}
              </p>
            </div>
            <div className="flex gap-2">
              {!linkedProviders.includes('discord') && discordConfigured && (
                <button
                  onClick={handleLinkDiscord}
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium bg-[#5865F2] text-white hover:bg-[#4752C4] rounded-lg disabled:opacity-50"
                >
                  Connect Discord
                </button>
              )}
              {!discordConfigured && (
                <span className="text-xs text-muted-foreground">Not configured</span>
              )}
            </div>
          </div>

          {/* Fluxer */}
          <div className="p-4 rounded-xl border border-border bg-secondary/30 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Fluxer</h3>
              <p className="text-sm text-muted-foreground">
                {linkedProviders.includes('fluxer')
                  ? `Connected as ${user?.name}`
                  : 'Not connected'}
              </p>
            </div>
            <div className="flex gap-2">
              {!linkedProviders.includes('fluxer') && fluxerConfigured && (
                <button
                  onClick={handleLinkFluxer}
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium bg-[#00ADD8] text-white hover:bg-[#008FA1] rounded-lg disabled:opacity-50"
                >
                  Connect Fluxer
                </button>
              )}
              {!fluxerConfigured && (
                <span className="text-xs text-muted-foreground">Not configured</span>
              )}
            </div>
          </div>
        </div>

        {loading && (
          <div className="mt-4 p-4 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
            Processing…
          </div>
        )}
      </div>
    </div>
  );
};

export default ConnectedAccounts;
