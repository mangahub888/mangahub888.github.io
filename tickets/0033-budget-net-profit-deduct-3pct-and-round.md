# 0033: Budget Net Profit Deduct 3% Tax and Whole-Number Rounding

- **Status:** `done`
- **Blocked by:** `None`

## Goal
Update the Budget summary calculation and auto-tax helper in `frontend/src/components/views/BudgetView.tsx` so that summary totals are reconciled as whole numbers (no decimals) and `netProfit` deducts both 10% central fund tax and 3% withholding tax from `operatingProfit` (`operatingProfit - tax10 - tax3`).

## Scope & Objective
1. Round summary totals (`income`, `expenses`, `recordedTax3`, `recordedTax10`, `suggestedTax3`, `suggestedTax10`) to whole numbers using `Math.round`.
2. Compute `operatingProfit = income - expenses`, `allocatedTax10`, `allocatedTax3`, and `netProfit = operatingProfit - allocatedTax10 - allocatedTax3`.
3. Update the summary cards and Auto-Tax modal (`handleOpenTaxModal`, `handleSwitchTaxMode`, modal preview) so newly generated 3% / 10% tax transactions default to rounded whole numbers and summary cards display reconciled whole numbers without decimal mismatches.

## Task Slices & Micro-Commit Checklist

### Slice 1: Reconcile Budget Summary Math, Whole-Number Rounding, and Auto-Tax Helper
- [x] Update `stats` calculation in `frontend/src/components/views/BudgetView.tsx` to round `income`, `expenses`, `recordedTax3`, `recordedTax10`, `suggestedTax3`, `suggestedTax10` with `Math.round` and compute `netProfit = operatingProfit - allocatedTax10 - allocatedTax3`.
- [x] Update summary card formatting and labels to show whole numbers and reflect both 10% and 3% tax deductions on the Net Profit card.
- [x] Update `handleOpenTaxModal`, `handleSwitchTaxMode`, and the Auto-Tax modal preview to use rounded whole-number amounts.
- [x] Verify `npm run build` in `frontend/` passes with 0 errors and verify November 2026 exact data (`66472.80`, `30162.37`, `3631.04`, `904.87`) produces `66,473`, `30,162`, `36,311`, `3,631`, `905`, `31,775`.
- [x] `Verify -> /scrutinize -> ship -> commit` (`7249c2d`)

## Acceptance Criteria
- `npm run build` in `d:\manga_backend\frontend` passes with 0 errors.
- With November 2026 inputs (`income = 66472.80`, `expenses = 30162.37`, `recordedTax10 = 3631.04`, `recordedTax3 = 904.87`):
  - `income` = `66,473`
  - `expenses` = `30,162`
  - `operatingProfit` = `36,311`
  - `allocatedTax10` = `3,631`
  - `allocatedTax3` = `905`
  - `netProfit` = `31,775`
- Auto-allocate 3% and 10% tax modal pre-fills rounded whole numbers (`905` and `3,631` for the Nov 2026 case).
- No unrelated files (such as modified JSON files) are touched or staged.

## Resolution / Notes
- **Slice 1 (`7249c2d`):** Updated `frontend/src/components/views/BudgetView.tsx` so summary totals (`income`, `expenses`, `recordedTax3`, `recordedTax10`, `suggestedTax3`, `suggestedTax10`) round via `Math.round`, `netProfit = operatingProfit - allocatedTax10 - allocatedTax3`, summary cards display whole numbers without decimals, and the Auto-Tax modal pre-fills rounded whole numbers.
- **Verification:** `npm run build` passed (`tsc -b && vite build`, 0 errors, 5.57s). November 2026 exact data (`66472.80`, `30162.37`, `3631.04`, `904.87`) verified to produce Income `66,473`, Expense `30,162`, Operating Profit `36,311`, Tax 10% `3,631`, Tax 3% `905`, Net Profit `31,775` (both recorded and suggested paths).
- **Knowledge Summary:** [SUMMARY_2026_12_03_BUDGET_NET_PROFIT_ROUNDING.md](../docs/SUMMARY_2026_12_03_BUDGET_NET_PROFIT_ROUNDING.md)
