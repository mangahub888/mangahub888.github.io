# Summary: Budget Net Profit Deduct 3% Tax & Whole-Number Rounding (2026-12-03)

- **Ticket:** [0033-budget-net-profit-deduct-3pct-and-round.md](../tickets/0033-budget-net-profit-deduct-3pct-and-round.md)
- **Commit (Slice 1):** `7249c2d`

## 1. Problem Encountered
- In `frontend/src/components/views/BudgetView.tsx`, `stats.netProfit` was previously calculated as `operatingProfit - allocatedTax10`, excluding the 3% withholding tax (`allocatedTax3`) from the net profit deduction.
- Summary totals and auto-generated tax amounts retained 2 decimal places (`toFixed(2)` / `minimumFractionDigits: 2`), causing minor rounding mismatches across the 5 summary cards when users reconciled monthly figures in whole baht.

## 2. Solution / How It Was Fixed
- Updated `stats` in `frontend/src/components/views/BudgetView.tsx`:
  - Accumulated raw totals (`rawIncome`, `rawExpenses`, `rawRecordedTax3`, `rawRecordedTax10`) and rounded each to whole numbers via `Math.round(...)`.
  - Computed `operatingProfit = income - expenses`, `suggestedTax3 = Math.round(expenses * 0.03)`, and `suggestedTax10 = Math.round(Math.max(0, operatingProfit) * 0.1)`.
  - Computed both `allocatedTax10` and `allocatedTax3` (recorded rounded amount if `> 0`, otherwise suggested amount when base `> 0`).
  - Updated `netProfit = operatingProfit - allocatedTax10 - allocatedTax3` (deducting both 10% and 3% tax from operating profit).
- Updated the 5 summary cards and Net Profit breakdown to display whole numbers (`toLocaleString()` without decimal padding) and show both `-฿{allocatedTax10}` and `-฿{allocatedTax3}` deductions.
- Updated `handleOpenTaxModal`, `handleSwitchTaxMode`, and the Auto-Tax modal preview to pre-fill and display `stats.suggestedTax3` and `stats.suggestedTax10` as whole numbers.

## 3. Data / Evidence Used to Solve It
- **November 2026 Reconciliation Verification:**
  - Inputs: `rawIncome = 66472.80`, `rawExpenses = 30162.37`, `rawRecordedTax10 = 3631.04`, `rawRecordedTax3 = 904.87`
  - Verified outputs (both recorded and unrecorded/suggested paths):
    - `income` = `66,473`
    - `expenses` = `30,162`
    - `operatingProfit` = `36,311` (`66,473 - 30,162`)
    - `allocatedTax10` / `suggestedTax10` = `3,631`
    - `allocatedTax3` / `suggestedTax3` = `905`
    - `netProfit` = `31,775` (`36,311 - 3,631 - 905`)
- **Build Verification:** `npm run build` (`tsc -b && vite build`) in `d:\manga_backend\frontend` exited with code `0` (`✓ built in 5.57s`).
