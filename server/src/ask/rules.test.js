import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { answerFromRules, NO_BALLS_MESSAGE } from './rules.js';

const SAMPLE_PACK = {
  match: {
    id: 'm1',
    title: 'Demo Match',
    teamA: 'Midnight XI',
    teamB: 'Teal Strikers',
    oversPerInnings: 20,
    status: 'LIVE',
    isSimulated: true,
    note: 'Simulated demo match',
  },
  ballsStored: 25,
  previous: {
    number: 1,
    battingTeam: 'Midnight XI',
    bowlingTeam: 'Teal Strikers',
    status: 'COMPLETED',
    runs: 150,
    wickets: 6,
    legalBalls: 120,
    overs: '20.0',
    runRate: 7.5,
  },
  current: {
    number: 2,
    battingTeam: 'Teal Strikers',
    bowlingTeam: 'Midnight XI',
    status: 'IN_PROGRESS',
    runs: 54,
    wickets: 2,
    legalBalls: 36,
    overs: '6.0',
    runRate: 9,
    topBatters: [
      { name: 'Zain Malik', runs: 31, ballsFaced: 18, fours: 4, sixes: 1 },
    ],
    topBowlers: [
      { name: 'Arjun Rao', wickets: 2, runsConceded: 14, overs: '2.0' },
    ],
    extras: { total: 5, wides: 3, noBalls: 1, byes: 1, legByes: 0 },
    fours: 6,
    sixes: 2,
    lastWicket: {
      batter: 'Karan Malhotra',
      wicketType: 'CAUGHT',
      bowler: 'Arjun Rao',
      scoreAtFall: '48/2',
      over: 5,
    },
    lastOverRuns: 11,
    lastSixBalls: [
      {
        over: 6,
        ballInOver: 6,
        batter: 'Zain Malik',
        bowler: 'Vikram Joshi',
        outcome: 'FOUR',
      },
    ],
    target: 151,
    runsRequired: 97,
    ballsRemaining: 84,
    requiredRunRate: 6.93,
  },
};

describe('answerFromRules', () => {
  test('answers each supported intent accurately from the fact pack', () => {
    assert.match(answerFromRules('What is the score?', SAMPLE_PACK), /54\/2/);
    assert.match(
      answerFromRules('How many wickets have fallen?', SAMPLE_PACK),
      /2 wickets.*Karan Malhotra/
    );
    assert.match(answerFromRules('How many overs bowled?', SAMPLE_PACK), /6\.0/);
    assert.match(answerFromRules('What is the run rate?', SAMPLE_PACK), /9/);
    assert.match(
      answerFromRules('What is the target needed to chase?', SAMPLE_PACK),
      /151.*97.*84.*6\.93/
    );
    assert.match(
      answerFromRules('Who is the top scorer?', SAMPLE_PACK),
      /Zain Malik.*31/
    );
    assert.match(
      answerFromRules('Who is the best bowler?', SAMPLE_PACK),
      /Arjun Rao.*2 wickets/
    );
    assert.match(
      answerFromRules('What happened on the last ball?', SAMPLE_PACK),
      /Vikram Joshi.*Zain Malik.*FOUR/
    );
    assert.match(
      answerFromRules('How many runs in the last over?', SAMPLE_PACK),
      /11 runs/
    );
    assert.match(
      answerFromRules('How many fours and sixes?', SAMPLE_PACK),
      /6 fours and 2 sixes/
    );
    assert.match(
      answerFromRules('How many extras?', SAMPLE_PACK),
      /Extras total 5/
    );
    assert.match(
      answerFromRules('Who is batting right now?', SAMPLE_PACK),
      /Teal Strikers.*Midnight XI/
    );
    assert.match(
      answerFromRules('What was the previous innings score?', SAMPLE_PACK),
      /150\/6/
    );
  });

  test('returns null for unknown questions and returns no-balls message when empty', () => {
    assert.equal(
      answerFromRules('What will the weather be like tomorrow?', SAMPLE_PACK),
      null
    );

    const emptyPack = { ...SAMPLE_PACK, ballsStored: 0, current: null };
    assert.equal(
      answerFromRules('What is the score?', emptyPack),
      NO_BALLS_MESSAGE
    );
  });

  test('uses singular nouns for 1 and plural nouns for 0 or 2+', () => {
    const singlePack = {
      ...SAMPLE_PACK,
      current: {
        ...SAMPLE_PACK.current,
        wickets: 1,
        legalBalls: 1,
        overs: '0.1',
        fours: 1,
        sixes: 1,
        lastOverRuns: 1,
        runsRequired: 1,
        ballsRemaining: 1,
        extras: { total: 4, wides: 1, noBalls: 1, byes: 1, legByes: 1 },
        topBatters: [
          { name: 'Zain Malik', runs: 1, ballsFaced: 1, fours: 1, sixes: 1 },
        ],
        topBowlers: [
          { name: 'Arjun Rao', wickets: 1, runsConceded: 1, overs: '0.1' },
        ],
      },
    };

    assert.match(
      answerFromRules('How many fours and sixes?', singlePack),
      /1 four and 1 six\b/
    );
    assert.match(
      answerFromRules('How many wickets?', singlePack),
      /lost 1 wicket;/
    );
    assert.match(
      answerFromRules('How many overs?', singlePack),
      /\(1 legal ball\)/
    );
    assert.match(
      answerFromRules('What is the target needed?', singlePack),
      /need 1 run from 1 ball/
    );
    assert.match(
      answerFromRules('How many runs in the last over?', singlePack),
      /1 run was scored/
    );
    assert.match(
      answerFromRules('Who is the top scorer?', singlePack),
      /1 run off 1 ball \(1 four, 1 six\)/
    );
    assert.match(
      answerFromRules('Who is the best bowler?', singlePack),
      /1 wicket for 1 run\b/
    );
    assert.match(
      answerFromRules('How many extras?', singlePack),
      /1 wide, 1 no-ball, 1 bye, and 1 leg-bye\./
    );
  });
});
