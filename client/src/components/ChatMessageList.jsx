import { useState } from 'react';
import { Check, Pencil, Reply, SmilePlus, Trash2, X } from 'lucide-react';

const QUICK_EMOJIS = ['👍', '😂', '🔥', '❤️'];

function formatMsgTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ChatMessageList({
  messages = [],
  selfCheck,
  canEdit,
  canDelete,
  actorKey = '',
  showSender = false,
  emptyText = 'No messages yet.',
  onEdit,
  onDelete,
  onReact,
  onReply
}) {
  const [editingId, setEditingId] = useState('');
  const [editText, setEditText] = useState('');
  const [reactPickerId, setReactPickerId] = useState('');
  const [busyId, setBusyId] = useState('');

  if (!messages.length) {
    return (
      <div style={{ fontSize: 12.5, color: 'var(--ink3)', textAlign: 'center', margin: 'auto 0', padding: 12 }}>
        {emptyText}
      </div>
    );
  }

  const handleSaveEdit = async (id) => {
    const clean = editText.trim();
    if (!clean || !onEdit) return;
    setBusyId(id);
    try {
      await onEdit(id, clean);
      setEditingId('');
      setEditText('');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (id) => {
    if (!onDelete) return;
    setBusyId(id);
    try {
      await onDelete(id);
    } finally {
      setBusyId('');
    }
  };

  const handleReact = async (id, emoji) => {
    if (!onReact) return;
    setReactPickerId('');
    await onReact(id, emoji);
  };

  return (
    <>
      {messages.map(m => {
        const isSelf = Boolean(selfCheck?.(m));
        const allowEdit = Boolean(m.body && canEdit?.(m));
        const allowDelete = Boolean(canDelete?.(m));
        const isEditing = editingId === m.id;
        const reactions = m.reactions && typeof m.reactions === 'object' ? Object.entries(m.reactions) : [];
        const timeStr = formatMsgTime(m.createdAt);
        const replyTarget = messages.find(message => message.id === m.replyToId);

        return (
          <div key={m.id} className={`chat-msg-wrap${isSelf ? ' self' : ''}`}>
            {showSender && !isSelf && (
              <div className="chat-msg-sender">{m.senderName || m.sender || 'Guest'}</div>
            )}

            <div className={`chat-msg-row${isSelf ? ' self' : ''}`}>
              <div className={`live-chat-bubble ${isSelf ? 'live-chat-bubble--visitor' : 'live-chat-bubble--owner'}`}>
                {m.replyToId && (
                  <div className="chat-reply-quote">
                    <strong>{replyTarget?.sender === 'owner' ? 'Async' : replyTarget ? 'You' : 'Original message'}</strong>
                    <span>{replyTarget?.body || (replyTarget?.imageUrl ? 'Photo' : 'Message unavailable')}</span>
                  </div>
                )}
                {m.imageUrl && (
                  <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" className="live-chat-img-link">
                    <img src={m.imageUrl} alt="attachment" className="live-chat-img" />
                  </a>
                )}

                {isEditing ? (
                  <form
                    className="chat-edit-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveEdit(m.id);
                    }}
                  >
                    <input
                      type="text"
                      className="chat-edit-inp"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && setEditingId('')}
                      autoFocus
                    />
                    <button type="submit" className="chat-mini-btn" disabled={busyId === m.id} title="Save">
                      <Check size={12} />
                    </button>
                    <button type="button" className="chat-mini-btn" onClick={() => setEditingId('')} title="Cancel">
                      <X size={12} />
                    </button>
                  </form>
                ) : (
                  m.body && <div>{m.body}</div>
                )}

                {(timeStr || m.edited) && (
                  <div className="chat-msg-meta">
                    {m.edited && <span>(edited)</span>}
                    {timeStr && <span>{timeStr}</span>}
                  </div>
                )}
              </div>

              {(onReact || onReply || allowEdit || allowDelete) && !isEditing && (
                <div className="chat-msg-actions">
                  {onReply && (
                    <button
                      type="button"
                      className="chat-act-btn"
                      title="Reply to message"
                      aria-label="Reply to message"
                      onClick={() => onReply(m)}
                    >
                      <Reply size={12} />
                    </button>
                  )}
                  {onReact && (
                    <button
                      type="button"
                      className="chat-act-btn"
                      title="React"
                      onClick={() => setReactPickerId(reactPickerId === m.id ? '' : m.id)}
                    >
                      <SmilePlus size={12} />
                    </button>
                  )}
                  {allowEdit && (
                    <button
                      type="button"
                      className="chat-act-btn"
                      title="Edit message"
                      onClick={() => {
                        setEditingId(m.id);
                        setEditText(m.body || '');
                        setReactPickerId('');
                      }}
                    >
                      <Pencil size={11} />
                    </button>
                  )}
                  {allowDelete && (
                    <button
                      type="button"
                      className="chat-act-btn danger"
                      title="Delete message"
                      disabled={busyId === m.id}
                      onClick={() => handleDelete(m.id)}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {reactPickerId === m.id && (
              <div className={`chat-react-picker${isSelf ? ' self' : ''}`}>
                {QUICK_EMOJIS.map(em => (
                  <button key={em} type="button" onClick={() => handleReact(m.id, em)}>
                    {em}
                  </button>
                ))}
              </div>
            )}

            {reactions.length > 0 && (
              <div className={`chat-reactions${isSelf ? ' self' : ''}`}>
                {reactions.map(([emoji, users]) => {
                  const arr = Array.isArray(users) ? users : [];
                  if (!arr.length) return null;
                  const mine = actorKey && arr.includes(actorKey);
                  return (
                    <button
                      key={emoji}
                      type="button"
                      className={`chat-react-chip${mine ? ' on' : ''}`}
                      onClick={() => onReact?.(m.id, emoji)}
                    >
                      <span>{emoji}</span>
                      <span>{arr.length}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
