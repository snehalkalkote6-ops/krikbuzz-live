import './LoadingSkeleton.css';

function LoadingSkeleton({ lines = 3, label = 'Loading content...' }) {
  return (
    <div className="loading-skeleton" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          className={`loading-skeleton__bar ${
            index === 0
              ? 'loading-skeleton__bar--wide'
              : index === lines - 1
                ? 'loading-skeleton__bar--short'
                : ''
          }`}
        />
      ))}
    </div>
  );
}

export default LoadingSkeleton;
