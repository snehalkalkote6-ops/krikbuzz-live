import {
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Lightbulb,
  UserCheck,
} from 'lucide-react';
import './EngagementLoop.css';

const LOOP_STEPS = [
  {
    title: 'Catch up',
    description:
      'Pick a 30-second, 2-minute, or 5-minute recap to cover what you missed.',
    Icon: Clock,
  },
  {
    title: 'Understand the match',
    description:
      'See the key moments and current match situation in plain language.',
    Icon: Compass,
  },
  {
    title: 'Make an insight prediction',
    description:
      'Share your read on what could happen next before the moment unfolds.',
    Icon: Lightbulb,
  },
  {
    title: 'Get verified results',
    description:
      'Check how your prediction held up once the live outcome is recorded.',
    Icon: CheckCircle2,
  },
  {
    title: 'Earn Insight Points',
    description:
      'Collect points when your cricket reads match what happens on the field.',
    Icon: Award,
  },
  {
    title: 'Improve your Fan Profile',
    description:
      'Build a record of your match sense over time across fixtures.',
    Icon: UserCheck,
  },
];

function EngagementLoop() {
  return (
    <section
      id="how-it-works"
      className="engagement"
      aria-labelledby="how-it-works-heading"
    >
      <div className="engagement__header">
        <h2 id="how-it-works-heading" className="engagement__heading">
          How It Works
        </h2>
        <p className="engagement__note">
          Insight Points reward accurate predictions, not clicks or time spent.
        </p>
      </div>

      <ol className="engagement__list">
        {LOOP_STEPS.map((step, index) => {
          const IconComponent = step.Icon;
          return (
            <li key={step.title} className="engagement__item">
              <span className="engagement__icon" aria-hidden="true">
                <IconComponent size={18} />
              </span>
              <div className="engagement__content">
                <h3 className="engagement__step-title">
                  <span className="engagement__step-num">{index + 1}.</span>{' '}
                  {step.title}
                </h3>
                <p className="engagement__step-desc">{step.description}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default EngagementLoop;
