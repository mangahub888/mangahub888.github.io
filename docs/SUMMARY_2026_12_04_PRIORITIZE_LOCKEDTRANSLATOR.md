# Summary: Prioritize manga.lockedtranslator on Queue Creation

- **Date:** 2026-12-04
- **Ticket:** [0039-prioritize-lockedtranslator-on-queue-add.md](../tickets/0039-prioritize-lockedtranslator-on-queue-add.md)

## 1. Problem Encountered
`ข้าคือจอมวายร้ายผู้ยิ่งใหญ่` Ch.374 (`queueid: 1796287639296`) was created with `translatorname: "เร"` and `psdstatus: "รอเริ่ม"` instead of `"Pratchaya"` and `"skip"`, even though `mangaid: 4` has `lockedtranslator: "Pratchaya"`. In `backend/Code.js` (`addWorkQueue`, lines 1823 and 1846-1854), `queueData.translatorname` was evaluated before `manga.lockedtranslator`.

## 2. Solution / How It Was Fixed
1. **GAS (`backend/Code.js`)**:
   - Swapped precedence in `addWorkQueue` (lines 1823 and 1846-1854) so `manga.lockedtranslator` always takes priority over `queueData.translatorname` (both for `isPratchayaOnAdd` and for the written `translatorname`).
   - Deployed GAS via `clasp push --force` and `clasp deploy -i AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw` (`@162`).
2. **Data Fix**:
   - Updated `queueid: 1796287639296` via `UPDATE_QUEUE_STEP` to `translatorname = "Pratchaya"` and `psdstatus = "skip"`.

## 3. Data / Evidence Used to Solve It
- `GET_DASHBOARD_DATA` showed `queueid: 1796287639296` had `translatorname: "เร"`, `psdstatus: "รอเริ่ม"`, while `mangaid: 4` had `lockedtranslator: "Pratchaya"`.
- `clasp deploy` succeeded (`@162`) and both `UPDATE_QUEUE_STEP` calls returned `status: success`.
