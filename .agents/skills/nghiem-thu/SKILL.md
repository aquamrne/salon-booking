---
name: nghiem-thu
description: Checks that the /book page still takes a customer from service to day to time to name, that bookings outside opening hours are refused, and that a booking is saved. Use when you accept a booking change, before saving it to GitHub.
---

# nghiem-thu

These are the checks I make before I accept a change.

## Why
I want to know a booking change still works for a customer before I save it.

## Checks

1. **/book goes service → day → time → name, and a booking is created with a staff member and the service price.**
   - **How to check:** open `/book` on your phone and walk the four steps, then run `npm test` — the server test "a booking inside opening hours is created, with a staff member and the service price".
   - **Pass when:** you reached the name step and submitted on your phone, and that test passes.

2. **A booking outside opening hours is refused, Sunday 08:00 is accepted, and the hours come from `salon.json`.**
   - **How to check:** `npm test`, the tests in `src/server/public-booking.test.ts` (07:00, 21:00, Sunday 15:00 and a past date refused; Sunday 08:00 accepted), then read `src/server/opening-hours.ts` and `src/server/index.ts` to see the rule uses `salon.opening_hours`.
   - **Pass when:** those tests pass and no opening hours are typed into the server code.

3. **A booking is saved and is still there after a reload.**
   - **How to check:** `npm test` (the owner tests read the saved booking back from the database), then reload `/book` on your phone.
   - **Pass when:** the test passes and the time you booked no longer shows as free after the reload.

## Report

| # | check | result (PASS / NOT YET / ASK) | what I saw |
|---|---|---|---|

Then one line: `All 3 pass` or `Not yet: <numbers>` with the smallest next step for each.
Use ASK when a check needs the learner on their phone.

## Never
- Never change code while checking.
- Never mark a phone check PASS without the learner's answer.
