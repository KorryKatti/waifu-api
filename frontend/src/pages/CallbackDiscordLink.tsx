import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MetaTags } from '../hooks/useMetaTags';
import api from '../services/api';

const CallbackDiscordLink = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const storedState = localStorage.getItem('link_discord_state');

    if (!code || !state || state !== storedState) {
      localStorage.removeItem('link_discord_state');
      navigate('/settings/connected-accounts?error=invalid_state');
      return;
    }

    localStorage.removeItem('link_discord_state');

    api
      .post('/auth/link/discord', { code, state })
      .then(() => {
        navigate('/settings/connected-accounts?linked=discord');
      })
      .catch((error) => {
        console.error('Discord account linking failed', error);
        navigate('/settings/connected-accounts?error=discord_link_failed');
      });
  }, [searchParams, navigate, user]);

  return (
    <div className="flex justify-center items-center h-screen">
      <MetaTags title="Linking Discord account" description="Connecting your Discord account." noindex />
      <p className="text-xl">Linking your Discord account…</p>
    </div>
  );
};

export default CallbackDiscordLink;
