import { applyEvent, debtTier } from './events';
import {
  bracketOf, canRaid, raidOdds, resolveRaid, settleRaid, bountyFor, pickIncomingRaider,
  ACTIVE_WINDOW_MS, SHIELD_MS, stakeFor,
} from './raids';
import {
  checkSprint, bestSprintValue, CAREER_BRIEFS, CHALLENGES, SPRINT, checkRelease, RELEASE, checkRoadmap, checkCapital, checkPitch, rankPerk, RANKS,
} from './career';
import { zoneFor, nextZone, layoutTiles, threatLevel } from './territory';
import { createGame, step, isFinished, score, PACKET_TOTAL } from './packets';
import { mulberry32 } from './rng';

const ctx = { cash: 1000, incomePerSec: 10, security: 0, diversification: 0, seed: 3 };

describe('quarter events', () => {
  test('every event returns a message and a bounded money change', () => {
    ['shark_tank', 'viral_drop', 'market_crash', 'supply_freeze', 'audit', 'raid', 'quiet'].forEach(id => {
      const r = applyEvent(ctx, id);
      expect(typeof r.message).toBe('string');
      expect(r.cashDelta).toBeGreaterThanOrEqual(-ctx.cash);
    });
  });
  test('security coverage cancels an audit fine', () => {
    expect(applyEvent({ ...ctx, security: 1 }, 'audit').cashDelta).toBe(-0);
    expect(applyEvent(ctx, 'audit').cashDelta).toBeLessThan(0);
  });
  test('diversification softens a crash', () => {
    expect(applyEvent({ ...ctx, diversification: 1 }, 'market_crash').cashDelta)
      .toBeGreaterThan(applyEvent(ctx, 'market_crash').cashDelta);
  });
  test('shark tank offers stay under 49 percent equity', () => {
    const o = applyEvent(ctx, 'shark_tank').offer;
    expect(o.equityPct).toBeLessThan(49);
    expect(o.cash).toBeGreaterThan(0);
  });
  test('debt tiers carry a text label', () => {
    expect(debtTier(0, 100, 1).tier).toBe('none');
    expect(debtTier(10, 1000, 10).tier).toBe('manageable');
    expect(debtTier(1000, 100, 1).label).toMatch(/Distressed/);
  });
});

