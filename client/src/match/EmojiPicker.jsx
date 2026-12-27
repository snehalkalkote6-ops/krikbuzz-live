import { useEffect, useId, useRef, useState } from 'react';
import { Smile } from 'lucide-react';
import './EmojiPicker.css';

const EMOJI_GROUPS = [
  {
    name: 'Reactions',
    items: [
      { emoji: '😀', label: 'Grinning face' },
      { emoji: '😂', label: 'Face with tears of joy' },
      { emoji: '😍', label: 'Heart eyes' },
      { emoji: '😮', label: 'Surprised face' },
      { emoji: '😢', label: 'Crying face' },
      { emoji: '😡', label: 'Angry face' },
      { emoji: '🥳', label: 'Partying face' },
      { emoji: '🤯', label: 'Exploding head' },
      { emoji: '😎', label: 'Smiling face with sunglasses' },
      { emoji: '🤔', label: 'Thinking face' },
      { emoji: '😅', label: 'Grinning face with sweat' },
      { emoji: '😤', label: 'Face with steam from nose' },
      { emoji: '👏', label: 'Clapping hands' },
      { emoji: '🙌', label: 'Raising hands' },
      { emoji: '💪', label: 'Flexed biceps' },
      { emoji: '🔥', label: 'Fire' },
      { emoji: '👀', label: 'Eyes' },
      { emoji: '🙏', label: 'Folded hands' },
      { emoji: '❤️', label: 'Red heart' },
      { emoji: '👍', label: 'Thumbs up' },
      { emoji: '👎', label: 'Thumbs down' },
      { emoji: '🤝', label: 'Handshake' },
      { emoji: '💯', label: 'Hundred points' },
      { emoji: '🎉', label: 'Party popper' },
    ],
  },
  {
    name: 'Cricket and sport',
    items: [
      { emoji: '🏏', label: 'Cricket game' },
      { emoji: '🏆', label: 'Trophy' },
      { emoji: '🎯', label: 'Bullseye' },
      { emoji: '🥇', label: 'First place medal' },
      { emoji: '🥈', label: 'Second place medal' },
      { emoji: '🥉', label: 'Third place medal' },
      { emoji: '⚡', label: 'High voltage' },
      { emoji: '🚀', label: 'Rocket' },
      { emoji: '🧢', label: 'Billed cap' },
      { emoji: '🏟️', label: 'Stadium' },
      { emoji: '📢', label: 'Loudspeaker' },
      { emoji: '💥', label: 'Collision' },
      { emoji: '🌟', label: 'Glowing star' },
      { emoji: '✨', label: 'Sparkles' },
      { emoji: '📣', label: 'Megaphone' },
      { emoji: '🥁', label: 'Drum' },
      { emoji: '🏃', label: 'Person running' },
      { emoji: '🧤', label: 'Gloves' },
      { emoji: '4️⃣', label: 'Keycap four' },
      { emoji: '6️⃣', label: 'Keycap six' },
      { emoji: '0️⃣', label: 'Keycap zero' },
      { emoji: '☝️', label: 'Index pointing up' },
      { emoji: '🚩', label: 'Triangular flag' },
      { emoji: '🔔', label: 'Bell' },
    ],
  },
];

function EmojiPicker({ onSelect, disabled = false }) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const containerRef = useRef(null);
  const toggleRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        toggleRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function handlePick(emoji) {
    onSelect(emoji);
  }

  return (
    <div className="emoji-picker" ref={containerRef}>
      <button
        ref={toggleRef}
        type="button"
        className="emoji-picker__trigger"
        aria-expanded={open}
        aria-controls={popoverId}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Smile size={16} aria-hidden="true" />
        <span>Emoji</span>
      </button>

      {open && (
        <div
          id={popoverId}
          className="emoji-picker__popover"
          role="region"
          aria-label="Choose an emoji"
        >
          {EMOJI_GROUPS.map((group) => (
            <div key={group.name} className="emoji-picker__group">
              <p className="emoji-picker__group-title">{group.name}</p>
              <div className="emoji-picker__grid">
                {group.items.map((item) => (
                  <button
                    key={item.emoji}
                    type="button"
                    className="emoji-picker__item"
                    aria-label={item.label}
                    title={item.label}
                    onClick={() => handlePick(item.emoji)}
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default EmojiPicker;
