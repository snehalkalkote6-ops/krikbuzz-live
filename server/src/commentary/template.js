import { plural } from '../lib/plural.js';

const MAX_COMMENTARY_LENGTH = 140;

const WICKET_LABELS = {
  BOWLED: 'bowled',
  CAUGHT: 'caught',
  LBW: 'lbw',
  RUN_OUT: 'run out',
  STUMPED: 'stumped',
};

function trimToMax(line) {
  if (line.length <= MAX_COMMENTARY_LENGTH) {
    return line;
  }
  return line.slice(0, MAX_COMMENTARY_LENGTH).trimEnd();
}

export function templateCommentary(ball) {
  const runs = ball.score?.runs ?? ball.inningsRuns ?? 0;
  const wickets = ball.score?.wickets ?? ball.inningsWickets ?? 0;
  const scoreText = `${runs}/${wickets}`;

  if (ball.isWicket) {
    const label =
      WICKET_LABELS[ball.wicketType] ??
      String(ball.wicketType ?? 'out').toLowerCase();
    const dismissed = ball.dismissedBatter || ball.batter;

    if (ball.extraType === 'NO_BALL') {
      const prefix =
        ball.runsBatter > 0
          ? `No-ball, ${ball.runsBatter} ${plural(ball.runsBatter, 'run', 'runs')}! `
          : 'No-ball! ';
      return trimToMax(
        `${prefix}WICKET! ${dismissed} (${label}), ${ball.bowler}. ${scoreText}.`
      );
    }

    if (ball.extraType === 'WIDE') {
      return trimToMax(
        `Wide! WICKET! ${dismissed} is out (${label}), ${ball.bowler}. ${scoreText}.`
      );
    }

    return trimToMax(
      `WICKET! ${dismissed} is out (${label}), ${ball.bowler} strikes. ${scoreText}.`
    );
  }

  if (ball.extraType === 'WIDE') {
    const unit = plural(ball.extraRuns, 'extra', 'extras');
    return trimToMax(
      `Wide from ${ball.bowler}, ${ball.extraRuns} ${unit}. ${scoreText}.`
    );
  }

  if (ball.extraType === 'NO_BALL') {
    if (ball.runsBatter > 0) {
      return trimToMax(
        `No-ball from ${ball.bowler}! ${ball.batter} adds ${ball.runsBatter}. ${scoreText}.`
      );
    }
    return trimToMax(
      `No-ball from ${ball.bowler}, ${ball.extraRuns} extra to ${ball.batter}. ${scoreText}.`
    );
  }

  if (ball.extraType === 'BYE') {
    const unit = plural(ball.extraRuns, 'bye', 'byes');
    return trimToMax(
      `${ball.extraRuns} ${unit} off ${ball.bowler}, ${ball.batter} facing. ${scoreText}.`
    );
  }

  if (ball.extraType === 'LEG_BYE') {
    const unit = plural(ball.extraRuns, 'bye', 'byes');
    return trimToMax(
      `${ball.extraRuns} leg ${unit} off ${ball.bowler}, ${ball.batter} facing. ${scoreText}.`
    );
  }

  if (ball.runsBatter === 0) {
    return trimToMax(
      `Dot ball. ${ball.bowler} keeps ${ball.batter} quiet. ${scoreText}.`
    );
  }

  if (ball.runsBatter === 4) {
    return trimToMax(
      `FOUR! ${ball.batter} finds the boundary off ${ball.bowler}. ${scoreText}.`
    );
  }

  if (ball.runsBatter === 6) {
    return trimToMax(
      `SIX! ${ball.batter} clears the rope off ${ball.bowler}. ${scoreText}.`
    );
  }

  const runWord = plural(ball.runsBatter, 'run', 'runs');
  return trimToMax(
    `${ball.runsBatter} ${runWord} for ${ball.batter} off ${ball.bowler}. ${scoreText}.`
  );
}
