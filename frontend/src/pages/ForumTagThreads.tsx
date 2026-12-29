import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MetaTags } from '../hooks/useMetaTags';
import api from '../services/api';
import { ForumThread, ForumTag } from '../types';

const ForumTagThreads = () => {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug: string }>();
  const [tag, setTag] = useState<ForumTag | null>(null);
  const [threads, setThreads] = useState<ForumThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  useEffect(() => {
    if (!slug) return;
    loadTag();
  }, [slug]);

  const loadTag = async () => {
    try {
      const [tagResp, threadsResp] = await Promise.all([
        api.get<ForumTag>(`/forum/tags/${slug}`),
        api.get<ForumThreadList>(`/forum/tags/${slug}`, {
          params: { page: page.toString(), pageSize: pageSize.toString() },
        }),
      ]);
      setTag(tagResp.data);
      setThreads(threadsResp.data.threads);
      setTotal(threadsResp.data.total);
      setTotalPages(threadsResp.data.totalPages);
      setLoading(false);
    } catch (err) {
      console.error('Failed to load tag threads', err);
      setError('Failed to load threads.');
      setLoading(false);
    }
  };

  const handleNewThread = () => {
    navigate(`/forum/t/${slug}/new`);
  };

  const handlePageChange = (delta: number) => {
    const newPage = page + delta;
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
    loadTag();
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <MetaTags title="Forum Tag" description="Loading tag threads." noindex />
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

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <MetaTags title={`${tag.name} — Forum`} description={tag.description} />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-black">{tag.name}</h1>
            <p className="text-muted-foreground">{tag.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-primary-foreground bg-primary/10 px-2 py-0.5 rounded">
              {threads.length} threads
            </span>
            <button
              onClick={handleNewThread}
              className="px-3 py-1.5 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 transition"
            >
              New Thread
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            {error}
          </div>
        )}

        <div className="space-y-2">
          {threads.map((thread) => (
            <div
              key={thread.id}
              className="bg-card border border-border rounded-xl p-4 flex items-center justify-between group cursor-pointer"
              onClick={() => navigate(`/forum/thread/${thread.id}`)}
            >
              <div>
                <h3 className="text-lg font-bold group-hover:text-primary transition">
                  {thread.title}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  by {thread.userName} · {new Date(thread.updatedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {thread.isPinned && (
                  <span className="text-xs font-semibold text-primary-foreground bg-primary/10 px-1.5 py-0.5 rounded">
                    Pinned
                  </span>
                )}
                {thread.isLocked && (
                  <span className="text-xs font-semibold text-destructive bg-destructive/10 px-1.5 py-0.5 rounded">
                    Locked
                  </span>
                )}
              </div>
            </div>
          ))}

          {threads.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              No threads yet. Be the first to start one!
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="mt-8 flex items-center justify-between text-sm text-muted-foreground">
            <button
              onClick={() => handlePageChange(-1)}
              disabled={page === 1}
              className="px-3 py-1 rounded hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none"
            >
              ← Prev
            </button>
            <span className="flex-1 text-center">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => handlePageChange(1)}
              disabled={page >= totalPages}
              className="px-3 py-1 rounded hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none"
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ForumTagThreads;
