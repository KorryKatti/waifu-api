import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MetaTags } from '../hooks/useMetaTags';
import api from '../services/api';
import { ForumTag } from '../types';

const ForumTags = () => {
  const navigate = useNavigate();
  const [tags, setTags] = useState<ForumTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ForumTag[]>('/forum/tags')
      .then((response) => {
        setTags(response.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load forum tags', err);
        setError('Failed to load tags.');
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <MetaTags title="Forum Tags" description="Browse forum threads by tag." noindex />
        <p className="text-xl">Loading tags…</p>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <MetaTags title="Forum Tags" description="Browse forum threads by tag." />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-black">Forum Tags</h1>
            <p className="text-muted-foreground">Browse threads by tag</p>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            {error}
          </div>
        )}

        <div className="space-y-2">
          {tags.map((tag) => (
            <div
              key={tag.id}
              className="bg-card border border-border rounded-xl p-4 flex items-center justify-between group cursor-pointer"
              onClick={() => navigate(`/forum/t/${tag.slug}`)}
            >
              <div>
                <h3 className="text-lg font-bold group-hover:text-primary transition">
                  {tag.name}
                </h3>
                <p className="text-xs text-muted-foreground">{tag.description}</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium">{tag.position} threads</span>
              </div>
            </div>
          ))}

          {tags.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              No tags yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForumTags;
