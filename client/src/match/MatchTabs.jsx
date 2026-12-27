import { useRef } from 'react';
import './MatchTabs.css';

function MatchTabs({ tabs, activeTab, onSelect }) {
  const tabRefs = useRef({});

  function handleKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = tabs[nextIndex];
      onSelect(target.id);
      tabRefs.current[target.id]?.focus();
    }
  }

  return (
    <div
      className="match-tabs"
      role="tablist"
      aria-label="Match centre sections"
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            className={`match-tabs__tab ${selected ? 'is-selected' : ''}`}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export default MatchTabs;
