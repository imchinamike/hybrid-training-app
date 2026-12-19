// Offline regression tests. These examples describe app behavior, not coaching advice.
import test from "node:test";
import assert from "node:assert/strict";
import { AVAILABLE_DUMBBELL_WEIGHTS, getStrengthProgressionRecommendation } from "../src/lib/strengthProgression.ts";
import { getTrainingRecommendation } from "../src/lib/trainingRecommendation.ts";
import { createDayAdaptation } from "../src/lib/dayAdaptation.ts";
import { createWorkoutAdaptation } from "../src/lib/workoutAdaptation.ts";

const plan = { prescribedSets: 3, repsMin: 8, repsMax: 12,
  targetRpeMin: 7, targetRpeMax: 8, targetWeight: 25 };

function progress({ count = 3, reps = 12, rpe = 7, weight = 25,
  availableWeights = [20, 25, 30] }) {
  const sets = Array.from({ length: count }, (_, i) => ({
    setNumber: i + 1, weight, reps, rpe,
  }));
  return getStrengthProgressionRecommendation(plan, sets, { availableWeights });
}

for (const [name, input, action, load, goal] of [
  ["no logged sets", { count: 0 }, "insufficient_data", 25, null],
  ["incomplete session", { count: 2 }, "hold", 25, null],
  ["add a rep within the range", { reps: 10 }, "increase_reps", 25, 11],
  ["top reps at RPE ceiling", { rpe: 8 }, "increase_load", 30, 8],
  ["top reps above effort target", { rpe: 10 }, "hold", 25, null],
  ["missed minimum at high effort", { reps: 7, rpe: 10 }, "reduce_load", 20, null],
  ["use actual logged weight as baseline", { weight: 20 }, "increase_load", 25, 8],
  ["no heavier dumbbell", { availableWeights: [25] }, "hold", 25, null],
  ["jump exceeds five pounds", { availableWeights: [25, 35] }, "hold", 25, null],
  ["unsorted duplicate weights", { availableWeights: [30, 25, 25, 27.5] }, "increase_load", 30, 8],
  ["no lighter dumbbell", { reps: 7, rpe: 10, availableWeights: [25] }, "hold", 25, null],
]) {
  test("Strength / " + name, () => {
    const result = progress(input);
    assert.equal(result.action, action);
    const next = result.proposedPrescription;
    assert.deepEqual([next.targetWeight, next.suggestedRepTarget], [load, goal]);
    assert.deepEqual([next.sets, next.repsMin, next.repsMax], [3, 8, 12]);
  });
}

test("Strength / unknown dumbbell flags manual review and holds the load", () => {
  const result = progress({ weight: 27 });
  assert.equal(result.action, "hold");
  assert.equal(result.suggestedWeightChange, null);
  assert.equal(result.proposedPrescription.targetWeight, 25);
  assert.match(result.reason, /review/i);
  assert.match(result.reason, /barbell/i);
  assert.equal(result.proposedPrescription.suggestedRepTarget, null);
});

const rack = { availableWeights: AVAILABLE_DUMBBELL_WEIGHTS };
const setsAt = (weight, reps, efforts = [7, 7, 7]) =>
  efforts.map((rpe, index) => ({ setNumber: index + 1, weight, reps, rpe }));

for (const fixed of [true, false]) {
  for (const dumbbells of [true, false]) {
    for (const missing of [null, 0, undefined, NaN]) {
      test(`RPE / fixed=${fixed}, dumbbells=${dumbbells}, missing=${missing}`, () => {
        const result = getStrengthProgressionRecommendation(
          { ...plan, repsMin: fixed ? 12 : 8 },
          setsAt(20, 12, [7, missing, 8]), dumbbells ? rack : {});
        assert.equal(result.action, "hold");
        assert.equal(result.proposedPrescription.targetWeight, 20);
        assert.equal(result.suggestedWeightChange, null);
        assert.match(result.reason, /RPE/);
      });
    }
  }
}

test("RPE / all missing, even without a prescribed ceiling", () => {
  const result = getStrengthProgressionRecommendation(
    { ...plan, targetRpeMax: null }, setsAt(25, 12, [null, null, null]), rack);
  assert.equal(result.action, "hold");
  assert.equal(result.averageRpe, null);
  assert.equal(result.proposedPrescription.targetWeight, 25);
});

