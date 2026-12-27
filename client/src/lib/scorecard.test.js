import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildInningsCard,
  groupOvers,
  matchStatusText,
} from './scorecard.js';

function makeBall(overrides = {}) {
  const runsBatter = overrides.runsBatter ?? 0;
  const extraRuns = overrides.extraRuns ?? 0;
  const extraType = overrides.extraType ?? 'NONE';
  const isLegal =
    overrides.isLegal ?? (extraType !== 'WIDE' && extraType !== 'NO_BALL');
  return {
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    isLegal,
    batter: 'Aarav Sen',
    bowler: 'Zain Malik',
    runsBatter,
    extraType,
    extraRuns,
    totalRuns: runsBatter + extraRuns,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    score: { runs: runsBatter + extraRuns, wickets: 0, legalBalls: isLegal ? 1 : 0 },
    ...overrides,
  };
}

describe('scorecard helpers', () => {
  test('groupOvers keeps wides/no-balls in their over, sums runs, and marks live over', () => {
    const balls = [
      makeBall({ seq: 1, over: 1, ballInOver: 1, runsBatter: 1, score: { runs: 1, wickets: 0 } }),
      makeBall({ seq: 2, over: 1, ballInOver: 2, runsBatter: 4, score: { runs: 5, wickets: 0 } }),
      makeBall({ seq: 3, over: 1, ballInOver: 2, extraType: 'WIDE', extraRuns: 1, score: { runs: 6, wickets: 0 } }),
      makeBall({ seq: 4, over: 1, ballInOver: 3, runsBatter: 0, score: { runs: 6, wickets: 0 } }),
      makeBall({ seq: 5, over: 1, ballInOver: 4, runsBatter: 0, score: { runs: 6, wickets: 0 } }),
      makeBall({ seq: 6, over: 1, ballInOver: 5, runsBatter: 2, score: { runs: 8, wickets: 0 } }),
      makeBall({ seq: 7, over: 1, ballInOver: 6, runsBatter: 0, score: { runs: 8, wickets: 0 } }),
      makeBall({ seq: 8, over: 2, ballInOver: 0, extraType: 'NO_BALL', extraRuns: 1, runsBatter: 4, bowler: 'Rishi Chawla', score: { runs: 13, wickets: 0 } }),
      makeBall({ seq: 9, over: 2, ballInOver: 1, runsBatter: 1, bowler: 'Rishi Chawla', score: { runs: 14, wickets: 0 } }),
    ];

    const overs = groupOvers(balls, 1);
    assert.equal(overs.length, 2);
    assert.equal(overs[0].over, 2);
    assert.equal(overs[0].isLive, true);
    assert.equal(overs[0].balls.length, 2);
    assert.equal(overs[0].legalBalls, 1);
    assert.equal(overs[0].runs, 6);
    assert.deepEqual(overs[0].bowlers, ['Rishi Chawla']);

    assert.equal(overs[1].over, 1);
    assert.equal(overs[1].isLive, false);
    assert.equal(overs[1].balls.length, 7);
    assert.equal(overs[1].legalBalls, 6);
    assert.equal(overs[1].runs, 8);
    assert.deepEqual(overs[1].scoreAfter, { runs: 8, wickets: 0 });
  });

  test('buildInningsCard computes maidens, bowler exclusions, extras, atCrease, and non-striker run-out without facing', () => {
    const balls = [
      // Over 1 by Bowler A: maiden even though there is a leg-bye!
      makeBall({ seq: 1, over: 1, ballInOver: 1, batter: 'Aarav', bowler: 'Bowler A', runsBatter: 0 }),
      makeBall({ seq: 2, over: 1, ballInOver: 2, batter: 'Aarav', bowler: 'Bowler A', extraType: 'LEG_BYE', extraRuns: 1 }),
      makeBall({ seq: 3, over: 1, ballInOver: 3, batter: 'Rohan', bowler: 'Bowler A', runsBatter: 0 }),
      makeBall({ seq: 4, over: 1, ballInOver: 4, batter: 'Rohan', bowler: 'Bowler A', runsBatter: 0 }),
      makeBall({ seq: 5, over: 1, ballInOver: 5, batter: 'Rohan', bowler: 'Bowler A', runsBatter: 0 }),
      makeBall({ seq: 6, over: 1, ballInOver: 6, batter: 'Rohan', bowler: 'Bowler A', runsBatter: 0 }),
      // Over 2 by Bowler B: wide, bye, run-out of NeverFaced (who never faced), then wicket of Rohan
      makeBall({ seq: 7, over: 2, ballInOver: 0, batter: 'Aarav', bowler: 'Bowler B', extraType: 'WIDE', extraRuns: 2 }),
      makeBall({ seq: 8, over: 2, ballInOver: 1, batter: 'Aarav', bowler: 'Bowler B', runsBatter: 4 }),
      makeBall({ seq: 9, over: 2, ballInOver: 2, batter: 'Aarav', bowler: 'Bowler B', isWicket: true, wicketType: 'RUN_OUT', dismissedBatter: 'NeverFaced' }),
      makeBall({ seq: 10, over: 2, ballInOver: 3, batter: 'Rohan', bowler: 'Bowler B', isWicket: true, wicketType: 'CAUGHT', dismissedBatter: 'Rohan' }),
    ];

    const card = buildInningsCard(balls, 1, 20);
    assert.deepEqual(card.extras, { total: 3, wides: 2, noBalls: 0, byes: 0, legByes: 1 });
    assert.equal(card.total.runs, 7);
    assert.equal(card.total.wickets, 2);
    assert.equal(card.total.overs, '1.3');

    const aarav = card.batters.find((b) => b.name === 'Aarav');
    const rohan = card.batters.find((b) => b.name === 'Rohan');
    const neverFaced = card.batters.find((b) => b.name === 'NeverFaced');

    // Wide does not count as ball faced
    assert.equal(aarav.runs, 4);
    assert.equal(aarav.ballsFaced, 4);
    assert.equal(aarav.strikeRate, 100);
    assert.equal(aarav.out, false);

    assert.equal(rohan.ballsFaced, 5);
    assert.equal(rohan.out, true);
    assert.equal(rohan.howOut, 'caught, b Bowler B');

    assert.equal(neverFaced.ballsFaced, 0);
    assert.equal(neverFaced.strikeRate, '-');
    assert.equal(neverFaced.out, true);
    assert.equal(neverFaced.howOut, 'run out');

    const bowlerA = card.bowlers.find((b) => b.name === 'Bowler A');
    const bowlerB = card.bowlers.find((b) => b.name === 'Bowler B');
    assert.equal(bowlerA.maidens, 1);
    assert.equal(bowlerA.runsConceded, 0);
    assert.equal(bowlerA.economy, 0);

    // Run-out is NOT credited to bowlerB
    assert.equal(bowlerB.wickets, 1);
    assert.equal(bowlerB.runsConceded, 6);
    assert.equal(bowlerB.overs, '0.3');
    assert.equal(bowlerB.economy, 12);

    // Latest ball dismissed striker Rohan -> striker null, nonStriker is Aarav
    assert.equal(card.atCrease.striker, null);
    assert.equal(card.atCrease.nonStriker?.name, 'Aarav');
    assert.deepEqual(card.currentBowler, { name: 'Bowler B', figures: '0.3-0-6-1' });
  });

  test('invariant: batter runs + extras = innings total, bowler legalBalls = innings legalBalls', () => {
    const sampleDeliveries = [
      { batter: 'P1', bowler: 'B1', runsBatter: 0, extraType: 'NONE', extraRuns: 0 },
      { batter: 'P1', bowler: 'B1', runsBatter: 4, extraType: 'NONE', extraRuns: 0 },
      { batter: 'P1', bowler: 'B1', runsBatter: 0, extraType: 'WIDE', extraRuns: 1 },
      { batter: 'P1', bowler: 'B1', runsBatter: 6, extraType: 'NO_BALL', extraRuns: 1 },
      { batter: 'P1', bowler: 'B1', runsBatter: 0, extraType: 'BYE', extraRuns: 2 },
      { batter: 'P2', bowler: 'B1', runsBatter: 1, extraType: 'NONE', extraRuns: 0 },
      { batter: 'P1', bowler: 'B1', runsBatter: 0, extraType: 'LEG_BYE', extraRuns: 4 },
      { batter: 'P1', bowler: 'B1', runsBatter: 0, extraType: 'NONE', extraRuns: 0, isWicket: true, wicketType: 'BOWLED', dismissedBatter: 'P1' },
      { batter: 'P3', bowler: 'B2', runsBatter: 2, extraType: 'NONE', extraRuns: 0 },
      { batter: 'P3', bowler: 'B2', runsBatter: 3, extraType: 'NONE', extraRuns: 0 },
    ];

    let legalCount = 0;
    const balls = sampleDeliveries.map((d, idx) => {
      const legal = d.extraType !== 'WIDE' && d.extraType !== 'NO_BALL';
      if (legal) {
        legalCount += 1;
      }
      return makeBall({
        seq: idx + 1,
        over: Math.floor((legalCount - (legal ? 1 : 0)) / 6) + 1,
        ballInOver: ((legalCount - 1) % 6) + 1,
        ...d,
      });
    });

    const card = buildInningsCard(balls, 1, 20);
    const batterSum = card.batters.reduce((sum, b) => sum + b.runs, 0);
    const bowlerLegalSum = card.bowlers.reduce((sum, bw) => sum + bw.legalBalls, 0);

    assert.equal(batterSum + card.extras.total, card.total.runs);
    assert.equal(bowlerLegalSum, card.total.legalBalls);
  });

  test('matchStatusText formats first innings, chase, and target passed accurately', () => {
    const firstInningsMatch = {
      teamA: 'Midnight XI',
      teamB: 'Teal Strikers',
      oversPerInnings: 20,
      innings: { number: 1, battingTeam: 'Midnight XI' },
      score: { runs: 45, wickets: 2, legalBalls: 30, overs: '5.0', runRate: 9 },
    };
    assert.equal(
      matchStatusText(firstInningsMatch, []),
      'Midnight XI are 45/2 after 5.0 overs (run rate 9.00)'
    );

    const chaseBalls = [
      makeBall({ seq: 120, innings: 1, score: { runs: 150, wickets: 6, legalBalls: 120 } }),
      makeBall({ seq: 121, innings: 2, score: { runs: 139, wickets: 4, legalBalls: 102 } }),
    ];
    const chaseMatch = {
      oversPerInnings: 20,
      innings: { number: 2, battingTeam: 'Teal Strikers' },
      score: { runs: 139, wickets: 4, legalBalls: 102 },
    };
    assert.equal(
      matchStatusText(chaseMatch, chaseBalls),
      'Teal Strikers need 12 runs from 18 balls (required rate 4.00)'
    );

    const passedBalls = [
      makeBall({ seq: 120, innings: 1, score: { runs: 150, wickets: 6, legalBalls: 120 } }),
      makeBall({ seq: 122, innings: 2, score: { runs: 152, wickets: 4, legalBalls: 105 } }),
    ];
    assert.equal(
      matchStatusText({ ...chaseMatch, score: { runs: 152, wickets: 4, legalBalls: 105 } }, passedBalls),
      'Teal Strikers have passed the target'
    );
  });
});
