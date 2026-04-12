# Expense Management - Deployment Guide

## Prerequisites

1. SAP BTP account with Cloud Foundry space
2. Existing service: `sapai-core-dev` (AI Core)
3. Cloud Foundry CLI installed
4. MTA Build Tool installed

## Step 1: Create OpenAI Deployment in SAP Generative AI Hub

### 1.1 Access AI Launchpad
1. Log in to SAP AI Launchpad
2. Navigate to **ML Operations** → **Deployments**

### 1.2 Create New Deployment
1. Click **Create** button
2. Fill in deployment details:
   - **Scenario**: `foundation-models`
   - **Executable ID**: Select OpenAI executable
   - **Model**: `gpt-35-turbo` or `text-embedding-ada-002` (select the embedding model)
   - **Model Version**: `text-embedding-3-small`
   - **Deployment Name**: `text-embedding-small` (or your preferred name)
3. Click **Create**
4. Wait for deployment status to become **RUNNING**

### 1.3 Get Deployment URL and Resource Group
1. Click on your deployment
2. Copy the **Deployment URL** (format: `https://api.ai.xxx.xxx.aws.ml.hana.ondemand.com/v2/inference/deployments/dxxxxxxxx`)
3. Note your **Resource Group** (usually `default`)

**Example Deployment URL**: `https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d12345678-1234-1234-1234-123456789abc`

**Example Resource Group**: `default`

## Step 2: Update Configuration with Deployment URL

### 2.1 Update mta.yaml
Open `mta.yaml` and replace the placeholder values with your actual deployment information:

```yaml
resources:
  - name: expense-management-aicore
    type: org.cloudfoundry.existing-service
    parameters:
      service-name: sapai-core-dev
    properties:
      deployment-url: https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d12345678-1234-1234-1234-123456789abc
      resource-group: default
```

### 2.2 How the Deployment URL is Used

The deployment URL and resource group are passed to the application through environment variables:

1. **mta.yaml** → Defines `deployment-url` and `resource-group` properties
2. **expense-management-srv** module → Maps properties to environment variables
3. **genai-service.js** → Reads `process.env.EMBEDDING_DEPLOYMENT_URL` and `process.env.AI_RESOURCE_GROUP`
4. **API Call** → Uses deployment URL: `${DEPLOYMENT_URL}/embeddings?api-version=2023-05-15`

```javascript
// In genai-service.js
const deployment = process.env.EMBEDDING_DEPLOYMENT_URL;
const resourceGroup = process.env.AI_RESOURCE_GROUP || 'default';

const response = await fetch(`${deployment}/embeddings?api-version=2023-05-15`, {
    method: 'POST',
    headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'AI-Resource-Group': resourceGroup
    },
    body: JSON.stringify({
        input: text  // Just the input text, no model field needed
    })
});
```

## Step 3: Create XSUAA Service

```bash
# Create XSUAA service instance
cf create-service xsuaa application expense-management-uaa
```

## Step 4: Rebuild MTA Archive

After updating the deployment URL in `mta.yaml`:

```bash
# Rebuild with new configuration
mbt build
```

This generates a new `.mtar` file with the updated deployment URL configuration.

## Step 5: Deploy to Cloud Foundry

```bash
# Deploy the application
cf deploy mta_archives/expense-management_1.0.0.mtar

# Or if you need to force redeploy
cf deploy mta_archives/expense-management_1.0.0.mtar -f
```

## Step 6: Verify Deployment

### 6.1 Check Application Status
```bash
cf apps
```

You should see:
- `expense-management-srv` - RUNNING
- `expense-management-app` - RUNNING

### 6.2 Check Logs
```bash
# View recent logs
cf logs expense-management-srv --recent

# Stream live logs
cf logs expense-management-srv
```

Look for:
```
✅ SAP Generative AI Hub service initialized
```

### 6.3 Test the Application
1. Get the application URL: `cf apps`
2. Open the URL in browser
3. Test embedding generation:
   - Go to Policy Management
   - Create a policy with rules
   - Click "Generate Embeddings" button
   - Check console logs for success

## Step 7: Environment Variables (Alternative Method)

If you don't want to rebuild MTA, you can set the environment variables directly:

