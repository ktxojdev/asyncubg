import { X } from 'lucide-react';

export default function ChatReplyPreview({ message, onCancel }) {
  if (!message) return null;

  const sender = message.sender === 'owner' ? 'Async' : 'You';
  const excerpt = message.body || (message.imageUrl ? 'Photo' : 'Message');

  return (
    <div className="chat-replying">
      <div className="chat-replying__text">
        <strong>Replying to {sender}</strong>
        <span>{excerpt}</span>
      </div>
      <button type="button" className="chat-replying__cancel" onClick={onCancel} aria-label="Cancel reply">
        <X size={14} />
      </button>
    </div>
  );
}
