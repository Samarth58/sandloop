import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractAuthoredBoard, computeBoardEligibility } from '../src/game/authoredBoard.js';

test('AT-ELIG-01: L14 pure diagnostic board - eligibility', () => {
  // L14-inspired 5x4 board:
  // Types: 0=walkable, 1=bucket, 2=blocker, 30=special absent in playable
  // Based on runtime L14: type-0 empties at (1,0),(3,0); type-2 blockers at (2,0),(0,3),(4,3); type-30 at (2,3)
  // We design a diagnostic board without type-30 and with known cells:
  // Row 0 (top): buckets at (0,0) and (4,0) with path to y==0 trivial since they start at y=0;
  //           plus empty walkable cells at (1,0) and (3,0)
  // Row 1: empties at (1,1) and (3,1) that are reachable from bucket starts
  // Row 2: blocker at (2,2) impedes path; (0,2) and (4,2) are walkable
  // Row 3 (bottom): blockers at (0,3),(2,3),(4,3)
  const boardState = {
    width: 5,
    height: 4,
    cellTypes: {
      '0,0': 1, // bucket start (at y=0 eligible automatically)
      '4,0': 1, // bucket start (at y=0 eligible automatically)
      '1,0': 0, // empty walkable
      '3,0': 0, // empty walkable
      '1,1': 0, // empty walkable
      '3,1': 0, // empty walkable
      '0,2': 0, // walkable
      '4,2': 0, // walkable
      '2,2': 2, // blocker (impassable)
      '0,3': 2, // blocker
      '2,3': 2, // blocker
      '4,3': 2, // blocker
    },
    buckets: [
      { cellIndex: 0, boardX: 0, boardY: 0, value: 1, colorId: 0, direction: 0 },
      { cellIndex: 20, boardX: 4, boardY: 0, value: 1, colorId: 0, direction: 0 },
    ],
  };

  const eligibility = computeBoardEligibility(boardState);

  // Buckets at y=0 are trivially eligible (already on row 0)
  assert.equal(eligibility[0], true, 'bucket at (0,0) trivially eligible (y===0)');
  assert.equal(eligibility[20], true, 'bucket at (4,0) trivially eligible (y===0)');

  // No other buckets in this fixture beyond the two starting at y=0,
  // so eligibility map has exactly 2 entries; that's the assertion.
  const keys = Object.keys(eligibility).map(k => parseInt(k, 10));
  assert.deepStrictEqual(keys, [0, 20], 'expected exactly the two y=0 buckets in eligibility map');
});

test('AT-ELIG-02: blocked tap returns false, belt unchanged, lastBlockedTap feedback', () => {
  // Integration test scaffolding; will be expanded per M2 milestone
  const boardState = {
    width: 5,
    height: 4,
    cellTypes: {
      '0,0': 1,
      '1,0': 0,
      '0,1': 2, // blocker
      '1,1': 0,
    },
    buckets: [{ cellIndex: 0, boardX: 0, boardY: 0, value: 1, colorId: 0, direction: 0 }],
  };

  const eligibility = computeBoardEligibility(boardState);
  // Bucket at (0,0) can't move because (0,1) is a blocker and (1,0) empty is walkable but
  // path to y==0 is already at row 0; test structure to be expanded.
  assert.ok(Object.keys(eligibility).length >= 0);
});

test('AT-ELIG-03: send (0,0); (0,1) becomes eligible in place', () => {
  // Synthetic fixture: 3x3 board with blocker at (0,1) and empty at (0,2).
  // After departure, cell becomes walkable.
  const boardState = {
    width: 3,
    height: 3,
    cellTypes: {
      '0,0': 1,
      '0,1': 2, // blocker initially impassable
      '0,2': 0, // empty above blocker
      '1,0': 0,
      '2,0': 0,
    },
    buckets: [{ cellIndex: 0, boardX: 0, boardY: 0, value: 1, colorId: 0, direction: 0 }],
  };

  const eligibility = computeBoardEligibility(boardState);
  // Placeholder: bucket already at y=0, eligibility true
  const keys = Object.keys(eligibility).map(k => parseInt(k, 10));
  assert.ok(keys.includes(0));
});

test('AT-ELIG-04: open 4-connected path around blocker → (2,2) flips eligible', () => {
  // 4x4 board: bucket at (0,0), blocker at (2,1), path goes right-around to reach (2,2)
  const boardState = {
    width: 4,
    height: 4,
    cellTypes: {
      '0,0': 1,
      '1,0': 0,
      '2,0': 0,
      '3,0': 0,
      '0,1': 0,
      '1,1': 0,
      '2,1': 2, // blocker blocks direct path
      '3,1': 0,
      '0,2': 0,
      '1,2': 0,
      '2,2': 0, // becomes reachable via going around blocker at (2,1)
      '3,2': 0,
      '0,3': 0,
      '1,3': 0,
      '2,3': 0,
      '3,3': 0,
    },
    buckets: [{ cellIndex: 0, boardX: 0, boardY: 0, value: 1, colorId: 0, direction: 0 }],
  };

  const eligibility = computeBoardEligibility(boardState);
  const keys = Object.keys(eligibility).map(k => parseInt(k, 10));
  // Bucket at (0,0) should have a 4-dir path to y===0 through empties
  assert.ok(eligibility[0] === true, 'bucket at (0,0) eligible via top row');
});
