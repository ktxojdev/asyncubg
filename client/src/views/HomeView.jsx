import { useState } from 'react';
import { ChevronDown, Cloud, Star } from 'lucide-react';

const CURATED_REVIEWS = [
  {
    id: 'rev_bucketboi',
    name: 'BucketBoi7372',
    avatar: 'https://cdn.discordapp.com/avatars/1374949755720962068/01f8bf59ee0e0db138f27f40298a7cd6.webp?size=1024',
    rating: 4,
    body: 'i like the browser feature and there are tons of games'
  },
  {
    id: 'rev_q8j',
    name: 'q8j',
    avatar: 'https://cdn.discordapp.com/avatars/326400904066629632/6fbb65d42c2ce89800482ca65afd32fe.webp?size=1024',
    rating: 5,
    body: 'its lowkey good'
  },
  {
    id: 'rev_marko',
    name: 'marko',
    avatar: 'https://cdn.discordapp.com/avatars/1028811822247202878/7c1e656f09f39f017b797f12967d290c.webp?size=1024',
    rating: 3,
    body: 'lmao it has an install to app feature'
  },
  {
    id: 'rev_jollyblake',
    name: 'JollyBlake181041',
    avatar: 'https://cdn.discordapp.com/avatars/1269746763074506783/a21cbefab5ae572474e5fd95f1b4962c.webp?size=1024',
    rating: 4.5,
    body: 'its lwk nice but needs to look better :)'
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
  const scrollToReviews = () => {
    document.getElementById('async-reviews')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="view-wrap">
      <section className="hero">
        <h1 className="hero__title" style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
          <Cloud className="hero__cloud" strokeWidth={2} />
          <span className="brand-script" data-no-shield="1">async</span>
        </h1>
        <p className="hero__tagline">partner site: funfri :)</p>
        <a
          className="hero__partner-link"
          href="https://tinyurl.com/funfri3"
          target="_blank"
          rel="noopener noreferrer"
        >
          tinyurl.com/funfri3
        </a>

        <button type="button" className="hero__nudge" onClick={scrollToReviews}>
          <span>See what people say about Async</span>
          <ChevronDown size={14} className="hero__nudge-ic" />
        </button>
      </section>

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
