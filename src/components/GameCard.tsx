import { Link } from 'react-router-dom';
import { BookOpen, Play } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { findPhotoIn, imgProps } from '@/content/media';
import type { Game } from '../../content/site';

export function GameCard({ game }: { game: Game }) {
  const { t, lang } = useI18n();
  const cover = game.cover ? findPhotoIn(game.cover.collection, game.cover.key) : undefined;
  return (
    <article className="gcard proj reveal">
      <div className={`cover${cover ? '' : ' noimg'}`}>
        {cover ? (
          <img {...imgProps(cover, '(max-width: 760px) 100vw, 600px')} alt={`${game.name}`} className={game.cover?.pixelated ? 'pixel' : undefined} />
        ) : (
          <span aria-hidden="true">♥</span>
        )}
      </div>
      <div className="proj-body">
        <div className="proj-head">
          <h3>{game.name}</h3>
          <span className={`status${game.status === 'dev' ? ' dev' : ''}`}>
            {game.status === 'live' ? t.studio.live : t.studio.dev} · {game.platform.toUpperCase()}
          </span>
        </div>
        <p>{game.description[lang]}</p>
        <div className="proj-links">
          {game.playUrl && (
            <a className="btn btn-primary" href={game.playUrl} target="_blank" rel="noopener noreferrer">
              <Play /> {t.studio.play}
            </a>
          )}
          {game.postSlug && (
            <Link className="btn btn-ghost" to={`/blog/${game.postSlug}`}>
              <BookOpen /> {t.studio.readPost}
            </Link>
          )}
          <a className="small" href={game.privacyUrl}>
            {t.studio.privacy}
          </a>
          {game.supportUrl && (
            <a className="small" href={game.supportUrl}>
              {t.studio.support}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
