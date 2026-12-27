import { getInitials } from '../lib/uiHelpers.js';
import './ChatMessage.css';

function formatMessageTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function ChatMessage({ message, isOwn = false }) {
  const authorName = message.user?.name || 'Fan';

  return (
    <div className={`chat-msg ${isOwn ? 'chat-msg--own' : ''}`}>
      <span className="chat-msg__avatar" aria-hidden="true">
        {getInitials(authorName)}
      </span>
      <div className="chat-msg__bubble">
        <div className="chat-msg__top">
          <span className="chat-msg__author">
            {authorName}
            {isOwn ? ' (You)' : ''}
          </span>
          <time className="chat-msg__time" dateTime={message.createdAt}>
            {formatMessageTime(message.createdAt)}
          </time>
        </div>
        <p className="chat-msg__text">{message.text}</p>
      </div>
    </div>
  );
}

export default ChatMessage;
