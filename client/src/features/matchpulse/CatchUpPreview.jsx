import { useState } from 'react';
import DemoBadge from '../../components/DemoBadge.jsx';
import './CatchUpPreview.css';

const CATCH_UP_OPTIONS = [
  { id: '30s', label: '30-second' },
  { id: '2m', label: '2-minute' },
  { id: '5m', label: '5-minute' },
];

const SAMPLE_ROWS = [
  {
    name: 'Score change',
    placeholder:
      '--- ... Placeholder: runs and over progression during the selected catch-up window will appear here.',
  },
  {
    name: 'Key events',
    placeholder:
      '... Placeholder: major turning points from the portion of the match you missed will appear here.',
  },
  {
    name: 'Match situation',
    placeholder:
      '--- Placeholder: current match phase and momentum summary will appear here.',
  },
];

function CatchUpPreview() {
  // Keep track of which catch-up length button is selected in the demo UI
  const [selectedId, setSelectedId] = useState('30s');
  const selectedOption = CATCH_UP_OPTIONS.find(
    (option) => option.id === selectedId
  );

  return (
    <section
      id="matchpulse"
      className="catchup"
      aria-labelledby="matchpulse-heading"
    >
      <div className="catchup__header">
        <h2 id="matchpulse-heading" className="catchup__heading">
          MatchPulse Catch-Up Preview
        </h2>
        <p className="catchup__intro">
          Choose how much time you have, then preview how a recap will be
          structured.
        </p>
      </div>

      <div className="catchup__card">
        <div className="catchup__card-top">
          <DemoBadge label="Demo preview - not live data" />
        </div>

        <div
          className="catchup__options"
          role="group"
          aria-label="Catch-up duration"
        >
          {CATCH_UP_OPTIONS.map((option) => {
            const isSelected = option.id === selectedId;
            return (
              <button
                key={option.id}
                type="button"
                className={`catchup__option-btn ${
                  isSelected ? 'is-selected' : ''
                }`}
                aria-pressed={isSelected}
                onClick={() => setSelectedId(option.id)}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="catchup__sample" aria-label="Sample recap layout">
          <div className="catchup__sample-head">
            <span className="catchup__sample-tag">SAMPLE LAYOUT</span>
            <span className="catchup__sample-window">
              {selectedOption ? `${selectedOption.label} catch-up` : '...'}
            </span>
          </div>

          <dl className="catchup__rows">
            {SAMPLE_ROWS.map((row) => (
              <div key={row.name} className="catchup__row">
                <dt className="catchup__row-name">{row.name}</dt>
                <dd className="catchup__row-value">{row.placeholder}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="catchup__actions">
          <button type="button" className="catchup__generate-btn" disabled>
            Generate catch-up
          </button>
          <p className="catchup__actions-note">
            Available once the live match engine is built.
          </p>
        </div>
      </div>
    </section>
  );
}

export default CatchUpPreview;
