import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark, Hash, Heart, Image as ImageIcon, MessageCircle, Repeat2,
  Search, Send, Sparkles, Trash2, Users, Video, X
} from 'lucide-react';
import { api } from '../lib/api';
import { compressChatImage } from '../lib/chatImage';
import { useApp } from '../context/AppContext';
import { getCommunityClientId, getCommunityUserName, playUiSfx } from '../lib/community';
import CommunityHubView from './CommunityHubView';

function fmtAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function getYouTubeEmbedUrl(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      const m = u.pathname.match(/\/shorts\/([^/?]+)/);
      if (m) return `https://www.youtube.com/embed/${m[1]}`;
    }
  } catch {}
  return '';
}

export default function SocialsView() {
  const { showToast } = useApp();
  const clientId = getCommunityClientId();
  const userName = getCommunityUserName();
  const imgInputRef = useRef(null);

  const [tab, setTab] = useState('foryou'); // foryou | following | videos | bookmarks | hub
  const [posts, setPosts] = useState([]);
  const [trendingTags, setTrendingTags] = useState([]);
  const [whoToFollow, setWhoToFollow] = useState([]);
  const [followingCount, setFollowingCount] = useState(0);
  const [searchQ, setSearchQ] = useState('');
  const [loading, setLoading] = useState(true);

  // Composer state
  const [body, setBody] = useState('');
  const [tag, setTag] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [posting, setPosting] = useState(false);

  // Replies state
  const [openReplies, setOpenReplies] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});

  const loadFeed = useCallback(async (activeTab = tab, qVal = searchQ) => {
    if (activeTab === 'hub') return;
    try {
      const qs = `?clientId=${encodeURIComponent(clientId)}&tab=${encodeURIComponent(activeTab)}&q=${encodeURIComponent(qVal)}`;
      const res = await api(`/api/socials/posts${qs}`);
      if (res?.ok) {
        setPosts(Array.isArray(res.posts) ? res.posts : []);
        setTrendingTags(Array.isArray(res.trendingTags) ? res.trendingTags : []);
        setWhoToFollow(Array.isArray(res.whoToFollow) ? res.whoToFollow : []);
        setFollowingCount(Number(res.followingCount) || 0);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [clientId, tab, searchQ]);

  useEffect(() => {
    loadFeed(tab, searchQ);
    if (tab === 'hub') return undefined;
    const id = setInterval(() => loadFeed(tab, searchQ), 8000);
    return () => clearInterval(id);
  }, [tab, searchQ, loadFeed]);

  const handleAttachImage = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await compressChatImage(file);
      setImageUrl(dataUrl);
    } catch (err) {
      showToast(err.message || 'Could not attach image');
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if ((!body.trim() && !imageUrl && !videoUrl.trim()) || posting) return;
    setPosting(true);
    try {
      const res = await api('/api/socials/posts', {
        method: 'POST',
        body: {
          clientId,
          authorName: userName,
          body: body.trim(),
          imageUrl,
          videoUrl: videoUrl.trim(),
          tag: tag.trim()
        }
      });
      if (res?.ok) {
        setBody('');
        setTag('');
        setImageUrl('');
        setVideoUrl('');
        setShowVideoInput(false);
        playUiSfx('win');
        showToast('Posted to Socials by Async! +15 XP');
        loadFeed(tab, searchQ);
      }
    } catch (err) {
      showToast(err.message || 'Could not post');
    } finally {
      setPosting(false);
    }
  };

  const toggleAction = async (postId, kind) => {
    try {
      const res = await api(`/api/socials/posts/${encodeURIComponent(postId)}/${kind}`, {
        method: 'POST',
        body: { clientId }
      });
      if (res?.ok) {
        playUiSfx(kind === 'like' ? 'pop' : 'click');
        loadFeed(tab, searchQ);
      }
    } catch {}
  };

  const handleFollow = async (handle) => {
    try {
      const res = await api('/api/socials/follow', {
        method: 'POST',
        body: { clientId, handle }
      });
      if (res?.ok) {
        playUiSfx('click');
        showToast(res.following ? `Following @${handle}` : `Unfollowed @${handle}`);
        loadFeed(tab, searchQ);
      }
    } catch {}
  };

  const handleReply = async (postId) => {
    const txt = String(replyDrafts[postId] || '').trim();
    if (!txt) return;
    try {
      const res = await api(`/api/socials/posts/${encodeURIComponent(postId)}/reply`, {
        method: 'POST',
        body: { clientId, authorName: userName, body: txt }
      });
      if (res?.ok) {
        setReplyDrafts(prev => ({ ...prev, [postId]: '' }));
        playUiSfx('pop');
        loadFeed(tab, searchQ);
      }
    } catch (err) {
      showToast(err.message || 'Reply failed');
    }
  };

  const handleDelete = async (postId) => {
    try {
      await api(`/api/socials/posts/${encodeURIComponent(postId)}`, {
        method: 'DELETE',
        body: { clientId }
      });
      setPosts(prev => prev.filter(p => p.id !== postId));
      showToast('Post deleted');
    } catch (err) {
      showToast(err.message || 'Could not delete');
    }
  };

  if (tab === 'hub') {
    return (
      <div className="view-wrap">
        <div className="page page--wide" style={{ paddingBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <h1 className="serif" style={{ margin: 0, fontSize: 24 }}>Socials by Async</h1>
            <div className="seg">
              <button type="button" onClick={() => setTab('foryou')}>For You</button>
              <button type="button" onClick={() => setTab('following')}>Following</button>
              <button type="button" onClick={() => setTab('videos')}>Videos</button>
              <button type="button" onClick={() => setTab('bookmarks')}>Saved</button>
              <button type="button" className="on" onClick={() => setTab('hub')}>Hub & Arcade</button>
            </div>
          </div>
        </div>
        <CommunityHubView />
      </div>
    );
  }

  return (
    <section className="page page--wide view-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="serif" style={{ margin: 0 }}>Socials by Async</h1>
          <p>Post threads, photos, and videos — follow friends, reply, repost, and explore.</p>
        </div>
        <div className="seg">
          <button type="button" className={tab === 'foryou' ? 'on' : ''} onClick={() => setTab('foryou')}>For You</button>
          <button type="button" className={tab === 'following' ? 'on' : ''} onClick={() => setTab('following')}>Following ({followingCount})</button>
          <button type="button" className={tab === 'videos' ? 'on' : ''} onClick={() => setTab('videos')}>Videos</button>
          <button type="button" className={tab === 'bookmarks' ? 'on' : ''} onClick={() => setTab('bookmarks')}>Saved</button>
          <button type="button" onClick={() => setTab('hub')}>Hub & Arcade</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(240px, 0.55fr)', gap: 18, alignItems: 'start' }}>
        {/* Main Twitter/Threads Feed Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Real Post Composer */}
          <form className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }} onSubmit={handleCreatePost}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--brand)', color: '#0b1220', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 15 }}>
                {(userName || 'G')[0].toUpperCase()}
              </div>
              <textarea
                className="textarea"
                style={{ minHeight: 72, borderRadius: 14, flex: 1, padding: '10px 14px' }}
                placeholder={`What's happening, ${userName}?`}
                maxLength={500}
                value={body}
                onChange={e => setBody(e.target.value)}
              />
            </div>

            {imageUrl && (
              <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line-hi)' }}>
                <img src={imageUrl} alt="Attachment preview" style={{ width: '100%', maxHeight: 320, objectFit: 'cover', display: 'block' }} />
                <button type="button" className="ibtn" style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,0.72)' }} onClick={() => setImageUrl('')}>
                  <X size={14} />
                </button>
              </div>
            )}

            {showVideoInput && (
              <input
                className="input"
                style={{ height: 34, fontSize: 12.5 }}
                placeholder="Paste YouTube link or direct .mp4 URL..."
                value={videoUrl}
                onChange={e => setVideoUrl(e.target.value)}
              />
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <input ref={imgInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { if (e.target.files?.[0]) handleAttachImage(e.target.files[0]); e.target.value = ''; }} />
                <button type="button" className="btn btn--sm" style={{ height: 32 }} onClick={() => imgInputRef.current?.click()}>
                  <ImageIcon size={14} /> Photo
                </button>
                <button type="button" className={`btn btn--sm${showVideoInput ? ' btn--brand' : ''}`} style={{ height: 32 }} onClick={() => setShowVideoInput(v => !v)}>
                  <Video size={14} /> Video
                </button>
                <input
                  className="input"
                  style={{ height: 32, width: 120, fontSize: 12 }}
                  placeholder="#tag"
                  value={tag}
                  onChange={e => setTag(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{body.length}/500</span>
                <button type="submit" className="btn btn--brand btn--sm" disabled={posting || (!body.trim() && !imageUrl && !videoUrl.trim())}>
                  <Send size={13} /> {posting ? 'Posting...' : 'Post'}
                </button>
              </div>
            </div>
          </form>

          {/* Feed List */}
          {loading ? (
            <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--ink3)' }}>Loading feed...</div>
          ) : posts.length === 0 ? (
            <div className="card" style={{ padding: 44, textAlign: 'center', color: 'var(--ink2)' }}>
              <Sparkles size={26} style={{ color: 'var(--brand)', marginBottom: 10 }} />
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>No posts here yet</div>
              <p style={{ margin: '6px 0 0', fontSize: 13 }}>Be the first to share a post, photo, or video on Socials by Async.</p>
            </div>
          ) : (
            posts.map(p => {
              const ytEmbed = p.videoUrl ? getYouTubeEmbedUrl(p.videoUrl) : '';
              const isMine = p.clientId === clientId;
              const repliesOpen = Boolean(openReplies[p.id]);
              return (
                <article key={p.id} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(125,195,255,0.2)', color: 'var(--brand)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {(p.authorName || 'G')[0].toUpperCase()}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14 }}>{p.authorName}</strong>
                          <span style={{ fontSize: 12.5, color: 'var(--ink3)' }}>@{p.handle} · {fmtAgo(p.createdAt)}</span>
                        </div>
                        {p.tag && (
                          <button type="button" onClick={() => setSearchQ(p.tag)} style={{ fontSize: 11.5, color: 'var(--brand)' }}>#{p.tag}</button>
                        )}
                      </div>
                    </div>
                    {!isMine ? (
                      <button
                        type="button"
                        className={`btn btn--sm${p.followingAuthor ? '' : ' btn--primary'}`}
                        style={{ height: 28, fontSize: 12 }}
                        onClick={() => handleFollow(p.handle)}
                      >
                        {p.followingAuthor ? 'Following' : 'Follow'}
                      </button>
                    ) : (
                      <button type="button" className="ibtn" style={{ width: 28, height: 28 }} title="Delete post" onClick={() => handleDelete(p.id)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  {p.body && (
                    <div style={{ fontSize: 14.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', color: 'var(--ink)' }}>
                      {p.body}
                    </div>
                  )}

                  {p.imageUrl && (
                    <img src={p.imageUrl} alt="Post attachment" style={{ width: '100%', maxHeight: 420, objectFit: 'cover', borderRadius: 14, border: '1px solid var(--line)' }} />
                  )}

                  {ytEmbed ? (
                    <iframe
                      src={ytEmbed}
                      title="Embedded video"
                      style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: 14, background: '#000' }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : p.videoUrl ? (
                    <video src={p.videoUrl} controls style={{ width: '100%', maxHeight: 400, borderRadius: 14, background: '#000' }} />
                  ) : null}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, borderTop: '1px solid var(--line)' }}>
                    <button type="button" className="btn btn--sm" style={{ height: 30, background: 'transparent', borderColor: 'transparent', color: repliesOpen ? 'var(--brand)' : 'var(--ink2)' }} onClick={() => setOpenReplies(prev => ({ ...prev, [p.id]: !prev[p.id] }))}>
                      <MessageCircle size={14} /> {p.replyCount || 0}
                    </button>
                    <button type="button" className="btn btn--sm" style={{ height: 30, background: 'transparent', borderColor: 'transparent', color: p.repostedByMe ? '#4ade80' : 'var(--ink2)' }} onClick={() => toggleAction(p.id, 'repost')}>
                      <Repeat2 size={14} /> {p.repostCount || 0}
                    </button>
                    <button type="button" className="btn btn--sm" style={{ height: 30, background: 'transparent', borderColor: 'transparent', color: p.likedByMe ? '#f43f5e' : 'var(--ink2)' }} onClick={() => toggleAction(p.id, 'like')}>
                      <Heart size={14} fill={p.likedByMe ? 'currentColor' : 'none'} /> {p.likeCount || 0}
                    </button>
                    <button type="button" className="btn btn--sm" style={{ height: 30, background: 'transparent', borderColor: 'transparent', color: p.bookmarkedByMe ? 'var(--brand)' : 'var(--ink2)' }} onClick={() => toggleAction(p.id, 'bookmark')}>
                      <Bookmark size={14} fill={p.bookmarkedByMe ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {repliesOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                      {(p.replies || []).map(r => (
                        <div key={r.id} style={{ padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', fontSize: 13 }}>
                          <strong>{r.authorName}</strong> <span style={{ color: 'var(--ink3)', fontSize: 11.5 }}>@{r.handle} · {fmtAgo(r.createdAt)}</span>
                          <div style={{ marginTop: 2, color: 'var(--ink2)' }}>{r.body}</div>
                        </div>
                      ))}
                      <form style={{ display: 'flex', gap: 6 }} onSubmit={e => { e.preventDefault(); handleReply(p.id); }}>
                        <input
                          className="input"
                          style={{ height: 32, flex: 1, fontSize: 12.5 }}
                          placeholder="Post your reply..."
                          value={replyDrafts[p.id] || ''}
                          onChange={e => setReplyDrafts(prev => ({ ...prev, [p.id]: e.target.value }))}
                        />
                        <button type="submit" className="btn btn--brand btn--sm" style={{ height: 32 }}>Reply</button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Right Sidebar: Search, Real Trending Tags, Real Who to Follow */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="search-box" style={{ width: '100%' }}>
            <Search size={14} />
            <input type="search" placeholder="Search posts, #tags, @users..." value={searchQ} onChange={e => setSearchQ(e.target.value)} />
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <Hash size={14} style={{ color: 'var(--brand)' }} /> Trending Tags
            </strong>
            {trendingTags.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink3)' }}>Add a #tag to a post to start trending!</div>
            ) : (
              trendingTags.map(t => (
                <button key={t.tag} type="button" onClick={() => setSearchQ(t.tag)} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0', color: 'var(--ink)' }}>
                  <span style={{ color: 'var(--brand)' }}>#{t.tag}</span>
                  <span style={{ color: 'var(--ink3)', fontSize: 12 }}>{t.count} post{t.count === 1 ? '' : 's'}</span>
                </button>
              ))
            )}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 14 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <Users size={14} style={{ color: 'var(--brand)' }} /> Who to follow
            </strong>
            {whoToFollow.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink3)' }}>Real creators appear here as people post.</div>
            ) : (
              whoToFollow.map(u => (
                <div key={u.handle} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>@{u.handle}</div>
                  </div>
                  <button type="button" className={`btn btn--sm${u.following ? '' : ' btn--primary'}`} style={{ height: 26, fontSize: 11.5 }} onClick={() => handleFollow(u.handle)}>
                    {u.following ? 'Following' : 'Follow'}
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
