// The button at the end of a step. Inside the day plan it goes straight on to the plan's next step; anywhere else it
// goes home to the path. Same size and place either way, so nothing moves.

import { Link, useRoute } from '../app/router';
import { planLink } from '../path/planLink';
import { useDayGuide } from '../path/useGuide';
import type { GuideStepId } from '../path/guide';

export function ContinueLink({ current }: { current: GuideStepId }) {
  const { query } = useRoute();
  return query.get('plan') ? <PlanNext current={current} /> : (
    <Link to="/" className="pill solid" style={{ textDecoration: 'none' }}>Back to the path</Link>
  );
}

function PlanNext({ current }: { current: GuideStepId }) {
  const guide = useDayGuide();
  const next = guide.steps.find((s) => !s.done && s.id !== current) ?? null;
  return next ? (
    <Link to={planLink(next.to)} className="pill solid" style={{ textDecoration: 'none' }} aria-label={`Continue: ${next.title}`} title={`Next: ${next.title}`}>
      Continue
    </Link>
  ) : (
    <Link to="/today" className="pill solid" style={{ textDecoration: 'none' }} title="Today is done">
      Day plan
    </Link>
  );
}
