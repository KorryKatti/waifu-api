// Package httpapi
//
// Forum routes live here. The forum is tag-based: every thread belongs to one
// tag, and posts live under threads. Read endpoints are public; write endpoints
// require authentication.

package httpapi

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"waifuapi/internal/apierror"
	"waifuapi/internal/config"
)

// registerForumRoutes mounts the forum endpoints.
func (s *Server) registerForumRoutes(mux *http.ServeMux) {
	base := s.cfg.BasePathOrRoot()

	// Tags.
	mux.HandleFunc("GET "+base+"forum/tags", s.handleListForumTags)

	// Threads within a tag.
	mux.HandleFunc("GET "+base+"forum/tags/{slug}", s.handleListForumThreadsByTag)

	// Thread detail + posts.
	mux.HandleFunc("GET "+base+"forum/threads/{id}", s.handleGetForumThread)

	// Write endpoints (auth required).
	mux.HandleFunc("POST "+base+"forum/tags/{slug}/threads", s.handleCreateForumThread)
	mux.HandleFunc("POST "+base+"forum/threads/{id}/posts", s.handleCreateForumPost)
	mux.HandleFunc("POST "+base+"forum/posts/{id}/vote", s.handleVoteForumPost)
}

// ---------------------------------------------------------------------------
// GET /forum/tags
// ---------------------------------------------------------------------------

// forumTag is the wire shape of a tag.
type forumTag struct {
	ID          int64  `json:"id"`
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	Position    int    `json:"position"`
}

// handleListForumTags serves GET /forum/tags.
func (s *Server) handleListForumTags(w http.ResponseWriter, r *http.Request) {
	tags, err := s.repo.GetForumTags(r.Context())
	if err != nil {
		s.logError(r, "list forum tags", err)
		internalServerError(w, r)
		return
	}

	out := make([]forumTag, 0, len(tags))
	for _, t := range tags {
		out = append(out, forumTag{
			ID:          t.ID,
			Name:        t.Name,
			Slug:        t.Slug,
			Description: t.Description,
			Position:    t.Position,
		})
	}

	writeJSON(w, http.StatusOK, out)
}

// ---------------------------------------------------------------------------
// GET /forum/tags/{slug}
// ---------------------------------------------------------------------------

