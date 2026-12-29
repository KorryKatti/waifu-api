import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MetaTags } from '../hooks/useMetaTags';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ForumThreadDetail, VoteForumPostBody, CreateForumPostBody, VoteForumPostResponse, Role } from '../types';

declare const marked: any;

const ForumThread = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [detail, setDetail] = useState<ForumThreadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [voting, setVoting] = useState<Set<number>>(new Set());

  const threadId = id ? parseInt(id, 10) : NaN;

  useEffect(() => {
    if (!threadId || isNaN(threadId)) return;
    loadThread();
  }, [threadId]);

  const loadThread = async () => {
    try {
      const resp = await api.get<ForumThreadDetail>(`/forum/threads/${threadId}`, {
        params: { page: '1', pageSize: '50' },
      });
      setDetail(resp.data);
      setLoading(false);
    } catch (err) {
      console.error('Failed to load thread', err);
      setError('Failed to load thread.');
      setLoading(false);
    }
  };

  const handleNewPost = async () => {
    if (!user) {
      navigate('/login', { state: { from: { pathname: `/forum/thread/${threadId}` } } });
      return;
    }
    const content = replyContent.trim();
    if (!content) return;
    setPosting(true);
    try {
      const body: CreateForumPostBody = { content };
      const resp = await api.post(`/forum/threads/${threadId}/posts`, body);
      setDetail((prev) => {
        if (!prev) return prev;
        const newPost = resp.data as any;
        return {
          ...prev,
          posts: [
            ...prev.posts,
            {
              id: newPost.id,
              content: newPost.content,
              createdAt: newPost.createdAt,
              score: newPost.score,
              userId: newPost.userId,
              userName: newPost.userName,
              userRole: newPost.userRole,
            },
          ],
          total: prev.total + 1,
        };
      });
      setReplyContent('');
    } catch (err) {
      console.error('Failed to create post', err);
      setError('Failed to post reply.');
    } finally {
      setPosting(false);
    }
  };

  const handleVote = async (postId: number | string, vote: 1 | -1) => {
    if (!user) {
      navigate('/login', { state: { from: { pathname: `/forum/thread/${threadId}` } } });
      return;
    }
    const numericId = typeof postId === 'string' ? parseInt(postId, 10) : postId;
    if (voting.has(numericId)) return;
    setVoting((prev) => new Set([...prev, numericId]));
    try {
      const body: VoteForumPostBody = { vote };
      const resp = await api.post<VoteForumPostResponse>(`/forum/posts/${numericId}/vote`, body);
      setDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          posts: prev.posts.map((p) =>
            p.id === numericId ? { ...p, score: resp.data.score } : p
          ),
        };
      });
    } catch (err) {
      console.error('Failed to vote', err);
      setError('Failed to vote.');
    } finally {
      setVoting((prev) => {
        const next = new Set(prev);
        next.delete(numericId);
        return next;
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <MetaTags title="Forum Thread" description="Loading thread." noindex />
        <p className="text-xl">Loading…</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <MetaTags title="Not Found" noindex />
        <p className="text-xl">Thread not found.</p>
      </div>
    );
  }

  const canPost = !!user;
  const canModerate = user
    ? user.role === Role.Moderator || user.role === Role.Admin
    : false;

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <MetaTags
        title={detail.thread.title}
        description={`Forum thread by ${detail.thread.userName}`}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate('/forum/tags')}
            className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to tags
          </button>
          <h1 className="text-2xl font-black">{detail.thread.title}</h1>
          <div className="flex items-center gap-2">
            {detail.thread.isPinned && (
              <span className="text-xs font-semibold text-primary-foreground bg-primary/10 px-1.5 py-0.5 rounded">
                Pinned
              </span>
            )}
            {detail.thread.isLocked && canModerate && (
              <span className="text-xs font-semibold text-destructive bg-destructive/10 px-1.5 py-0.5 rounded">
                Locked
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            {error}
          </div>
        )}

        {/* Original Post */}
        <div className="bg-card border border-border rounded-xl p-5 mb-6 relative">
          <div className="flex gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium text-sm">
              {detail.thread.userName.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground text-sm">
                  {detail.thread.userName}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded ${
                    detail.thread.userRole === 'Admin'
                      ? 'role-chip-admin'
                      : detail.thread.userRole === 'Moderator'
                      ? 'role-chip-mod'
                      : 'role-chip-user'
                  }`}
                >
                  {detail.thread.userRole}
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                {new Date(detail.thread.createdAt).toLocaleString()}
              </span>
            </div>
          </div>
          <div
            className="markdown-content prose prose-sm max-w-none"
            dangerouslySetInnerHTML={{ __html: marked.parse(detail.thread.title) }}
          ></div>
          <div className="flex items-center gap-4 mt-4 pt-4 border-t border-border text-xs text-muted-foreground">
            <button
              onClick={() => handleVote(detail.thread.id as number, 1)}
              disabled={voting.has(detail.thread.id)}
              className="vote-btn text-muted-foreground hover:text-primary p-1.5 flex items-center gap-1"
            >
              ▲ <span className="ml-1">{detail.thread.isPinned ? '—' : ''}</span>
            </button>
            <button
              onClick={() => handleVote(detail.thread.id as number, -1)}
              disabled={voting.has(detail.thread.id)}
              className="vote-btn text-muted-foreground hover:text-destructive p-1.5 flex items-center gap-1"
            >
              ▼ <span className="ml-1">—</span>
            </button>
            {canPost && (
              <button className="text-primary hover:text-primary/90 font-medium">Reply</button>
            )}
          </div>
        </div>

        {/* Replies */}
        <h3 className="text-lg font-bold mb-4">Replies ({detail.posts.length})</h3>

        <div className="space-y-4">
          {detail.posts.map((post) => (
            <div key={post.id} className="bg-card border border-border rounded-xl p-5">
              <div className="flex gap-3 mb-3">
                <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium text-sm">
                  {post.userName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground text-sm">
                      {post.userName}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        post.userRole === 'Admin'
                          ? 'role-chip-admin'
                          : post.userRole === 'Moderator'
                          ? 'role-chip-mod'
                          : 'role-chip-user'
                      }`}
                    >
                      {post.userRole}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Date(post.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
              <div
                className="markdown-content prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: marked.parse(post.content) }}
              ></div>
              <div className="flex items-center gap-4 mt-4 pt-4 border-t border-border text-xs text-muted-foreground">
                <button
                  onClick={() => handleVote(post.id, 1)}
                  disabled={voting.has(post.id)}
                  className="vote-btn text-muted-foreground hover:text-primary p-1.5 flex items-center gap-1"
                >
                  ▲ <span className="ml-1">{post.score}</span>
                </button>
                <button
                  onClick={() => handleVote(post.id, -1)}
                  disabled={voting.has(post.id)}
                  className="vote-btn text-muted-foreground hover:text-destructive p-1.5 flex items-center gap-1"
                >
                  ▼ <span className="ml-1">—</span>
                </button>
                <button className="text-primary hover:text-primary/90 font-medium">
                  Reply
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Reply Composer */}
        {canPost ? (
          <div className="mt-8 bg-card border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-muted-foreground mb-3">
              Write a reply
            </h3>
            <textarea
              id="reply-body"
              rows={4}
              className="w-full border border-border rounded-lg p-3 text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none transition bg-background"
              placeholder="Write your reply in Markdown..."
              value={replyContent}
              onChange={(e) => setReplyContent(e.target.value)}
            />
            <div className="mt-3 flex items-center justify-between">
              <div className="text-xs text-muted-foreground">Markdown supported</div>
              <button
                onClick={handleNewPost}
                disabled={posting || !replyContent.trim()}
                className="px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 disabled:opacity-50 transition"
              >
                Post Reply
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 p-4 rounded-lg bg-muted/50 border border-border text-sm text-muted-foreground text-center">
            <p>
              Log in to reply to this thread.
              {' '}
              <a
                href="/login"
                className="text-primary hover:underline font-medium"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/login', { state: { from: { pathname: `/forum/thread/${threadId}` } } });
                }}
              >
                Log in
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ForumThread;
