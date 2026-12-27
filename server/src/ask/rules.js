import { plural } from '../lib/plural.js';

export const NO_BALLS_MESSAGE =
  'No balls have been bowled yet in this match, so there is no data to answer from.';

export function answerFromRules(question, pack) {
  if (!pack || pack.ballsStored === 0 || !pack.current) {
    return NO_BALLS_MESSAGE;
  }

  const q = String(question || '').toLowerCase();
  const c = pack.current;

  if (/\b(previous innings|first innings|earlier innings|last innings)\b/.test(q)) {
    if (pack.previous) {
      const p = pack.previous;
      return `${p.battingTeam} scored ${p.runs}/${p.wickets} in ${p.overs} overs in innings ${p.number}.`;
    }
    return `There is no previous innings yet; innings ${c.number} is the first innings.`;
  }

  if (/\b(target|need|required|chase)\b/.test(q)) {
    if (c.target !== undefined) {
      const runsText = `${c.runsRequired} ${plural(c.runsRequired, 'run', 'runs')}`;
      const ballsText = `${c.ballsRemaining} ${plural(c.ballsRemaining, 'ball', 'balls')}`;
      if (c.requiredRunRate !== null) {
        return `${c.battingTeam} are chasing ${c.target} and need ${runsText} from ${ballsText} (required run rate ${c.requiredRunRate}).`;
      }
      return `${c.battingTeam} are chasing ${c.target} and need ${runsText} with ${ballsText} remaining.`;
    }
    return `There is no chase target yet in innings ${c.number}.`;
  }

  if (/\b(top scorer|most runs|best batter|leading run)\b/.test(q)) {
    if (c.topBatters.length > 0) {
      const top = c.topBatters[0];
      return `${top.name} is the top scorer for ${c.battingTeam} with ${top.runs} ${plural(top.runs, 'run', 'runs')} off ${top.ballsFaced} ${plural(top.ballsFaced, 'ball', 'balls')} (${top.fours} ${plural(top.fours, 'four', 'fours')}, ${top.sixes} ${plural(top.sixes, 'six', 'sixes')}).`;
    }
  }

  if (/\b(best bowler|most wickets|top bowler|leading wicket)\b/.test(q)) {
    if (c.topBowlers.length > 0) {
      const top = c.topBowlers[0];
      return `${top.name} is the leading bowler for ${c.bowlingTeam} with ${top.wickets} ${plural(top.wickets, 'wicket', 'wickets')} for ${top.runsConceded} ${plural(top.runsConceded, 'run', 'runs')} in ${top.overs} overs.`;
    }
  }

  if (/\b(last ball|latest ball|recent ball)\b/.test(q)) {
    if (c.lastSixBalls.length > 0) {
      const lb = c.lastSixBalls[c.lastSixBalls.length - 1];
      return `The last ball was ${lb.bowler} to ${lb.batter} (${lb.outcome}) in over ${lb.over}.`;
    }
  }

  if (/\b(last over|previous over)\b/.test(q)) {
    if (c.lastOverRuns !== null) {
      const verb = c.lastOverRuns === 1 ? 'was' : 'were';
      return `${c.lastOverRuns} ${plural(c.lastOverRuns, 'run', 'runs')} ${verb} scored in the last completed over.`;
    }
    return `No over has been completed yet in innings ${c.number}.`;
  }

  if (/\b(fours|four|sixes|six|boundaries|boundary)\b/.test(q)) {
    return `${c.battingTeam} have hit ${c.fours} ${plural(c.fours, 'four', 'fours')} and ${c.sixes} ${plural(c.sixes, 'six', 'sixes')} in innings ${c.number}.`;
  }

  if (/\b(extras|extra|wides|wide|no-?balls?|byes|bye|leg-?byes?)\b/.test(q)) {
    const e = c.extras;
    return `Extras total ${e.total}: ${e.wides} ${plural(e.wides, 'wide', 'wides')}, ${e.noBalls} ${plural(e.noBalls, 'no-ball', 'no-balls')}, ${e.byes} ${plural(e.byes, 'bye', 'byes')}, and ${e.legByes} ${plural(e.legByes, 'leg-bye', 'leg-byes')}.`;
  }

  if (/\b(who is batting|who is bowling|batting|bowling|crease)\b/.test(q)) {
    if (c.lastSixBalls.length > 0) {
      const lb = c.lastSixBalls[c.lastSixBalls.length - 1];
      return `${c.battingTeam} are batting against ${c.bowlingTeam}; the latest delivery was ${lb.bowler} to ${lb.batter}.`;
    }
    return `${c.battingTeam} are batting against ${c.bowlingTeam}.`;
  }

  if (/\b(run rate|rpo)\b/.test(q)) {
    return `The current run rate is ${c.runRate} runs per over.`;
  }

  if (/\b(wickets|wicket)\b/.test(q)) {
    const wicketsText = `${c.wickets} ${plural(c.wickets, 'wicket', 'wickets')}`;
    if (c.lastWicket) {
      const typeLabel = String(c.lastWicket.wicketType)
        .toLowerCase()
        .replace('_', ' ');
      return `${c.battingTeam} have lost ${wicketsText}; the last wicket was ${c.lastWicket.batter} (${typeLabel}) at ${c.lastWicket.scoreAtFall}.`;
    }
    return `${c.battingTeam} have lost ${wicketsText} in innings ${c.number}.`;
  }

  if (/\b(overs|over)\b/.test(q)) {
    return `${c.overs} overs (${c.legalBalls} legal ${plural(c.legalBalls, 'ball', 'balls')}) have been bowled in innings ${c.number}.`;
  }

  if (/\b(score|total|runs)\b/.test(q)) {
    return `${c.battingTeam} are ${c.runs}/${c.wickets} in ${c.overs} overs (innings ${c.number}).`;
  }

  return null;
}