describe('raids and anti-bullying rules', () => {
  const now = 1e7;
  const attacker = { power: 100, cash: 1000 };
  const defender = { power: 120, lastActive: now - 1000, shieldUntil: 0 };
  test('an active, matched, unshielded target can be raided', () => {
    expect(canRaid({ attacker, defender, now }).ok).toBe(true);
  });
  test('idle targets cannot be raided (no offline wipes)', () => {
    const r = canRaid({ attacker, defender: { ...defender, lastActive: now - ACTIVE_WINDOW_MS - 1 }, now });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/idle or offline/);
  });
  test('shielded targets cannot be raided', () => {
    expect(canRaid({ attacker, defender: { ...defender, shieldUntil: now + 60000 }, now }).ok).toBe(false);
  });
  test('power brackets are enforced', () => {
    expect(bracketOf(1)).toBe(0);
    expect(canRaid({ attacker, defender: { ...defender, power: 1e6 }, now }).ok).toBe(false);
    expect(canRaid({ attacker: { power: 1e6, cash: 1000 }, defender, now }).ok).toBe(false);
  });
  test('raiders without a stake are refused', () => {
    expect(canRaid({ attacker: { power: 100, cash: 5 }, defender, now }).ok).toBe(false);
  });
  test('failed raids forfeit the stake to the defender and can pay a bounty', () => {
    const s = settleRaid({ success: false, stake: 100, defenderCash: 5000, now, bountyOnAttacker: 300 });
    expect(s.attackerDelta).toBe(-100);
    expect(s.defenderDelta).toBe(400);
  });
  test('successful raids are capped and shield the victim', () => {
    const s = settleRaid({ success: true, stake: 100, defenderCash: 1e9, now });
    expect(s.attackerDelta).toBe(500);
    expect(s.defenderDelta).toBe(-500);
    expect(s.defenderShieldUntil).toBe(now + SHIELD_MS);
  });
  test('serial raiders become bounty targets', () => {
    const h = [1, 2, 3].map(i => ({ at: now - i * 1000, success: true }));
    expect(bountyFor(h, now)).toBe(300);
    expect(bountyFor(h.slice(0, 2), now)).toBe(0);
    expect(bountyFor(h.map(x => ({ ...x, at: 0 })), now)).toBe(0);
  });
  test('stronger defense lowers raid odds, bounded', () => {
    expect(raidOdds(100, 100, 1)).toBeLessThan(raidOdds(100, 100, 0));
    expect(raidOdds(1e9, 1, 0)).toBeLessThanOrEqual(0.95);
    expect(raidOdds(1, 1e9, 1)).toBeGreaterThanOrEqual(0.05);
  });
  test('resolveRaid is reproducible', () => {
    const a = resolveRaid({ attackerPower: 100, defenderPower: 100, rng: mulberry32(1) });
    const b = resolveRaid({ attackerPower: 100, defenderPower: 100, rng: mulberry32(1) });
    expect(a).toEqual(b);
  });
  test('shielded players are never picked as targets', () => {
    const rivals = [{ id: 'r', power: 100, cash: 1000 }];
    const player = { power: 100, shieldUntil: now + 1000 };
    expect(pickIncomingRaider({ rivals, player, now, rng: mulberry32(1) })).toBeNull();
    expect(pickIncomingRaider({ rivals, player: { ...player, shieldUntil: 0 }, now, rng: mulberry32(1) }).id).toBe('r');
    expect(pickIncomingRaider({ rivals: [{ id: 'far', power: 1e8, cash: 1e6 }], player: { power: 100, shieldUntil: 0 }, now, rng: mulberry32(1) })).toBeNull();
  });
  test('stake is 10 percent with a floor', () => {
    expect(stakeFor(1000)).toBe(100);
    expect(stakeFor(10)).toBe(10);
  });
});

