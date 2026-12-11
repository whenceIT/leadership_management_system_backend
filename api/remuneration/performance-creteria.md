# Performance Criteria API

`GET /api/remuneration/performance-creteria` calculates a position-specific performance measure. It returns that measure as `total_collected`; it does **not** compare the result with tier thresholds or calculate salary, allowances, deductions, or bonuses.

The route calls the calculation functions in `performance-creteria-calc.js`. The formulas and filters below describe the current implementation.

## Request and period

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `job_position` | string | Yes | Selects the position calculation listed below |
| `user_id` | string | For payroll manager and motor loans | Staff member whose loans are included |
| `office_id` | string | For branch, province, and district managers | Office used to determine the calculation scope |
| `start_date` | string (`YYYY-MM-DD`) | No | Start of the circle period; used only when both dates are supplied |
| `end_date` | string (`YYYY-MM-DD`) | No | End of the circle period; used only when both dates are supplied |

If either date is missing, both dates default to the 24th of the previous month through the 24th of the current month. Date-range comparisons use inclusive `BETWEEN` or `>=`/`<=` filters. The route passes date-only end values; for columns stored as `DATETIME`, the database may interpret the end bound as midnight at the start of that date.

`manager_administration` and `policy_manager` ignore supplied dates and use the period from 12 months ago through today. `performance_manager`, despite being described as annual in some earlier documentation, currently uses the circle period because the route does not apply the 12-month override to it.

## Criteria by position

### Branch manager (`branch_manager`)

Requires `office_id`. Includes loans belonging to active users assigned role ID 3 or 4 in that office. It selects those users' loans by `loan_officer_id` and sums qualifying repayments in the period.

### Province manager (`province_manager`)

Uses the `province_id` of the supplied office, then applies the branch-manager calculation to every office in that province and adds the results. Supply `office_id`: although the route attempts to default a missing value to `67`, assigning to the route's `const` variable throws and the request returns a server error.

### District manager (`district_manager`)

Uses the `district_id` of the supplied office, then applies the branch-manager calculation to every office in that district and adds the results.

### Payroll manager (`payroll_manager`)

Requires `user_id`. Includes loans with `staff_id = user_id` and `loan_product_id = 1`, then sums their qualifying repayments in the period.

### Motor loans (`motor_loans`)

Requires `user_id`. Includes loans with `staff_id = user_id` and `loan_product_id = 0`, then sums their qualifying repayments in the period.

### Recoveries coordinator (`recoveries_coordinator`)

Calculates net recovery value:

`sum(eligible recovery_payments.amount) - sum(eligible recovery_costs.amount)`

Eligible payments have `status = 1` and belong to approved cases; the period filter is applied to the **case's `created_at`**, not the payment date. Eligible costs belong to approved cases and are filtered by `recovery_costs.cost_date`. No additional cost-status filter is applied.

### Risk manager (`risk_manager`)

Calculates institution-wide revenue on loans whose current status is `closed`:

`sum(interest_initial.debit) + sum(specified_due_date_fee.debit)`

Both components come from `loan_transactions` and are filtered by transaction date within the period. There is no user or office filter.

### Manager administration (`manager_administration`)

Calculates institution-wide value preserved by adding these amounts, each filtered using its indicated date field:

| Source | Amount summed | Date field |
|--------|---------------|------------|
| `loan_transactions` | `credit` | `date` |
| `office_loan_transactions` | `credit` | `created_at` |
| `advance_transactions` | `amount_paid` | `last_update_date` |
| `setup_debt_transactions` | `amount` | `transaction_date` |
| `deposits` | `amount` | `date` |

Uses the past-12-month period set by the route. No user or office filter is applied.

### Policy manager (`policy_manager`)

Calculates institution-wide protected/enabled value:

`sum(collaterals.approved_value) + sum(branch_asset_inventories.total_value) + sum(fleets.current_value)`

Each table is filtered by its `created_at` within the past 12 months. No user or office filter is applied.

### Performance manager (`performance_manager`)

Uses the same value formula and sources as the policy manager, but filters each table's `created_at` using the circle period (24th-to-24th by default), not the past 12 months. No user or office filter is applied.

## Shared repayment calculation

The branch, province, district, payroll, and motor-loan calculations sum `loan_transactions` for their selected loans within the period. Only rows with `transaction_type = 'repayment'` contribute:

| `payment_apply_to` | Amount added |
|--------------------|--------------|
| `reloan_payment` | `balance_bf` |
| `full_payment` | `credit` |
| `part_payment` | `credit` |
| Any other value | `0` |

For branch, province, and district scopes, a consultant's loan is selected by `loan_officer_id`; the loan query itself does not filter loan status. For payroll and motor loans, selection is by `staff_id` and product ID as described above.

## Response

```json
{
  "success": true,
  "data": {
    "job_position": "branch_manager",
    "user_id": null,
    "office_id": "5",
    "period": {
      "start_date": "2026-09-24",
      "end_date": "2026-10-24"
    },
    "total_collected": 12450.00,
    "detail": {
      "scope": "office",
      "office_id": "5"
    }
  }
}
```

`total_collected` is rounded to two decimal places. Its meaning depends on the position: it may be repayment collections, net recoveries, revenue, or an institution-wide asset/value sum. `detail` identifies the scope used by the route.

## Errors

| Status | Meaning |
|--------|---------|
| 400 | Missing required parameter or unknown `job_position` |
| 404 | The office supplied to resolve a province or district does not exist |
| 500 | Calculation failed |

## Implementation files

- `performance-creteria.js` — request validation, position selection, date selection, and response.
- `performance-creteria-calc.js` — period helper and position calculation queries.
