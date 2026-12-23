import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft, Bell, BellRing, MessageSquare, Play,
  Search, Send, ThumbsUp, Trash2, Tv, UserCheck, Users
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import WatchPartySidebar, { getWatchPartyClientId, getWatchPartyUserName } from './WatchPartySidebar';

const TOPICS = [
  { id: 'trending', label: 'Trending' },
  { id: 'gaming', label: 'Gaming', q: 'gaming highlights gameplay' },
  { id: 'music', label: 'Music', q: 'official music video' },
  { id: 'tech', label: 'Tech', q: 'technology coding review' },
  { id: 'subs', label: 'Subscriptions' }
];

function getVisitorIdentity() {
  try {
    let cid = localStorage.getItem('async_live_cid') || '';
    if (!cid) {
      cid = 'cid_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('async_live_cid', cid);
    }
    const name = String(localStorage.getItem('async_visitor_name') || '').trim();
    return { cid, name };
  } catch {
    return { cid: '', name: '' };
  }
}

export default function YouTubeSection({ joinedParty = null, onClearJoinedParty = null } = {}) {
  const { showToast } = useApp();

  const [ytParty, setYtParty] = useState(null);
  const [partyOpen, setPartyOpen] = useState(true);
  const [bursts, setBursts] = useState([]);

  const triggerBurst = useCallback((b) => {
    const id = b?.id || ('ytb_' + Date.now() + Math.random());
    setBursts(prev => [...prev.slice(-8), { id, emoji: b?.emoji || '🔥' }]);
    setTimeout(() => setBursts(prev => prev.filter(x => x.id !== id)), 2200);
  }, []);

  const [topic, setTopic] = useState('trending');
  const [searchInput, setSearchInput] = useState('');
  const [videos, setVideos] = useState([]);
  const [shorts, setShorts] = useState([]);
  const [channels, setChannels] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeVideo, setActiveVideo] = useState(null);
  const [videoInfo, setVideoInfo] = useState(null);
  const [social, setSocial] = useState({
    likesCount: 0,
    userLiked: false,
    reactions: [],
    comments: [],
    channelSubCount: 0,
    userSubscribed: false
  });
  const [socialBusy, setSocialBusy] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const [activeChannel, setActiveChannel] = useState(null);
  const [channelLoading, setChannelLoading] = useState(false);

  const { cid: clientId, name: visitorName } = getVisitorIdentity();

  const loadFeed = useCallback(async (nextTopic = 'trending', customQ = '') => {
    setLoading(true);
    try {
      if (customQ.trim()) {
        // Fetch unfiltered search (videos + channels + shorts) and a dedicated channels lookup in parallel
        const q = customQ.trim();
        const [allRes, chRes] = await Promise.all([
          api(`/api/youtube/search?q=${encodeURIComponent(q)}`),
          api(`/api/youtube/search?q=${encodeURIComponent(q)}&type=channels`).catch(() => ({ channels: [] }))
        ]);
        const seenCh = new Set();
        const mergedCh = [];
        for (const c of [...(allRes.channels || []), ...(chRes.channels || [])]) {
          if (!c?.id || seenCh.has(c.id)) continue;
          seenCh.add(c.id);
          mergedCh.push(c);
        }
        setVideos(allRes.videos || []);
        setShorts(allRes.shorts || []);
        setChannels(mergedCh);
      } else if (nextTopic === 'subs') {
        const d = await api('/api/youtube/subscriptions');
        setSubscriptions(d.subscriptions || []);
      } else if (nextTopic === 'trending') {
        const d = await api('/api/youtube/trending');
        setVideos(d.videos || []);
        setShorts(d.shorts || []);
        setChannels(d.channels || []);
      } else {
        const tObj = TOPICS.find(t => t.id === nextTopic);
        const d = await api(`/api/youtube/search?q=${encodeURIComponent(tObj?.q || nextTopic)}`);
        setVideos(d.videos || []);
        setShorts(d.shorts || []);
        setChannels(d.channels || []);
      }
    } catch {
      setVideos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed(topic);
  }, [topic, loadFeed]);

  const fetchSocial = useCallback(async (videoId, channelId = '') => {
    if (!videoId) return;
    try {
      const qs = channelId ? `?channelId=${encodeURIComponent(channelId)}` : '';
      const d = await api(`/api/youtube/video/${encodeURIComponent(videoId)}/social${qs}`);
      setSocial({
        likesCount: d.likesCount || 0,
        userLiked: Boolean(d.userLiked),
        reactions: Array.isArray(d.reactions) ? d.reactions : [],
        comments: Array.isArray(d.comments) ? d.comments : [],
        channelSubCount: d.channelSubCount || 0,
        userSubscribed: Boolean(d.userSubscribed)
      });
    } catch {}
  }, []);

  useEffect(() => {
    if (!activeVideo?.id) {
      setVideoInfo(null);
      return;
    }
    fetchSocial(activeVideo.id, activeVideo.channelId || '');
    api(`/api/youtube/video/${encodeURIComponent(activeVideo.id)}/info`)
      .then(d => setVideoInfo(d || null))
      .catch(() => setVideoInfo(null));
  }, [activeVideo, fetchSocial]);

  const openVideo = (vid) => {
    setActiveChannel(null);
    setVideoInfo(null);
    setActiveVideo(vid);
    setCommentText('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (ytParty && ytParty.hostClientId === getWatchPartyClientId()) {
      api(`/api/watchparty/${encodeURIComponent(ytParty.code)}/sync`, {
        method: 'POST',
        body: {
          hostClientId: getWatchPartyClientId(),
          mediaType: 'youtube',
          mediaId: vid.id,
          mediaTitle: vid.title
        }
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (joinedParty && joinedParty.mediaType === 'youtube' && joinedParty.mediaId) {
      setYtParty(joinedParty);
      setPartyOpen(true);
      setActiveChannel(null);
      setActiveVideo({ id: joinedParty.mediaId, title: joinedParty.mediaTitle || 'AsyncTube Watch Party' });
    }
  }, [joinedParty]);

  const handleHostYtParty = async () => {
    if (!activeVideo?.id) return;
    if (ytParty) {
      setPartyOpen(o => !o);
      return;
    }
    try {
      const res = await api('/api/watchparty/create', {
        method: 'POST',
        body: {
          hostClientId: getWatchPartyClientId(),
          hostName: getWatchPartyUserName(),
          mediaType: 'youtube',
          mediaId: activeVideo.id,
          mediaTitle: videoInfo?.title || activeVideo.title
        }
      });
      if (res?.party) {
        setYtParty(res.party);
        setPartyOpen(true);
        showToast(`AsyncTube Watch Party ${res.party.code} started!`);
      }
    } catch (err) {
      showToast(err.message || 'Could not start Watch Party');
    }
  };

  const openChannel = async (channelId, fallbackName = '', fallbackAvatar = '') => {
    if (!channelId) return;
    setActiveVideo(null);
    setChannelLoading(true);
    setActiveChannel({
      id: channelId,
      title: fallbackName || 'AsyncTube Channel',
      avatar: fallbackAvatar || '',
      banner: '',
      description: '',
      videos: []
    });
    try {
      const [chData, socData] = await Promise.all([
        api(`/api/youtube/channel?id=${encodeURIComponent(channelId)}`),
        api(`/api/youtube/video/_channel_/social?channelId=${encodeURIComponent(channelId)}`).catch(() => ({}))
      ]);
      setActiveChannel({
        id: chData.id || channelId,
        title: chData.title || fallbackName || 'AsyncTube Channel',
        avatar: chData.avatar || fallbackAvatar || '',
        banner: chData.banner || '',
        description: chData.description || '',
        videos: chData.videos || []
      });
      setSocial(prev => ({
        ...prev,
        channelSubCount: socData?.channelSubCount || 0,
        userSubscribed: Boolean(socData?.userSubscribed)
      }));
    } catch (err) {
      showToast(err.message || 'Could not load channel');
    } finally {
      setChannelLoading(false);
    }
  };

  const handleToggleLike = async () => {
    if (!activeVideo?.id || socialBusy) return;
    setSocialBusy(true);
    try {
      const d = await api(`/api/youtube/video/${encodeURIComponent(activeVideo.id)}/like`, { method: 'POST' });
      setSocial(prev => ({ ...prev, userLiked: Boolean(d.liked), likesCount: d.likesCount ?? prev.likesCount }));
    } catch (err) {
      showToast(err.message);
    } finally {
      setSocialBusy(false);
    }
  };

  const handleToggleReaction = async (emoji) => {
    if (!activeVideo?.id || socialBusy) return;
    setSocialBusy(true);
    try {
      const d = await api(`/api/youtube/video/${encodeURIComponent(activeVideo.id)}/react`, {
        method: 'POST',
        body: { emoji }
      });
      if (Array.isArray(d.reactions)) {
        setSocial(prev => ({ ...prev, reactions: d.reactions }));
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setSocialBusy(false);
    }
  };

  const handleToggleSubscribe = async (channelId, channelName, channelAvatar) => {
    if (!channelId || socialBusy) return;
    setSocialBusy(true);
    try {
      const d = await api(`/api/youtube/channels/${encodeURIComponent(channelId)}/subscribe`, {
        method: 'POST',
        body: { channelName, channelAvatar }
      });
      setSocial(prev => ({
        ...prev,
        userSubscribed: Boolean(d.subscribed),
        channelSubCount: d.subscriberCount ?? prev.channelSubCount
      }));
      showToast(d.subscribed ? `Subscribed to ${channelName}` : `Unsubscribed from ${channelName}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setSocialBusy(false);
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean || !activeVideo?.id || commentBusy) return;
    setCommentBusy(true);
    try {
      const d = await api(`/api/youtube/video/${encodeURIComponent(activeVideo.id)}/comments`, {
        method: 'POST',
        body: { body: clean }
      });
      if (d.comment) {
        setSocial(prev => ({ ...prev, comments: [d.comment, ...(prev.comments || [])] }));
        setCommentText('');
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!activeVideo?.id) return;
    try {
      await api(`/api/youtube/video/${encodeURIComponent(activeVideo.id)}/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE'
      });
      setSocial(prev => ({
        ...prev,
        comments: (prev.comments || []).filter(c => c.id !== commentId)
      }));
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setActiveVideo(null);
    setActiveChannel(null);
    if (!searchInput.trim()) {
      loadFeed(topic);
    } else {
      loadFeed('search', searchInput);
    }
  };

  // ==================== VIDEO WATCH VIEW (INNERTUBE METADATA + ASYNCTUBE SOCIAL) ====================
  if (activeVideo) {
    const channelId = activeVideo.channelId || videoInfo?.channelId || '';
    const channelName = activeVideo.channelTitle || videoInfo?.author || 'AsyncTube Channel';
    const channelAvatar = activeVideo.channelAvatar || '';
    const embedSrc = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.id)}?autoplay=1&rel=0&modestbranding=1`;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--sm" onClick={() => setActiveVideo(null)}>
            <ArrowLeft size={14} /> Back to AsyncTube
          </button>
          <button
            type="button"
            className={`btn btn--sm${ytParty && partyOpen ? ' btn--brand' : ''}`}
            onClick={handleHostYtParty}
          >
            <Users size={14} />
            <span>{ytParty ? `Party · ${ytParty.code}` : 'Watch Party'}</span>
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={async () => {
              showToast('Summarizing video...');
              try {
                const res = await api('/api/ai/copilot', {
                  method: 'POST',
                  body: {
                    kind: 'summarize_video',
                    title: videoInfo?.title || activeVideo.title,
                    description: videoInfo?.description || ''
                  }
                });
                alert(res?.text || 'No summary available.');
              } catch (err) {
                showToast(err.message || 'Could not summarize');
              }
            }}
          >
            Summarize
          </button>
        </div>

        <div className={ytParty && partyOpen ? 'wp-layout wp-layout--yt' : ''}>
          <div className="yt-player-frame" style={{ position: 'relative', flex: 1 }}>
            <iframe
              key={activeVideo.id}
              src={embedSrc}
              title={activeVideo.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
            {bursts.length > 0 && (
              <div className="wp-burst-layer" aria-hidden="true">
                {bursts.map(b => (
                  <span key={b.id} className="wp-burst-emoji">{b.emoji}</span>
                ))}
              </div>
            )}
          </div>
          {ytParty && partyOpen && (
            <WatchPartySidebar
              party={ytParty}
              onPartyUpdate={setYtParty}
              onBurst={triggerBurst}
              onRemoteSync={(p) => {
                if (p.mediaType === 'youtube' && p.mediaId && p.mediaId !== activeVideo.id) {
                  setActiveVideo({ id: p.mediaId, title: p.mediaTitle || 'AsyncTube Watch Party' });
                }
              }}
              onLeave={() => {
                setYtParty(null);
                setPartyOpen(false);
                onClearJoinedParty?.();
              }}
            />
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="serif" style={{ margin: 0, fontSize: 22, lineHeight: 1.3 }}>{videoInfo?.title || activeVideo.title}</h2>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="yt-chan-pill"
                disabled={!channelId}
                onClick={() => channelId && openChannel(channelId, channelName, channelAvatar)}
              >
                {channelAvatar ? (
                  <img src={channelAvatar} alt={channelName} />
                ) : (
                  <span className="yt-chan-pill__fb">{(channelName || 'C')[0].toUpperCase()}</span>
                )}
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>{channelName}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>
                    {social.channelSubCount} subscriber{social.channelSubCount === 1 ? '' : 's'}
                    {activeVideo.views ? ` · ${activeVideo.views}` : ''}
                  </div>
                </div>
              </button>

              {channelId && (
                <button
                  type="button"
                  className={social.userSubscribed ? 'btn btn--sm' : 'btn btn--brand btn--sm'}
                  onClick={() => handleToggleSubscribe(channelId, channelName, channelAvatar)}
                >
                  {social.userSubscribed ? <BellRing size={14} /> : <Bell size={14} />}
                  {social.userSubscribed ? 'Subscribed' : 'Subscribe'}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn--sm${social.userLiked ? ' btn--brand' : ''}`}
                onClick={handleToggleLike}
              >
                <ThumbsUp size={14} fill={social.userLiked ? 'currentColor' : 'none'} />
                <span>{social.likesCount}</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {(social.reactions || []).map(r => (
                  <button
                    key={r.emoji}
                    type="button"
                    className={`yt-react-btn${r.active ? ' on' : ''}`}
                    onClick={() => handleToggleReaction(r.emoji)}
                  >
                    <span>{r.emoji}</span>
                    {r.count > 0 && <span>{r.count}</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {videoInfo?.shortDescription && (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink2)', lineHeight: 1.5, whiteSpace: 'pre-line', maxHeight: 110, overflowY: 'auto' }}>
              {videoInfo.shortDescription.slice(0, 420)}{videoInfo.shortDescription.length > 420 ? '...' : ''}
            </p>
          )}

          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MessageSquare size={16} style={{ color: 'var(--brand)' }} />
              <strong style={{ fontSize: 14.5 }}>{(social.comments || []).length} Comments</strong>
            </div>

            <form onSubmit={handlePostComment} style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                type="text"
                maxLength={500}
                placeholder={visitorName ? `Write a comment as ${visitorName}...` : 'Write a comment...'}
                value={commentText}
                onChange={e => setCommentText(e.target.value)}
              />
              <button type="submit" className="btn btn--brand" disabled={commentBusy || !commentText.trim()}>
                <Send size={14} /> Post
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(social.comments || []).length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink3)', padding: '6px 0' }}>
                  No comments yet. Be the first to share your thoughts!
                </div>
              ) : (
                social.comments.map(c => (
                  <div key={c.id} className="yt-comment">
                    <div className="yt-comment__av">
                      {c.authorAvatar ? (
                        <img src={c.authorAvatar} alt={c.authorName} />
                      ) : (
                        (c.authorName || 'U')[0].toUpperCase()
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>{c.authorName}</strong>
                          <span style={{ fontSize: 11, color: 'var(--ink3)' }}>
                            {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ''}
                          </span>
                        </div>
                        {clientId && c.userId === clientId && (
                          <button
                            type="button"
                            className="ibtn"
                            style={{ width: 26, height: 26 }}
                            title="Delete comment"
                            onClick={() => handleDeleteComment(c.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--ink2)', lineHeight: 1.5 }}>{c.body}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== CHANNEL VIEW ====================
  if (activeChannel) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <button type="button" className="btn btn--sm" onClick={() => setActiveChannel(null)}>
            <ArrowLeft size={14} /> Back to AsyncTube
          </button>
        </div>

        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {activeChannel.banner && (
            <div className="yt-channel-banner" style={{ backgroundImage: `url(${activeChannel.banner})` }} />
          )}
          <div style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
              {activeChannel.avatar ? (
                <img src={activeChannel.avatar} alt={activeChannel.title} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--line-hi)' }} />
              ) : (
                <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--brand-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 22 }}>
                  {(activeChannel.title || 'C')[0].toUpperCase()}
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <h2 className="serif" style={{ margin: 0, fontSize: 24 }}>{activeChannel.title}</h2>
                <div style={{ fontSize: 12.5, color: 'var(--ink2)', marginTop: 2 }}>
                  {social.channelSubCount} subscriber{social.channelSubCount === 1 ? '' : 's'}
                </div>
                {activeChannel.description && (
                  <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--ink3)', maxWidth: 680 }}>
                    {activeChannel.description.slice(0, 180)}{activeChannel.description.length > 180 ? '...' : ''}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              className={social.userSubscribed ? 'btn' : 'btn btn--brand'}
              onClick={() => handleToggleSubscribe(activeChannel.id, activeChannel.title, activeChannel.avatar)}
            >
              {social.userSubscribed ? <UserCheck size={15} /> : <Bell size={15} />}
              {social.userSubscribed ? 'Subscribed' : 'Subscribe'}
            </button>
          </div>
        </div>

        {channelLoading ? (
          <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--ink2)' }}>Loading channel videos...</div>
        ) : (
          <div className="yt-grid">
            {(activeChannel.videos || []).map(v => (
              <div key={v.id} className="yt-card" onClick={() => openVideo(v)}>
                <div className="yt-thumb">
                  <img src={v.thumbnail} alt={v.title} loading="lazy" />
                  <span className="yt-thumb__play"><Play size={18} fill="currentColor" /></span>
                </div>
                <div style={{ padding: 12 }}>
                  <div className="yt-card__title">{v.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 4 }}>{v.views || 'Video'}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== ASYNCTUBE BROWSE & SUBSCRIPTIONS FEED ====================
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div className="seg seg--sm" style={{ flexWrap: 'wrap' }}>
          {TOPICS.map(t => (
            <button
              key={t.id}
              type="button"
              className={topic === t.id ? 'on' : ''}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              onClick={() => { setSearchInput(''); setTopic(t.id); }}
            >
              {t.id === 'subs' ? <Users size={12} /> : null}
              {t.label}
            </button>
          ))}
        </div>

        <form className="search-box" style={{ width: 'min(320px, 100%)' }} onSubmit={handleSearch}>
          <Search size={14} />
          <input
            type="search"
            placeholder="Search AsyncTube videos or channels..."
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </form>
      </div>

      {topic === 'subs' ? (
        subscriptions.length === 0 ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--ink2)' }}>
            <Tv size={28} style={{ color: 'var(--brand)', marginBottom: 8 }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>No subscriptions yet</div>
            <p style={{ margin: '6px 0 0', fontSize: 13 }}>Click Subscribe on any channel or video to save it here.</p>
          </div>
        ) : (
          <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
            {subscriptions.map(sub => (
              <button
                key={sub.channelId}
                type="button"
                className="card"
                style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: 'pointer' }}
                onClick={() => openChannel(sub.channelId, sub.channelName, sub.channelAvatar)}
              >
                {sub.channelAvatar ? (
                  <img src={sub.channelAvatar} alt={sub.channelName} style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--brand-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                    {(sub.channelName || 'C')[0].toUpperCase()}
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.channelName}</div>
                  <div style={{ fontSize: 12, color: 'var(--brand)' }}>View channel videos</div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : loading ? (
        <div className="card" style={{ padding: 42, textAlign: 'center', color: 'var(--ink2)' }}>Loading AsyncTube feed...</div>
      ) : videos.length === 0 && channels.length === 0 && shorts.length === 0 ? (
        <div className="card" style={{ padding: 42, textAlign: 'center', color: 'var(--ink2)' }}>No videos, channels, or shorts matched your search.</div>
      ) : (
        <>
          {channels.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ink3)' }}>Channels</div>
              <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
                {channels.slice(0, 8).map(c => (
                  <button
                    key={c.id}
                    type="button"
                    className="yt-chan-pill"
                    style={{ flexShrink: 0, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 999, padding: '6px 14px 6px 6px' }}
                    onClick={() => openChannel(c.id, c.title, c.avatar)}
                  >
                    {c.avatar ? <img src={c.avatar} alt={c.title} /> : <span className="yt-chan-pill__fb">{(c.title || 'C')[0].toUpperCase()}</span>}
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>{c.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {shorts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ink3)' }}>Shorts</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
                {shorts.slice(0, 8).map(s => (
                  <div key={s.id} className="yt-card" onClick={() => openVideo(s)}>
                    <div className="yt-thumb" style={{ aspectRatio: '9 / 14' }}>
                      <img src={s.thumbnail} alt={s.title} loading="lazy" />
                      <span className="yt-thumb__dur">Short</span>
                      <span className="yt-thumb__play"><Play size={18} fill="currentColor" /></span>
                    </div>
                    <div style={{ padding: 10 }}>
                      <div className="yt-card__title" style={{ fontSize: 12.5 }}>{s.title}</div>
                      {s.views && <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: 3 }}>{s.views}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {videos.length > 0 && (
            <div className="yt-grid">
            {videos.map(v => (
              <div key={v.id} className="yt-card" onClick={() => openVideo(v)}>
                <div className="yt-thumb">
                  <img src={v.thumbnail} alt={v.title} loading="lazy" />
                  {v.duration && <span className="yt-thumb__dur">{v.duration}</span>}
                  <span className="yt-thumb__play"><Play size={18} fill="currentColor" /></span>
                </div>
                <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="yt-card__title">{v.title}</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--ink3)' }}>
                    <button
                      type="button"
                      style={{ padding: 0, border: 0, background: 'transparent', color: 'var(--ink2)', fontSize: 12, fontWeight: 500, cursor: v.channelId ? 'pointer' : 'default', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      onClick={(e) => {
                        if (!v.channelId) return;
                        e.stopPropagation();
                        openChannel(v.channelId, v.channelTitle, v.channelAvatar);
                      }}
                    >
                      {v.channelTitle || 'AsyncTube'}
                    </button>
                    <span style={{ flexShrink: 0 }}>{v.views || ''}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )}
        </>
      )}
    </div>
  );
}
