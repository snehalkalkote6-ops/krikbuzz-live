import './EmptyState.css';

function EmptyState({ icon: Icon, title, text, action = null }) {
  return (
    <div className="empty-state">
      {Icon && (
        <span className="empty-state__icon" aria-hidden="true">
          <Icon size={20} />
        </span>
      )}
      {title && <h3 className="empty-state__title">{title}</h3>}
      <p className="empty-state__text">{text}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

export default EmptyState;
