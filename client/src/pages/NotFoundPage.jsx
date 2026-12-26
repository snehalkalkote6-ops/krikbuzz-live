import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import './NotFoundPage.css';

function NotFoundPage() {
  useEffect(() => {
    document.title = 'Krikbuzz Live - Page not found';
  }, []);

  return (
    <section className="not-found" aria-labelledby="not-found-heading">
      <h1 id="not-found-heading" className="not-found__title">
        Page not found
      </h1>
      <p className="not-found__message">
        The page you are looking for does not exist.
      </p>
      <Link className="not-found__link" to="/">
        Back to home
      </Link>
    </section>
  );
}

export default NotFoundPage;