test("RPE / missing effort still allows reps inside the range", () => {
  const result = progress({ rpe: null, reps: 10 });
  assert.equal(result.action, "increase_reps");
  assert.equal(result.proposedPrescription.suggestedRepTarget, 11);
  assert.equal(result.proposedPrescription.targetWeight, 25);
});

test("Dumbbells / exact household inventory", () => {
  assert.deepEqual(AVAILABLE_DUMBBELL_WEIGHTS, [5, 10, 20, 25, 30, 35, 40]);
});

for (const weight of [10, 40]) {
  for (const fixed of [true, false]) {
    test(`Dumbbells / no jump beyond ${weight} lb, fixed=${fixed}`, () => {
      const result = getStrengthProgressionRecommendation(
        { ...plan, targetWeight: weight, repsMin: fixed ? 12 : 8 },
        setsAt(weight, 12), rack);
      assert.equal(result.action, "hold");
      assert.equal(result.proposedPrescription.targetWeight, weight);
      assert.equal(result.proposedPrescription.suggestedRepTarget, null);
      assert.match(result.reason, /barbell/i);
    });
  }
}

test("Dumbbells / unavailable 15 lb target, trained at 10 lb with room for reps", () => {
  const result = getStrengthProgressionRecommendation(
    { ...plan, targetWeight: 15 }, setsAt(10, 10), rack);
  assert.equal(result.action, "increase_reps");
  assert.equal(result.proposedPrescription.targetWeight, 10);
  assert.equal(result.proposedPrescription.suggestedRepTarget, 11);
});

test("Dumbbells / no upward rounding when below the lightest weight", () => {
  const result = getStrengthProgressionRecommendation(
    { ...plan, targetWeight: 3 }, setsAt(3, 12), rack);
  assert.equal(result.proposedPrescription.targetWeight, null);
  assert.match(result.reason, /barbell/i);
});

test("Barbell / valid effort permits moving from 10 to 15 lb", () => {
  const result = getStrengthProgressionRecommendation(
    { ...plan, targetWeight: 10 }, setsAt(10, 12));
  assert.equal(result.proposedPrescription.targetWeight, 15);
});

const required = { id: 1, name: "A", requirementLevel: "required",
  priorityLevel: "low", estimatedDurationMin: 20 };
const target = { ...required, id: 2, name: "B", requirementLevel: "target",
  priorityLevel: "high", estimatedDurationMin: 30 };
const optional = { ...target, id: 3, name: "C", requirementLevel: "optional" };
const ready = { sleepQuality: 5, energy: 5, soreness: 5, injuryStatus: 5,
  motivation: 5, availableMinutes: null };

for (const [name, changes, level, score] of [
  ["injury overrides high average and time limit", { injuryStatus: 1, availableMinutes: 0 }, "recover", 4.2],
  ["injury score of two", { injuryStatus: 2 }, "modify", 4.4],
  ["one low recovery signal", { energy: 2 }, "caution", 4.4],
  ["low overall score", { sleepQuality: 1, energy: 1, soreness: 1, motivation: 1 }, "recover", 1.8],
  ["exact time available", { availableMinutes: 50 }, "proceed", 5],
  ["one minute short", { availableMinutes: 49 }, "modify", 5],
  ["no time available", { availableMinutes: 0 }, "modify", 5],
  ["unknown time allowance", {}, "proceed", 5],
]) {
  test("Readiness / " + name, () => {
    const result = getTrainingRecommendation({ ...ready, ...changes }, [required, target]);
    assert.equal(result.readinessScore, score);
    assert.equal(result.level, level);
  });
}

for (const [minutes, allocation] of [
  [0, [0, 0, 0]], [15, [15, 0, 0]], [29, [20, 0, 0]],
  [30, [20, 10, 0]], [79, [20, 30, 0]], [80, [20, 30, 30]],
]) {
  test("Day / prioritize required work with " + minutes + " minutes", () => {
    const input = [optional, target, required];
    const day = createDayAdaptation(input, minutes);
    assert.deepEqual(day.workouts.map(w => w.id), [1, 2, 3]);
    assert.deepEqual(day.workouts.map(w => w.adaptedMinutes), allocation);
    assert.equal(day.adaptedPlannedMinutes, allocation.reduce((a, b) => a + b));
    assert.deepEqual(input.map(w => w.id), [3, 2, 1]);
  });
}

