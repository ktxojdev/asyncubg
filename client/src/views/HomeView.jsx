import { useState } from 'react';
import { ChevronDown, Cloud, Film, Music, Play, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getResumeItems } from '../lib/community';

const CURATED_REVIEWS = [
  {
    id: 'rev_bucketboi',
    name: 'BucketBoi7372',
    avatar: 'https://cdn.discordapp.com/avatars/1374949755720962068/01f8bf59ee0e0db138f27f40298a7cd6.webp?size=1024',
    rating: 4,
    body: 'i like the browser feature and there are tons of games'
  },
  {
    id: 'rev_marko',
    name: 'marko',
    avatar: 'https://cdn.discordapp.com/avatars/1028811822247202878/7c1e656f09f39f017b797f12967d290c.webp?size=1024',
    rating: 3,
    body: 'lmao'
  },
  {
    id: 'rev_jollyblake',
    name: 'JollyBlake181041',
    avatar: 'https://cdn.discordapp.com/avatars/1269746763074506783/a21cbefab5ae572474e5fd95f1b4962c.webp?size=1024',
    rating: 4.5,
    body: 'i like it'
  },
  {
    id: 'rev_hackz',
    name: 'hackz.exe',
    avatar: 'https://cdn.discordapp.com/avatars/691730828190810112/febb437ceff2aafb5130d4010a5aa3bf.webp?size=1024',
    rating: 5,
    body: 'i like the ai and the vms'
  },
  {
    id: 'rev_relight',
    name: 'relight',
    avatar: 'https://cdn.discordapp.com/avatars/1509608855120908318/8d82d386ec36f318bb41e9db5ab07a0e.webp?size=1024',
    rating: 4,
    body: 'its just tuff'
  }
];

function DiscordIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M20.317 4.3698a19.7913 19.7913 0 0 0-4.8851-1.5152.0741.0741 0 0 0-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 0 0-.0785-.037 19.7363 19.7363 0 0 0-4.8852 1.515.0699.0699 0 0 0-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 0 0 .0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 0 0 .0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 0 0-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 0 1-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 0 1 .0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 0 1-.0066.1276 12.2986 12.2986 0 0 1-1.873.8914.0766.0766 0 0 0-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 0 0 .0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 0 0 .0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 0 0-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

function ReviewAvatar({ src, name }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="rev-avatar">
      {src && !failed ? (
        <img src={src} alt={name} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        (name || 'U')[0].toUpperCase()
      )}
    </span>
  );
}

function ReviewStars({ rating }) {
  return (
    <span className="rev-stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(n => {
        if (rating >= n) {
          return <Star key={n} size={14} fill="currentColor" />;
        }
        if (rating >= n - 0.5) {
          return (
            <span key={n} style={{ position: 'relative', display: 'inline-flex', width: 14, height: 14 }}>
              <Star size={14} fill="none" style={{ opacity: 0.3 }} />
              <span style={{ position: 'absolute', left: 0, top: 0, width: '50%', overflow: 'hidden', display: 'inline-flex' }}>
                <Star size={14} fill="currentColor" style={{ flexShrink: 0 }} />
              </span>
            </span>
          );
        }
        return <Star key={n} size={14} fill="none" style={{ opacity: 0.3 }} />;
      })}
    </span>
  );
}

export default function HomeView() {
  const { navigate } = useApp();
  const resume = getResumeItems();
  const hasResume = Boolean(resume.movie || resume.music || resume.game);
  const scrollToReviews = () => {
    document.getElementById('async-reviews')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="view-wrap">
      <section className="hero">
        <h1 className="hero__title">
          <Cloud className="hero__cloud" strokeWidth={2} />
          <span className="brand-script" data-no-shield="1">async</span>
        </h1>
        <p className="hero__tagline">shut up, i&apos;m dooming</p>
        <img
          className="hero__gif"
          src="https://files.catbox.moe/lg76mv.gif"
          alt="doom"
          loading="lazy"
        />

        <div className="hero__actions">
          <a
            className="hero__discord"
            href="https://discord.gg/3EtMkSk77A"
            target="_blank"
            rel="noopener noreferrer"
          >
            <DiscordIcon size={17} />
            <span>Join our Discord</span>
          </a>

          <button type="button" className="hero__nudge" onClick={scrollToReviews}>
            <span>See what people say about Async</span>
            <ChevronDown size={14} className="hero__nudge-ic" />
          </button>
        </div>
      </section>

      {hasResume && (
        <section style={{ maxWidth: 920, margin: '0 auto 24px', padding: '0 20px' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
            Resume where you left off
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {resume.movie && (
              <button type="button" className="card" style={{ padding: 14, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }} onClick={() => navigate('movies')}>
                <Film size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resume.movie.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{resume.movie.sub || 'Movies & TV'}</div>
                </div>
              </button>
            )}
            {resume.music && (
              <button type="button" className="card" style={{ padding: 14, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }} onClick={() => navigate('music')}>
                <Music size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resume.music.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{resume.music.sub || 'Music'}</div>
                </div>
              </button>
            )}
            {resume.game && (
              <button type="button" className="card" style={{ padding: 14, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }} onClick={() => navigate('games')}>
                <Play size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resume.game.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>Games</div>
                </div>
              </button>
            )}
          </div>
        </section>
      )}

      <section id="async-reviews" className="reviews-sec">
        <div className="reviews-head">
          <h2>Loved by users</h2>
          <p>Real feedback from people exploring Async every day.</p>
        </div>

        <div className="reviews-carousel" aria-label="User reviews carousel">
          <div className="reviews-track">
            {[...CURATED_REVIEWS, ...CURATED_REVIEWS].map((rev, idx) => (
              <div key={`${rev.id}-${idx}`} className="rev-card" aria-hidden={idx >= CURATED_REVIEWS.length}>
                <div className="rev-card__top">
                  <div style={{ display: 'inline-flex', alignItems: 'center' }}>
                    <ReviewStars rating={rev.rating} />
                    <span className="rev-score">{rev.rating}/5</span>
                  </div>
                  <span className="rev-quote" aria-hidden="true">”</span>
                </div>

                <p className="rev-body">&ldquo;{rev.body}&rdquo;</p>

                <div className="rev-foot">
                  <ReviewAvatar src={rev.avatar} name={rev.name} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {rev.name}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
