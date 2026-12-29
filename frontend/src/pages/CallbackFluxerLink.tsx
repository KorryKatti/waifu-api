import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MetaTags } from '../hooks/useMetaTags';
import api from '../services/api';

const CallbackFluxerLink = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const storedState = localStorage.getItem('link_fluxer_state');

    if (!code || !state || state !== storedState) {
      localStorage.removeItem('link_fluxer_state');
      navigate('/settings/connected-accounts?error=invalid_state');
      return;
    }

    localStorage.removeItem('link_fluxer_state');

    api
      .post('/auth/link/fluxer', { code, state })
      .then(() => {
        navigate('/settings/connected-accounts?linked=fluxer');
      })
      .catch((error) => {
        console.error('Fluxer account linking failed', error);
        navigate('/settings/connected-accounts?error=fluxer_link_failed');
      });
  }, [searchParams, navigate, user]);

  return (
    <div className="flex justify-center items-center h-screen">
      <MetaTags title="Linking Fluxer account" description="Connecting your Fluxer account." noindex />
      <p className="text-xl">Linking your Fluxer account…</p>
    </div>
  );
};

export default CallbackFluxerLink;