test("Day / required session with missing duration gets remaining time", () => {
  const day = createDayAdaptation([target, { ...required, estimatedDurationMin: null }], 25);
  assert.equal(day.hasUnknownDuration, true);
  assert.deepEqual(day.workouts.map(w => w.adaptedMinutes), [25, 0]);
});

const exercise = { id: 1, exerciseName: "A", componentName: "Main",
  componentOrder: 1, exerciseOrder: 1, sets: 3, repsMin: 8, repsMax: 12,
  targetRpeMin: 7, targetRpeMax: 8, restSeconds: null };

// 45 seconds of work plus the default 90 seconds of rest per set.
for (const [minutes, sets, status] of [
  [2, 0, "skip"], [4.5, 2, "reduce"], [6.75, 3, "keep"],
]) {
  test("Workout / fit whole sets in " + minutes + " minutes", () => {
    const result = createWorkoutAdaptation([exercise], minutes, null);
    assert.equal(result.estimatedOriginalMinutes, 6.75);
    assert.equal(result.estimatedAdaptedMinutes, sets * 2.25);
    assert.equal(result.exercises[0].adaptedSets, sets);
    assert.equal(result.exercises[0].status, status);
  });
}

test("Workout / component order, explicit rest and planned duration", () => {
  const later = { ...exercise, id: 2, componentOrder: 2 };
  const first = { ...exercise, restSeconds: 15 };
  const result = createWorkoutAdaptation([later, first], 3, 12);
  assert.equal(result.estimatedOriginalMinutes, 12);
  assert.equal(result.estimatedAdaptedMinutes, 3);
  assert.deepEqual(result.exercises.map(e => [e.prescriptionId, e.adaptedSets]), [[1, 3], [2, 0]]);
});

import { lastWorkingSets, logWeight } from "../src/lib/logWeight.ts";

test("Workout log uses one opening weight across sets unless progression was applied", () => {
  const last = lastWorkingSets([50,80,80,100].map((weight,i) => ({
    weight, exercise_id: 1, activity_id: i===3 ? 1 : 2, set_number: i===3 ? 1 : 3-i,
  }))).get(1);
  assert.equal(logWeight(40,last.weight,false),80);
  assert.equal(logWeight(10,20,false),20);
  assert.equal(logWeight(35,40,true),35);
  assert.equal(logWeight(85,80,true),85);
  assert.equal(logWeight(40,undefined,false),40);
  assert.equal(logWeight(null,undefined,false),null);
});

test("Strict Dumbbell Press keeps 40 per hand and suggests the strict barbell variation only when ready", () => {
  const run = (reps,rpe) => getStrengthProgressionRecommendation(
    {...plan,targetWeight:40}, [1,2,3].map(setNumber=>({setNumber,weight:40,reps,rpe})),
    {exerciseName:"Strict Dumbbell Press",availableWeights:AVAILABLE_DUMBBELL_WEIGHTS});
  assert.equal(run(10,7).proposedPrescription.suggestedRepTarget,11);
  assert.doesNotMatch(run(12,null).reason,/barbell/i);
  assert.doesNotMatch(run(12,10).reason,/barbell/i);
  assert.match(run(12,7).reason,/Strict Barbell Overhead Press/);
  assert.equal(run(12,7).proposedPrescription.targetWeight,40);
});

test("Upper A 8–10 requires three top sets with complete, in-range effort before suggesting a barbell", () => {
  const run = (reps, finalRpe) => getStrengthProgressionRecommendation(
    {...plan, repsMax:10, targetWeight:40}, reps.map((n,i) => ({
      setNumber:i+1, weight:40, reps:n, rpe:i===2 ? finalRpe : 8
    })), {exerciseName:"Strict Dumbbell Press",availableWeights:AVAILABLE_DUMBBELL_WEIGHTS});
  for (const result of [run([10,9,8],9),run([10,10,10],null),run([10,10,10],9)]) {
    assert.equal(result.proposedPrescription.targetWeight,40);
    assert.doesNotMatch(result.reason,/barbell/i);
  }
  assert.match(run([10,10,10],8).reason,/Strict Barbell Overhead Press/);
});
