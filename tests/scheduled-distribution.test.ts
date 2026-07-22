import assert from "node:assert/strict";
import test from "node:test";
import {
  getNextDueDateForCadence,
  isCadenceDue,
  normalizeBackupSchedule,
  toTimezoneLocalDateKey,
} from "../services/backupService";

test("daily cadence is due on current local date unless it already ran today", () => {
  const anchor = "2026-02-20";
  assert.equal(
    isCadenceDue({
      cadence: "daily",
      anchorLocalDate: anchor,
      currentLocalDate: "2026-02-27",
      lastRunLocalDate: undefined,
    }),
    true,
  );

  assert.equal(
    isCadenceDue({
      cadence: "daily",
      anchorLocalDate: anchor,
      currentLocalDate: "2026-02-27",
      lastRunLocalDate: "2026-02-27",
    }),
    false,
  );
});

test("weekly cadence uses anchor day and 7-day intervals", () => {
  assert.equal(
    isCadenceDue({
      cadence: "weekly",
      anchorLocalDate: "2026-02-26",
      currentLocalDate: "2026-03-05",
      lastRunLocalDate: "2026-02-26",
    }),
    true,
  );

  assert.equal(
    isCadenceDue({
      cadence: "weekly",
      anchorLocalDate: "2026-02-26",
      currentLocalDate: "2026-03-04",
      lastRunLocalDate: "2026-02-26",
    }),
    false,
  );
});

test("biweekly cadence stays anchored across month/year boundaries", () => {
  assert.equal(
    isCadenceDue({
      cadence: "biweekly",
      anchorLocalDate: "2025-12-25",
      currentLocalDate: "2026-01-08",
      lastRunLocalDate: "2025-12-25",
    }),
    true,
  );

  assert.equal(
    isCadenceDue({
      cadence: "biweekly",
      anchorLocalDate: "2025-12-25",
      currentLocalDate: "2026-01-15",
      lastRunLocalDate: "2026-01-08",
    }),
    false,
  );
});

test("monthly cadence clamps day 31 to shorter months", () => {
  assert.equal(
    getNextDueDateForCadence({
      cadence: "monthly",
      anchorLocalDate: "2026-01-31",
      currentLocalDate: "2026-02-01",
      lastRunLocalDate: "2026-01-31",
    }),
    "2026-02-28",
  );

  assert.equal(
    getNextDueDateForCadence({
      cadence: "monthly",
      anchorLocalDate: "2024-01-31",
      currentLocalDate: "2024-02-01",
      lastRunLocalDate: "2024-01-31",
    }),
    "2024-02-29",
  );
});

test("missed weekly and biweekly cadences become due on the next daily check", () => {
  assert.equal(
    isCadenceDue({
      cadence: "weekly",
      anchorLocalDate: "2026-07-13",
      currentLocalDate: "2026-07-21",
      lastRunLocalDate: "2026-07-13",
    }),
    true,
  );
  assert.equal(
    getNextDueDateForCadence({
      cadence: "weekly",
      anchorLocalDate: "2026-07-13",
      currentLocalDate: "2026-07-21",
      lastRunLocalDate: "2026-07-13",
    }),
    "2026-07-20",
  );

  assert.equal(
    isCadenceDue({
      cadence: "biweekly",
      anchorLocalDate: "2026-07-01",
      currentLocalDate: "2026-07-17",
      lastRunLocalDate: "2026-07-01",
    }),
    true,
  );
});

test("missed monthly cadence stays due until a successful catch-up run", () => {
  assert.equal(
    isCadenceDue({
      cadence: "monthly",
      anchorLocalDate: "2026-01-31",
      currentLocalDate: "2026-03-02",
      lastRunLocalDate: "2026-01-31",
    }),
    true,
  );
  assert.equal(
    getNextDueDateForCadence({
      cadence: "monthly",
      anchorLocalDate: "2026-01-31",
      currentLocalDate: "2026-03-02",
      lastRunLocalDate: "2026-01-31",
    }),
    "2026-02-28",
  );

  assert.equal(
    isCadenceDue({
      cadence: "monthly",
      anchorLocalDate: "2026-01-31",
      currentLocalDate: "2026-03-02",
      lastRunLocalDate: "2026-03-02",
    }),
    false,
  );
  assert.equal(
    getNextDueDateForCadence({
      cadence: "monthly",
      anchorLocalDate: "2026-01-31",
      currentLocalDate: "2026-03-02",
      lastRunLocalDate: "2026-03-02",
    }),
    "2026-03-31",
  );
});

test("next due date moves to the next interval after current-day execution", () => {
  assert.equal(
    getNextDueDateForCadence({
      cadence: "daily",
      anchorLocalDate: "2026-02-26",
      currentLocalDate: "2026-02-26",
      lastRunLocalDate: "2026-02-26",
    }),
    "2026-02-27",
  );

  assert.equal(
    getNextDueDateForCadence({
      cadence: "weekly",
      anchorLocalDate: "2026-02-26",
      currentLocalDate: "2026-03-05",
      lastRunLocalDate: "2026-03-05",
    }),
    "2026-03-12",
  );
});

test("schedule normalization falls back to daily+weekly and valid timezone", () => {
  const normalized = normalizeBackupSchedule({
    value: {
      version: 99,
      enabledCadences: [],
      timezone: "Invalid/Zone",
    },
    timezoneFallback: "America/New_York",
    now: new Date("2026-02-27T10:00:00.000Z"),
  });

  assert.equal(normalized.config.version, 1);
  assert.deepEqual(normalized.config.enabledCadences, ["daily", "weekly"]);
  assert.equal(normalized.config.timezone, "America/New_York");
  assert.equal(normalized.requiresMigration, true);
});

test("timezone local date key tracks project timezone date boundaries", () => {
  const utcDate = new Date("2026-02-27T02:30:00.000Z");
  assert.equal(toTimezoneLocalDateKey(utcDate, "UTC"), "2026-02-27");
  assert.equal(
    toTimezoneLocalDateKey(utcDate, "America/Los_Angeles"),
    "2026-02-26",
  );
});