```bash
# Set deployment URL and resource group as environment variables
cf set-env expense-management-srv EMBEDDING_DEPLOYMENT_URL "https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d12345678-1234-1234-1234-123456789abc"
cf set-env expense-management-srv AI_RESOURCE_GROUP "default"

# Restage the application
cf restage expense-management-srv
```

## Troubleshooting

### Issue: "Deployment not found" error

**Cause**: Incorrect deployment URL or deployment not running

**Solution**:
1. Verify deployment is in RUNNING state in AI Launchpad
2. Double-check the deployment URL (complete URL, not just ID)
3. Ensure the deployment URL in `mta.yaml` is correct
4. Verify resource group matches your AI Core configuration

### Issue: "401 Unauthorized" error

**Cause**: Token authentication issue

**Solution**:
1. Check service binding: `cf env expense-management-srv`
2. Verify AI Core service credentials
3. Check if service key has correct permissions

### Issue: API returns 404

**Cause**: Wrong API URL or deployment ID

**Solution**:
```bash
# Check service binding
cf env expense-management-srv

# Look for:
# - EMBEDDING_DEPLOYMENT_URL (full deployment URL)
# - AI_RESOURCE_GROUP (resource group ID)
```

### How to Get Deployment URL via API

If you can't find the deployment URL in UI:

```bash
# Get AI Core service key
cf service-key sapai-core-dev <key-name>

# Use the credentials to call AI Core API
curl -X GET \
  "https://<ai-api-url>/v2/lm/deployments" \
  -H "Authorization: Bearer <token>" \
  -H "AI-Resource-Group: default"

# Response includes deployment URL for each deployment
```

### Testing the Embedding API Manually

You can test the deployment URL directly using curl:

```bash
# Get token first
TOKEN=$(curl -X POST "https://<auth-url>/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "<client-id>:<client-secret>" \
  -d "grant_type=client_credentials" | jq -r .access_token)

# Test embedding endpoint
curl -X POST "$DEPLOYMENT_URL/embeddings?api-version=2023-05-15" \
  -H "AI-Resource-Group: default" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"input": "test input"}'
```

## Understanding the Flow

```
┌─────────────────────────────────────────────────────────────┐
│ 1. User creates deployment in AI Launchpad                  │
│    → Gets Deployment URL:                                   │
│      https://api.ai.xxx/v2/inference/deployments/d123       │
│    → Resource Group: default                                │
└────────────────┬────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│ 2. Update mta.yaml with deployment info                     │
│    properties:                                              │
│      deployment-url: https://api.../deployments/d123       │
│      resource-group: default                                │
└────────────────┬────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│ 3. mbt build → generates .mtar                              │
└────────────────┬────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│ 4. cf deploy → deploys to BTP                              │
│    → Sets EMBEDDING_DEPLOYMENT_URL env var                  │
│    → Sets AI_RESOURCE_GROUP env var                         │
└────────────────┬────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│ 5. Application reads env vars at runtime                   │
│    process.env.EMBEDDING_DEPLOYMENT_URL                     │
│    process.env.AI_RESOURCE_GROUP                            │
└────────────────┬────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│ 6. Makes API call with correct format                      │
│    POST {DEPLOYMENT_URL}/embeddings?api-version=2023-05-15 │
│    Header: AI-Resource-Group: {RESOURCE_GROUP}             │
│    Body: {"input": "text to embed"}                        │
└─────────────────────────────────────────────────────────────┘
```

## Next Steps After Deployment

1. **Create Sample Policy Data**
   - Use the Fiori UI to create policies and rules
   - Upload policy documents

2. **Generate Embeddings**
   - Click "Generate Embeddings" for rules
   - Upload documents and generate chunk embeddings

3. **Test Vector Search**
   - Use "Auto Map with AI" feature
   - Verify similarity scores

4. **Monitor Performance**
   - Check application logs
   - Monitor AI Core usage in AI Launchpad

## Cost Considerations

- **AI Core**: Charged per API call and model usage
- **HANA Cloud**: Charged for storage and compute
- **Cloud Foundry**: Charged for application runtime

Monitor your usage in SAP BTP Cockpit → Billing.
