# Policy Service Documentation

## Overview
The Policy Service manages expense policies and their associated rules for the expense management system.

## Entities

### ExpensePolicy (政策主表)
Main policy table for managing expense policies.

**Fields:**
- `ID` (UUID): Primary key (auto-generated)
- `policyID` (String): Policy identifier, e.g., `EXP_TRAVEL_2026`
- `version` (String): Policy version, e.g., `v1.0`
- `status` (Enum): Policy status - `Draft`, `Active`, or `Retired`
- `effectiveFrom` (Date): Policy effective start date
- `effectiveTo` (Date): Policy effective end date
- `owner` (String): Department responsible for the policy
- `description` (String): Policy description
- `rules` (Composition): Associated policy rules

### PolicyRule (政策规则表)
Policy rules table containing specific rules and thresholds.

**Fields:**
- `ID` (UUID): Primary key (auto-generated)
- `ruleID` (String): Rule identifier, e.g., `MEAL_TIER1_MAX`
- `ruleType` (Enum): Rule type - `Threshold`, `Mandatory`, or `Boolean`
- `category` (String): Expense category the rule applies to
- `cityTier` (String): City tier level (Tier1, Tier2, Tier3, or null for all)
- `thresholdValue` (Decimal): Amount threshold
- `severity` (Enum): Rule severity - `Hard` or `Soft`
- `weight` (Integer): Risk scoring weight
- `description` (String): Rule description
- `policy` (Association): Link to parent policy

## Association
- `ExpensePolicy` has a **Composition** relationship with `PolicyRule` (one-to-many)
- When a policy is deleted, all associated rules are automatically deleted

## API Endpoints

### Read Policies
```http
GET /policy/ExpensePolicy
GET /policy/ExpensePolicy?$expand=rules
GET /policy/ExpensePolicy(ID='...')
```

### Read Rules
```http
GET /policy/PolicyRule
GET /policy/PolicyRule?$filter=category eq 'Accommodation'
GET /policy/PolicyRule(ID='...')
```

### Create Policy
```http
POST /policy/ExpensePolicy
Content-Type: application/json

{
  "policyID": "EXP_ENTERTAINMENT_2026",
  "version": "v1.0",
  "status": "Draft",
  "effectiveFrom": "2026-01-01",
  "effectiveTo": "2026-12-31",
  "owner": "Finance Department",
  "description": "Entertainment expense policy"
}
```

### Create Rule
```http
POST /policy/PolicyRule
Content-Type: application/json

{
  "ruleID": "ENTERTAINMENT_MAX",
  "policy_ID": "01234567-89ab-cdef-0123-456789abcdef",
  "ruleType": "Threshold",
  "category": "Entertainment",
  "cityTier": "Tier1",
  "thresholdValue": 500.00,
  "severity": "Soft",
  "weight": 5,
  "description": "Maximum entertainment expense per event"
}
```

### Actions

#### Activate Policy
```http
POST /policy/activatePolicy
Content-Type: application/json

{
  "policyID": "EXP_TRAVEL_2026"
}
```

#### Retire Policy
```http
POST /policy/retirePolicy
Content-Type: application/json

{
  "policyID": "EXP_TRAVEL_2026"
}
```

### Functions

#### Validate Expense
```http
GET /policy/validateExpense(policyID='EXP_TRAVEL_2026',category='Accommodation',amount=1800,cityTier='Tier1')
```

**Response:**
```json
{
  "isValid": false,
  "violations": [
    {
      "ruleID": "HOTEL_TIER1_MAX",
      "message": "Amount 1800 exceeds threshold 1500 for Accommodation in city tier Tier1.",
      "severity": "Hard"
    }
  ],
  "riskScore": 10
}
```

## Running the Service

### Install Dependencies
```bash
npm install
```

### Deploy Database
```bash
cds deploy --to sqlite
```

### Start the Service
```bash
npm start
```

The service will be available at: `http://localhost:4004`

### Access Fiori Preview
Open: `http://localhost:4004/` to see the Fiori preview page.

## Sample Data

The project includes sample data with:
- 2 expense policies (Travel and Meal)
- 6 policy rules covering different categories and city tiers

## Testing Examples

### Example 1: Check policy with rules
```bash
curl http://localhost:4004/policy/ExpensePolicy?$expand=rules
```

### Example 2: Activate a policy
```bash
curl -X POST http://localhost:4004/policy/activatePolicy \
  -H "Content-Type: application/json" \
  -d '{"policyID": "EXP_MEAL_2026"}'
```

### Example 3: Validate an expense
```bash
curl "http://localhost:4004/policy/validateExpense(policyID='EXP_TRAVEL_2026',category='Accommodation',amount=1200,cityTier='Tier1')"
```

## City Tier Reference
- **Tier1**: Beijing, Shanghai, Shenzhen (higher limits)
- **Tier2**: Other provincial capitals (medium limits)
- **Tier3**: Other cities (lower limits)

## Rule Severity
- **Hard**: Must not be violated, blocks submission
- **Soft**: Warning only, allows submission with approval

## Notes
- Policy IDs and Rule IDs should use uppercase letters, numbers, and underscores only
- `effectiveFrom` must be before `effectiveTo`
- Threshold rules require a positive `thresholdValue`
- When `cityTier` is null in a rule, it applies to all city tiers
