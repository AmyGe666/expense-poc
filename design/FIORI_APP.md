# Policy Management Fiori Elements Application

## Overview
This is a Fiori Elements application for managing expense policies and their associated rules. It uses SAP Fiori Elements templates to provide a modern, responsive UI with minimal custom code.

## Application Structure

### Worklist (List Report)
The main page displays all expense policies in a responsive table with:
- **Columns**: Policy ID, Version, Status (with color coding), Effective Dates, Owner
- **Filters**: Quick filters for Policy ID, Status, and Owner
- **Actions**:
  - Activate Policy (visible for Draft/Retired policies)
  - Retire Policy (visible for Active policies)

### Object Page
When you click on a policy, the detail page shows:
- **Header**: Policy ID as title, Description as subtitle
- **Sections**:
  1. **General Information**: Policy ID, Version, Status (color-coded), Owner
  2. **Effective Dates**: Start and end dates
  3. **Description**: Full policy description
  4. **Policy Rules Table**: List of all rules associated with this policy

### Policy Rules Table
Displays within the Object Page showing:
- Rule ID
- Rule Type (Threshold/Mandatory/Boolean)
- Category (e.g., Accommodation, Transportation)
- City Tier (Tier1/Tier2/Tier3)
- Threshold Value (amount limit)
- Severity (Hard/Soft with color coding)
- Weight (risk scoring)

## Features

### Status Indicators
- 🟢 **Active**: Green - Currently in effect
- 🟡 **Draft**: Yellow - Not yet activated
- ⚪ **Retired**: Grey - No longer in use

### Severity Indicators
- 🔴 **Hard**: Red - Must not be violated
- 🟡 **Soft**: Yellow - Warning, can be overridden

### Actions
1. **Activate Policy**: Changes status from Draft/Retired to Active
2. **Retire Policy**: Changes status from Active to Retired

Both actions:
- Show confirmation dialog
- Display success/error messages
- Automatically refresh the data after execution
- Are context-sensitive (buttons hide based on current status)

## Technical Details

### Files Created
```
app/policy-management/
├── manifest.json               # App descriptor
├── Component.js                # App component
├── annotations.cds             # UI annotations
├── xs-app.json                 # App router config
├── i18n/
│   └── i18n.properties        # Translations
├── ext/
│   └── controller/
│       └── CustomActions.js   # Custom action handlers (if needed for future)
└── webapp/
    └── index.html             # App entry point
```

### Annotations Used
- `@UI.HeaderInfo`: Defines header layout
- `@UI.SelectionFields`: Filter fields in worklist
- `@UI.LineItem`: Table columns
- `@UI.Facets`: Object page sections
- `@UI.FieldGroup`: Groups of fields within sections
- `@UI.Identification`: Action buttons
- `@UI.DataFieldForAction`: Bound actions

### Virtual Fields
- `statusCriticality`: Calculates color for status field
- `severityCriticality`: Calculates color for severity field
- `ruleCount`: Displays number of rules per policy

## Running the Application

### 1. Deploy Database
```bash
cd /Users/I060231/Desktop/geasdcgit/expense-poc/expense-management
cds deploy --to sqlite
```

### 2. Start the Server
```bash
npm start
```

### 3. Access the Application
Open your browser and navigate to:
- **Main Page**: http://localhost:4004/
- **Policy App**: http://localhost:4004/policy-management/webapp/index.html
- **Service Metadata**: http://localhost:4004/policy/$metadata

## Sample Data
The application comes with pre-loaded sample data:
- 2 Expense Policies (Travel and Meal)
- 6 Policy Rules covering different scenarios

## Testing Workflow

### Test Case 1: View Policies
1. Open the app
2. See the list of policies
3. Click on "EXP_TRAVEL_2026"
4. View policy details and associated rules

### Test Case 2: Activate a Policy
1. Find a policy with status "Draft"
2. Open the policy details
3. Click "Activate Policy" button
4. Confirm the action
5. Status changes to "Active" with green indicator

### Test Case 3: Retire a Policy
1. Find a policy with status "Active"
2. Open the policy details
3. Click "Retire Policy" button
4. Confirm the action
5. Status changes to "Retired" with grey indicator

### Test Case 4: Browse Rules
1. Open any policy
2. Scroll to "Policy Rules" section
3. See all rules with their thresholds
4. Notice color coding for severity (Red=Hard, Yellow=Soft)

## Customization Options

### Add More Columns
Edit `app/policy-management/annotations.cds` and add fields to `UI.LineItem`

### Change Filters
Modify `UI.SelectionFields` to add/remove filter options

### Add More Actions
1. Define new bound actions in `srv/policy-service.cds`
2. Implement handlers in `srv/policy-service.js`
3. Add `UI.DataFieldForAction` in annotations

### Modify Layout
Change `UI.Facets` to reorder sections or add new field groups

## Integration Points

This Fiori app integrates with:
- **PolicyService**: Main OData V4 service
- **ExpensePolicy**: Entity for policies
- **PolicyRule**: Entity for rules
- **Bound Actions**: activate() and retire()
- **Unbound Actions**: activatePolicy() and retirePolicy()

## Browser Support
- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## Mobile Support
The application is fully responsive and works on:
- Desktop
- Tablet
- Mobile phones