// forumThread is the wire shape of a thread in a list.
type forumThread struct {
	ID        int64  `json:"id"`
	Title     string `json:"title"`
	IsLocked  bool   `json:"isLocked"`
	IsPinned  bool   `json:"isPinned"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
	UserID    int64  `json:"userId"`
	UserName  string `json:"userName"`
}

// forumThreadList is the response of GET /forum/tags/{slug}.
type forumThreadList struct {
	Tag       forumTag     `json:"tag"`
	Threads   []forumThread `json:"threads"`
	Page      int          `json:"page"`
	PageSize  int          `json:"pageSize"`
	Total     int64        `json:"total"`
	TotalPages int         `json:"totalPages"`
}

// handleListForumThreadsByTag serves GET /forum/tags/{slug}.
func (s *Server) handleListForumThreadsByTag(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	if slug == "" {
		writeAPIError(w, r, apierror.BadRequest("A tag slug is required."))
		return
	}

	tag, err := s.repo.GetForumTagBySlug(r.Context(), slug)
	if err != nil {
		s.logError(r, "get forum tag by slug", err)
		internalServerError(w, r)
		return
	}

	page, pageSize, err := parseForumPagination(r)
	if err != nil {
		writeAPIError(w, r, err)
		return
	}

	threads, total, err := s.repo.GetForumThreadsByTag(r.Context(), tag.ID, page, pageSize)
	if err != nil {
		s.logError(r, "list forum threads by tag", err)
		internalServerError(w, r)
		return
	}

	// Load user names for each thread.
	userIDs := make([]int64, 0, len(threads))
	for _, t := range threads {
		userIDs = append(userIDs, t.UserID)
	}
	users, err := s.repo.GetUsersByIDsMap(r.Context(), userIDs)
	if err != nil {
		s.logError(r, "get users for forum threads", err)
		internalServerError(w, r)
		return
	}

	outThreads := make([]forumThread, 0, len(threads))
	for _, t := range threads {
		u := users[t.UserID]
		outThreads = append(outThreads, forumThread{
			ID:        t.ID,
			Title:     t.Title,
			IsLocked:  t.IsLocked,
			IsPinned:  t.IsPinned,
			CreatedAt: t.CreatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
			UpdatedAt: t.UpdatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
			UserID:    t.UserID,
			UserName:  u.Name,
		})
	}

	totalPages := 0
	if pageSize > 0 {
		totalPages = int((total + int64(pageSize) - 1) / int64(pageSize))
	}

	writeJSON(w, http.StatusOK, forumThreadList{
		Tag: forumTag{
			ID:          tag.ID,
			Name:        tag.Name,
			Slug:        tag.Slug,
			Description: tag.Description,
			Position:    tag.Position,
		},
		Threads:   outThreads,
		Page:      page,
		PageSize:  pageSize,
		Total:     total,
		TotalPages: totalPages,
	})
}

// ---------------------------------------------------------------------------
// GET /forum/threads/{id}
// ---------------------------------------------------------------------------

// forumPost is the wire shape of a post.
type forumPost struct {
	ID        int64  `json:"id"`
	Content   string `json:"content"`
	CreatedAt string `json:"createdAt"`
	Score     int    `json:"score"`
	UserID    int64  `json:"userId"`
	UserName  string `json:"userName"`
	UserRole  string `json:"userRole"`
}

// forumThreadDetail is the response of GET /forum/threads/{id}.
type forumThreadDetail struct {
	Thread forumThread `json:"thread"`
	Posts  []forumPost  `json:"posts"`
	Page   int          `json:"page"`
	PageSize int         `json:"pageSize"`
	Total   int64        `json:"total"`
	TotalPages int        `json:"totalPages"`
}

// handleGetForumThread serves GET /forum/threads/{id}.
func (s *Server) handleGetForumThread(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathInt64(r, "id")
	if err != nil {
		writeAPIError(w, r, err)
		return
	}

	thread, err := s.repo.GetForumThreadByID(r.Context(), id)
	if err != nil {
		s.logError(r, "get forum thread by id", err)
		internalServerError(w, r)
		return
	}

	page, pageSize, err := parseForumPagination(r)
	if err != nil {
		writeAPIError(w, r, err)
		return
	}

	posts, total, err := s.repo.GetForumPostsByThread(r.Context(), id, page, pageSize)
	if err != nil {
		s.logError(r, "list forum posts by thread", err)
		internalServerError(w, r)
		return
	}

	// Load users for thread author and post authors.
	userIDs := make([]int64, 0, len(posts)+1)
	userIDs = append(userIDs, thread.UserID)
	for _, p := range posts {
		userIDs = append(userIDs, p.UserID)
	}
	users, err := s.repo.GetUsersByIDsMap(r.Context(), userIDs)
	if err != nil {
		s.logError(r, "get users for forum thread", err)
		internalServerError(w, r)
		return
	}

	outPosts := make([]forumPost, 0, len(posts))
	for _, p := range posts {
		u := users[p.UserID]
		role := config.Role(u.Role)
		outPosts = append(outPosts, forumPost{
			ID:        p.ID,
			Content:   p.Content,
			CreatedAt: p.CreatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
			Score:     p.Score,
			UserID:    p.UserID,
			UserName:  u.Name,
			UserRole:  role.String(),
		})
	}

	totalPages := 0
	if pageSize > 0 {
		totalPages = int((total + int64(pageSize) - 1) / int64(pageSize))
	}

	writeJSON(w, http.StatusOK, forumThreadDetail{
		Thread: forumThread{
			ID:        thread.ID,
			Title:     thread.Title,
			IsLocked:  thread.IsLocked,
			IsPinned:  thread.IsPinned,
			CreatedAt: thread.CreatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
			UpdatedAt: thread.UpdatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
			UserID:    thread.UserID,
			UserName:  users[thread.UserID].Name,
		},
		Posts:     outPosts,
		Page:      page,
		PageSize:  pageSize,
		Total:     total,
		TotalPages: totalPages,
	})
}

// ---------------------------------------------------------------------------
// POST /forum/tags/{slug}/threads
// ---------------------------------------------------------------------------

// createForumThreadRequest is the request body for creating a thread.
type createForumThreadRequest struct {
	Title string `json:"title"`
}

// handleCreateForumThread serves POST /forum/tags/{slug}/threads.
func (s *Server) handleCreateForumThread(w http.ResponseWriter, r *http.Request) {
	caller := s.requireAuth(w, r)
	if caller == nil {
		return
	}

	// Aggressive rate limit: 1 thread per 15 minutes per user.
	// Encourages using Discord for discussion instead.
	if !s.rateLimiter.Allow(caller.UserID, "forum:create_thread", 1, 15*time.Minute) {
		writeAPIError(w, r, apierror.BadRequest("You may only create one thread every 15 minutes. Consider using Discord instead."))
		return
	}

	slug := r.PathValue("slug")
	if slug == "" {
		writeAPIError(w, r, apierror.BadRequest("A tag slug is required."))
		return
	}

	var body createForumThreadRequest
	if err := decodeJSONBody(r, &body); err != nil {
		writeAPIError(w, r, err)
		return
	}

	title := strings.TrimSpace(body.Title)
	if title == "" {
		writeAPIError(w, r, apierror.BadRequest("A title is required."))
		return
	}
	if len(title) > 200 {
		writeAPIError(w, r, apierror.BadRequest("Title must be 200 characters or less."))
		return
	}

	tag, err := s.repo.GetForumTagBySlug(r.Context(), slug)
	if err != nil {
		s.logError(r, "get forum tag by slug", err)
		internalServerError(w, r)
		return
	}

	thread, err := s.repo.CreateForumThread(r.Context(), tag.ID, caller.UserID, title)
	if err != nil {
		s.logError(r, "create forum thread", err)
		internalServerError(w, r)
		return
	}

	writeJSON(w, http.StatusCreated, forumThread{
		ID:        thread.ID,
		Title:     thread.Title,
		IsLocked:  thread.IsLocked,
		IsPinned:  thread.IsPinned,
		CreatedAt: thread.CreatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
		UpdatedAt: thread.UpdatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
		UserID:    thread.UserID,
		UserName:  caller.Name,
	})
}

// ---------------------------------------------------------------------------
// POST /forum/threads/{id}/posts
// ---------------------------------------------------------------------------

// createForumPostRequest is the request body for creating a post.
type createForumPostRequest struct {
	Content string `json:"content"`
}

// handleCreateForumPost serves POST /forum/threads/{id}/posts.
func (s *Server) handleCreateForumPost(w http.ResponseWriter, r *http.Request) {
	caller := s.requireAuth(w, r)
	if caller == nil {
		return
	}

	// Aggressive rate limit: 5 replies per 10 minutes per user.
	// Encourages using Discord for discussion instead.
	if !s.rateLimiter.Allow(caller.UserID, "forum:create_post", 5, 10*time.Minute) {
		writeAPIError(w, r, apierror.BadRequest("You may only post 5 replies every 10 minutes. Consider using Discord instead."))
		return
	}

	id, err := parsePathInt64(r, "id")
	if err != nil {
		writeAPIError(w, r, err)
		return
	}

	var body createForumPostRequest
	if err := decodeJSONBody(r, &body); err != nil {
		writeAPIError(w, r, err)
		return
	}

	content := strings.TrimSpace(body.Content)
	if content == "" {
		writeAPIError(w, r, apierror.BadRequest("Content is required."))
		return
	}
	if len(content) > 5000 {
		writeAPIError(w, r, apierror.BadRequest("Content must be 5000 characters or less."))
		return
	}

	_, err = s.repo.GetForumThreadByID(r.Context(), id)
	if err != nil {
		s.logError(r, "get forum thread by id", err)
		internalServerError(w, r)
		return
	}

	post, err := s.repo.CreateForumPost(r.Context(), id, caller.UserID, content)
	if err != nil {
		s.logError(r, "create forum post", err)
		internalServerError(w, r)
		return
	}

	u, err := s.repo.GetUserByID(r.Context(), caller.UserID)
	if err != nil {
		s.logError(r, "get user for forum post", err)
		internalServerError(w, r)
		return
	}

	role := config.Role(u.Role)

	writeJSON(w, http.StatusCreated, forumPost{
		ID:        post.ID,
		Content:   post.Content,
		CreatedAt: post.CreatedAt.Format("2006-01-02T15:04:05.000Z07:00"),
		Score:     post.Score,
		UserID:    post.UserID,
		UserName:  u.Name,
		UserRole:  role.String(),
	})
}

// ---------------------------------------------------------------------------
// POST /forum/posts/{id}/vote
// ---------------------------------------------------------------------------

// voteForumPostRequest is the request body for voting.
type voteForumPostRequest struct {
	Vote int `json:"vote"` // 1 = up, -1 = down
}

// handleVoteForumPost serves POST /forum/posts/{id}/vote.
func (s *Server) handleVoteForumPost(w http.ResponseWriter, r *http.Request) {
	caller := s.requireAuth(w, r)
	if caller == nil {
		return
	}

	id, err := parsePathInt64(r, "id")
	if err != nil {
		writeAPIError(w, r, err)
		return
	}

	var body voteForumPostRequest
	if err := decodeJSONBody(r, &body); err != nil {
		writeAPIError(w, r, err)
		return
	}

	score, err := s.repo.VoteOnForumPost(r.Context(), id, caller.UserID, body.Vote)
	if err != nil {
		s.logError(r, "vote on forum post", err)
		internalServerError(w, r)
		return
	}

	writeJSON(w, http.StatusOK, map[string]int{"score": score})
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// parseForumPagination reads page and pageSize from query params for forum routes.
func parseForumPagination(r *http.Request) (int, int, error) {
	page := 1
	pageSize := 30

	if v := r.URL.Query().Get("page"); v != "" {
		p, err := strconv.Atoi(v)
		if err != nil || p < 1 {
			return 0, 0, apierror.BadRequest("'page' must be a positive integer.")
		}
		page = p
	}
	if v := r.URL.Query().Get("pageSize"); v != "" {
		ps, err := strconv.Atoi(v)
		if err != nil || ps < 1 || ps > 100 {
			return 0, 0, apierror.BadRequest("'pageSize' must be between 1 and 100.")
		}
		pageSize = ps
	}
	return page, pageSize, nil
}
