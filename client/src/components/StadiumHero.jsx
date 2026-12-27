import { ArrowRight, Bot } from 'lucide-react';
import { Link } from 'react-router-dom';
import BackdropArt from './BackdropArt.jsx';
import './StadiumHero.css';

function StadiumHero() {
  return (
    <section className="stadium-hero" aria-labelledby="hero-heading">
      <BackdropArt />
      <div className="stadium-hero__content">
        <p className="stadium-hero__eyebrow">Powered by MatchPulse</p>
        <h1 id="hero-heading" className="stadium-hero__title">
          Every Ball. Every Moment.
        </h1>
        <p className="stadium-hero__subtitle">
          Your cricket experience, powered by live action and AI.
        </p>
        <div className="stadium-hero__actions">
          <Link
            className="stadium-hero__btn stadium-hero__btn--primary"
            to="/match/demo"
          >
            <span>Explore Live Match</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link
            className="stadium-hero__btn stadium-hero__btn--secondary"
            to="/match/demo?tab=ask"
          >
            <Bot size={16} aria-hidden="true" />
            <span>Ask the Match</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export default StadiumHero;
