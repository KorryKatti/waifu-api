import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MetaTags } from '../hooks/useMetaTags';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ForumTag, CreateForumThreadBody } from '../types';

const ForumNewThread = () => {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const [tag, setTag] = useState<ForumTag | null>(null);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    api
      .get<ForumTag>(`/forum/tags/${slug}`)
      .then((response) => {
        setTag(response.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load tag', err);
        setError('Failed to load tag.');
        setLoading(false);
      });
  }, [slug]);

  if (!user) {
    navigate('/login', { state: { from: { pathname: `/forum/t/${slug}/new` } } });
    return null;
  }

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <MetaTags title="New Thread" description="Creating a new thread." noindex />
        <p className="text-xl">Loading…</p>
      </div>
    );
  }

  if (!tag) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <MetaTags title="Not Found" noindex />
        <p className="text-xl">Tag not found.</p>
      </div>
    );
  }

  const handleCreate = async () => {
    const t = title.trim();
    if (!t) return;
    setCreating(true);
    try {
      const body: CreateForumThreadBody = { title: t };
      const resp = await api.post(`/forum/tags/${slug}/threads`, body);
      navigate(`/forum/thread/${resp.data.id}`);
    } catch (err) {
      console.error('Failed to create thread', err);
      setError('Failed to create thread.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <MetaTags title={`New Thread — ${tag.name}`} description="Start a new discussion." />

      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <button
            onClick={() => navigate(`/forum/t/${slug}`)}
            className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to {tag.name}
          </button>
          <h1 className="text-3xl font-black mt-2">New Thread</h1>
          <p className="text-muted-foreground">Post in {tag.name}</p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            {error}
          </div>
        )}

        <div className="bg-card border border-border rounded-xl p-6">
          <div className="mb-4">
            <label className="block text-sm font-medium text-foreground mb-2">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What's on your mind?"
              className="w-full border border-border rounded-lg p-3 text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none transition bg-background"
            />
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleCreate}
              disabled={creating || !title.trim()}
              className="px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 disabled:opacity-50 transition"
            >
              Create Thread
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForumNewThread;
