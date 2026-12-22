import CatchUpPreview from '../features/matchpulse/CatchUpPreview.jsx';
import EngagementLoop from '../features/matchpulse/EngagementLoop.jsx';
import './HomePage.css';

function HomePage() {
  return (
    <div className="home-page">
      <section className="hero" aria-labelledby="hero-heading">
        <p className="hero__eyebrow">Powered by MatchPulse</p>
        <h1 id="hero-heading" className="hero__title">
          Catch up on the cricket you missed, in the time you have.
        </h1>
        <p className="hero__subtitle">
          Krikbuzz Live is being built as a time-aware companion that turns
          missed match action into clear, quick recaps.
        </p>
      </section>

      <CatchUpPreview />
      <EngagementLoop />
    </div>
  );
}

export default HomePage;
