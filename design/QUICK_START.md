# Quick Start Guide - Policy Management Application

## 🎉 Application is Ready!

The application has been successfully created and is running on **http://localhost:4004**

## 📱 Access URLs

### Main Application
- **Home Page**: http://localhost:4004/
- **Policy Management App**: http://localhost:4004/policy-management/webapp/index.html
- **Service Metadata**: http://localhost:4004/policy/$metadata
- **Service Root**: http://localhost:4004/policy/

### API Endpoints
- **Get All Policies**: http://localhost:4004/policy/ExpensePolicy
- **Get Policies with Rules**: http://localhost:4004/policy/ExpensePolicy?$expand=rules
- **Get All Rules**: http://localhost:4004/policy/PolicyRule

## 🚀 What's Been Created

### 1. Database Tables ✅
- **ExpensePolicy** (政策主表)
  - Fields: PolicyID, Version, Status, EffectiveFrom, EffectiveTo, Owner, Description
  - Sample Data: 2 policies (Travel and Meal)

- **PolicyRule** (政策规则表)
  - Fields: RuleID, PolicyID (FK), RuleType, Category, CityTier, ThresholdValue, Severity, Weight, Description
  - Sample Data: 6 rules

### 2. Policy Service ✅
- OData V4 service with CRUD operations
- Bound actions: `activate()` and `retire()`
- Unbound actions: `activatePolicy()` and `retirePolicy()`
- Function: `validateExpense()` for rule validation
- Association: ExpensePolicy 1:N PolicyRule (Composition)

### 3. Fiori Elements Application ✅
- **Worklist/List Report**: Shows all policies with filters
- **Object Page**: Shows policy details and associated rules
- **Action Buttons**:
  - Activate Policy (for Draft/Retired policies)
  - Retire Policy (for Active policies)
- **Color-coded Status**:
  - 🟢 Active (Green)
  - 🟡 Draft (Yellow)
  - ⚪ Retired (Grey)
- **Color-coded Severity**:
  - 🔴 Hard (Red)
  - 🟡 Soft (Yellow)

## 📖 How to Use the Application

### Step 1: Open the App
Navigate to: http://localhost:4004/policy-management/webapp/index.html

### Step 2: View Policies
- See the list of expense policies
- Use filters to search by Policy ID, Status, or Owner
- Click on any row to view details

### Step 3: View Policy Details
- Click on "EXP_TRAVEL_2026" or any policy
- View general information, effective dates, and description
- Scroll down to see all associated policy rules

### Step 4: Test Actions

#### Activate a Policy
1. Find policy "EXP_MEAL_2026" (status: Draft)
2. Click on it to open details
3. Click "Activate Policy" button in the header
4. Confirm the action
5. ✅ Status changes to "Active" with green color

#### Retire a Policy
1. Find an Active policy
2. Open the policy details
3. Click "Retire Policy" button
4. Confirm the action
5. ✅ Status changes to "Retired" with grey color

### Step 5: Test via API

#### Get All Policies
```bash
curl http://localhost:4004/policy/ExpensePolicy
```

#### Get Policy with Rules
```bash
curl http://localhost:4004/policy/ExpensePolicy?$expand=rules
```

#### Validate an Expense (Example: Hotel in Tier1 city)
```bash
curl "http://localhost:4004/policy/validateExpense(policyID='EXP_TRAVEL_2026',category='Accommodation',amount=1800,cityTier='Tier1')"
```

Expected Response:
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

## 📊 Sample Data Overview

### Policies
1. **EXP_TRAVEL_2026** (Active)
   - Travel expense policy for 2026
   - Has 4 rules (hotel and flight limits)

2. **EXP_MEAL_2026** (Draft)
   - Meal expense policy for 2026
   - Has 2 rules (meal allowances)

### Rules
- HOTEL_TIER1_MAX: ¥1,500 max for Tier1 cities (Hard)
- HOTEL_TIER2_MAX: ¥1,000 max for Tier2 cities (Hard)
- HOTEL_TIER3_MAX: ¥600 max for Tier3 cities (Hard)
- FLIGHT_DOMESTIC_MAX: ¥2,000 recommended max (Soft)
- MEAL_TIER1_MAX: ¥200 daily allowance Tier1 (Soft)
- MEAL_TIER2_MAX: ¥150 daily allowance Tier2 (Soft)

## 🛠️ Development Commands

### Start Server
```bash
npm start
```

### Deploy Database (if schema changes)
```bash
npx cds deploy --to sqlite
```

### Watch Mode (auto-reload on changes)
```bash
npx cds watch
```

## 📁 Project Structure

```
expense-management/
├── app/
│   └── policy-management/        # Fiori Elements App
│       ├── manifest.json          # App configuration
│       ├── annotations.cds        # UI annotations
│       ├── Component.js           # App component
│       ├── i18n/
│       │   └── i18n.properties   # Translations
│       └── webapp/
│           └── index.html        # Entry point
├── db/
│   ├── schema.cds                # Database schema
│   └── data/                     # Sample data (CSV)
├── srv/
│   ├── policy-service.cds        # Service definition
│   └── policy-service.js         # Service implementation
├── db.sqlite                     # SQLite database
└── package.json                  # Dependencies
```

## 🎯 Next Steps

1. **Customize the UI**
   - Edit `app/policy-management/annotations.cds` to modify layout
   - Add more fields to display
   - Change colors and formatting

2. **Add More Rules**
   - Create new policy rules via UI or API
   - Test different categories and city tiers

3. **Extend Functionality**
   - Add more actions (e.g., clone policy, export rules)
   - Implement validation function for real expense checks
   - Add approval workflow

4. **Deploy to Cloud**
   - SAP BTP deployment
   - Configure authentication
   - Connect to HANA database

## 📚 Documentation Files Created

- `/Users/I060231/Desktop/geasdcgit/expense-poc/design/POLICY_SERVICE.md`
  - Complete API documentation

- `/Users/I060231/Desktop/geasdcgit/expense-poc/design/FIORI_APP.md`
  - Fiori Elements app guide

## 🐛 Troubleshooting

### If the app doesn't load:
1. Check if server is running: `ps aux | grep cds`
2. Check logs in the terminal
3. Verify URL: http://localhost:4004

### If data is missing:
```bash
npx cds deploy --to sqlite
```

### If port 4004 is in use:
```bash
# Kill the process
lsof -ti:4004 | xargs kill -9

# Or change port in package.json
"start": "cds-serve --port 4005"
```

## ✅ Success Checklist

- ✅ Database tables created (ExpensePolicy, PolicyRule)
- ✅ Sample data loaded (2 policies, 6 rules)
- ✅ Policy Service running with OData V4
- ✅ Bound actions (activate, retire) implemented
- ✅ Association between policies and rules working
- ✅ Fiori Elements app created with worklist and object page
- ✅ Action buttons with confirmation dialogs
- ✅ Color-coded status and severity indicators
- ✅ Server running at http://localhost:4004

## 🎊 You're All Set!

Open your browser and go to:
**http://localhost:4004/policy-management/webapp/index.html**

Enjoy managing your expense policies! 🚀