describe('career mini-games', () => {
  test('sprint: best answer passes, overload and greed fail', () => {
    expect(bestSprintValue(SPRINT)).toBe(13);
    expect(checkSprint(['A', 'E']).pass).toBe(false); // value 11, effort 7
    expect(checkSprint(['A', 'C']).pass).toBe(true); // value 12, effort 8
    expect(checkSprint(['A', 'B', 'C']).pass).toBe(false);
    expect(checkSprint(['D']).pass).toBe(false);
  });
  test('release: dependency order is enforced', () => {
    expect(checkRelease(['db', 'auth', 'api', 'ui', 'tests', 'ship']).pass).toBe(true);
    expect(checkRelease(['api', 'db', 'auth', 'ui', 'tests', 'ship']).pass).toBe(false);
    expect(checkRelease(['db', 'db', 'auth', 'api', 'ui', 'tests']).pass).toBe(false);
    expect(checkRelease(['db']).pass).toBe(false);
    expect(RELEASE.items).toHaveLength(6);
  });
  test('roadmap: capacity is enforced', () => {
    expect(checkRoadmap({ p1: 'T1', p2: 'T2', p3: 'T3', p4: 'T3', p5: 'T1' }).pass).toBe(false); // T3 = 5 > 4
    expect(checkRoadmap({ p1: 'T3', p2: 'T2', p3: 'T1', p4: 'T1', p5: 'T3' }).pass).toBe(false); // T3 = 6
    expect(checkRoadmap({ p1: 'T3', p2: 'T2', p3: 'T1', p4: 'T1', p5: 'T1' }).pass).toBe(false); // T1 = 7
    expect(checkRoadmap({ p1: 'T1', p2: 'T2', p3: 'T3', p4: 'T1', p5: 'T3' }).pass).toBe(false); // T1=6
    expect(checkRoadmap({ p1: 'T3', p2: 'T2', p3: 'T1', p4: 'T3', p5: 'T1' }).message).toBeTruthy();
    expect(checkRoadmap({ p1: 'T3', p2: 'T2' }).pass).toBe(false);
  });
  test('roadmap: a valid assignment exists and passes', () => {
    // Confirm by exhaustive search that the board has at least one valid assignment.
    const teams = ['T1', 'T2', 'T3'];
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5'];
    let found = false;
    for (let n = 0; n < 3 ** 5; n++) {
      const a = {};
      ids.forEach((id, i) => { a[id] = teams[Math.floor(n / 3 ** i) % 3]; });
      if (checkRoadmap(a).pass) found = true;
    }
    expect(found).toBe(true);
  });
  test('capital: risk cap and return floor', () => {
    expect(checkCapital({ bonds: 100 }).pass).toBe(false);
    expect(checkCapital({ crypto: 100 }).pass).toBe(false);
    expect(checkCapital({ index: 40, bonds: 20 }).pass).toBe(false);
    expect(checkCapital({ index: 50, startup: 30, bonds: 20 }).pass).toBe(true);
  });
  test('pitch: fair valuation window and equity cap', () => {
    expect(checkPitch({ ask: 400000, equityPct: 20 }).pass).toBe(true);
    expect(checkPitch({ ask: 100000, equityPct: 20 }).pass).toBe(false);
    expect(checkPitch({ ask: 4000000, equityPct: 20 }).pass).toBe(false);
    expect(checkPitch({ ask: 1000000, equityPct: 50 }).pass).toBe(false);
    expect(checkPitch({ ask: 0, equityPct: 10 }).pass).toBe(false);
  });
  test('perks grow with rank', () => {
    expect(RANKS).toHaveLength(6);
    expect(rankPerk(0)).toBe(1);
    expect(rankPerk(5)).toBeCloseTo(1.5);
  });
});

describe('territory and packet deflection', () => {
  test('zones open in order', () => {
    expect(zoneFor(0).id).toBe('roads');
    expect(zoneFor(5).id).toBe('oceans');
    expect(zoneFor(12).id).toBe('skies');
    expect(zoneFor(40).id).toBe('planets');
    expect(nextZone(40)).toBeNull();
    expect(nextZone(0).id).toBe('oceans');
  });
  test('layout wraps rows and threat has a label', () => {
    expect(layoutTiles(['a', 'b', 'c'], 2)[2]).toEqual({ id: 'c', col: 0, row: 1 });
    expect(threatLevel(0, false).label).toBe('High threat');
    expect(threatLevel(0, true).tier).toBe(0);
  });
  const play = follow => {
    let g = createGame(5);
    let guard = 0;
    while (!isFinished(g) && guard++ < 5000) {
      const target = follow && g.packets.length ? g.packets[0].x : -999;
      g = step(g, 16, target);
    }
    return g;
  };
  test('a tracking paddle deflects most packets', () => {
    const g = play(true);
    expect(isFinished(g)).toBe(true);
    expect(g.deflected + g.leaked).toBe(PACKET_TOTAL);
    expect(score(g)).toBeGreaterThan(0.6);
  });
  test('an idle paddle deflects none', () => {
    expect(score(play(false))).toBe(0);
  });
  test('the simulation is deterministic', () => {
    expect(score(play(true))).toBe(score(play(true)));
  });
});

describe('career briefings', () => {
  test('every board has a goal, rule, terms, and a pass and fail example that the real checker agrees with', () => {
    for (let r = 1; r <= 5; r++) {
      const b = CAREER_BRIEFS[r];
      expect(b.goal.length).toBeGreaterThan(10);
      expect(b.rule.length).toBeGreaterThan(10);
      expect(b.glossary.length).toBeGreaterThan(2);
      expect(b.pass.run().pass).toBe(true);
      expect(b.fail.run().pass).toBe(false);
      expect(CHALLENGES[r].title).toBeTruthy();
    }
  });
});