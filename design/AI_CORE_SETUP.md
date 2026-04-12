# SAP AI Core Embedding Setup - Quick Reference

## 📋 Required Information

Before deployment, you need these two values from SAP AI Launchpad:

### 1. Deployment URL
**Format**: `https://api.ai.<region>.aws.ml.hana.ondemand.com/v2/inference/deployments/<deployment-id>`

**Example**:
```
https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d12345678-1234-1234-1234-123456789abc
```

### 2. Resource Group
**Default**: `default`

Or your custom resource group ID from AI Core configuration.

---

## 🔍 How to Find These Values

### Option 1: AI Launchpad UI

1. Open SAP AI Launchpad
2. Navigate to **ML Operations** → **Deployments**
3. Click on your embedding deployment
4. Copy:
   - **Deployment URL** (full URL shown in details)
   - **Resource Group** (shown in Configuration section)

### Option 2: Using cf service-key

```bash
# Create service key if you don't have one
cf create-service-key sapai-core-dev mykey

# View service key credentials
cf service-key sapai-core-dev mykey
```

Output will include:
- `serviceurls.AI_API_URL` - Base API URL
- You'll need to append `/v2/inference/deployments/<your-deployment-id>`

### Option 3: API Call

```bash
# Step 1: Get service credentials
cf service-key sapai-core-dev mykey

# Step 2: Get OAuth token
TOKEN=$(curl -X POST "https://<auth-url>/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "<client-id>:<client-secret>" \
  -d "grant_type=client_credentials" | jq -r .access_token)

# Step 3: List all deployments
curl -X GET "https://<ai-api-url>/v2/lm/deployments" \
  -H "Authorization: Bearer $TOKEN" \
  -H "AI-Resource-Group: default" | jq

# Step 4: Find your text-embedding deployment and copy:
# - deploymentUrl
# - targetStatus should be "RUNNING"
```

---

## ⚙️ Configuration in mta.yaml

After getting these values, update `mta.yaml`:

```yaml
resources:
  - name: expense-management-aicore
    type: org.cloudfoundry.existing-service
    parameters:
      service-name: sapai-core-dev
    properties:
      # REPLACE THESE VALUES ⬇️
      deployment-url: https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d12345678-1234-1234-1234-123456789abc
      resource-group: default
```

---

## 🧪 Test Before Deployment

Test your deployment URL manually:

```bash
# Get token
TOKEN=$(curl -X POST "https://<auth-url>/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "<client-id>:<client-secret>" \
  -d "grant_type=client_credentials" | jq -r .access_token)

# Test embedding endpoint
curl -X POST "<YOUR_DEPLOYMENT_URL>/embeddings?api-version=2023-05-15" \
  -H "AI-Resource-Group: <YOUR_RESOURCE_GROUP>" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "input": "This is a test sentence for embedding generation"
  }'
```

Expected response:
```json
{
  "object": "list",
  "data": [
    {
      "object": "embedding",
      "index": 0,
      "embedding": [0.0023, -0.0045, 0.0089, ... 1536 values]
    }
  ],
  "model": "text-embedding-3-small",
  "usage": {
    "prompt_tokens": 8,
    "total_tokens": 8
  }
}
```

---

## 🚀 Deployment Flow

```
1. Create deployment in AI Launchpad
   ↓
2. Get Deployment URL + Resource Group
   ↓
3. Update mta.yaml
   ↓
4. Run: mbt build
   ↓
5. Run: cf deploy mta_archives/expense-management_1.0.0.mtar
   ↓
6. Verify: cf env expense-management-srv
   ↓
7. Test in application
```

---

## 📝 Environment Variables Set by MTA

After deployment, these environment variables will be automatically set:

```bash
EMBEDDING_DEPLOYMENT_URL=https://api.ai.xxx/v2/inference/deployments/dxxxxx
AI_RESOURCE_GROUP=default
```

Check with:
```bash
cf env expense-management-srv | grep -E "EMBEDDING_DEPLOYMENT_URL|AI_RESOURCE_GROUP"
```

---

## ❓ Common Issues

### Issue: "EMBEDDING_DEPLOYMENT_URL is not set"
**Solution**: You forgot to update `mta.yaml` before building. Update and rebuild.

### Issue: 404 Not Found
**Solution**:
- Check deployment is RUNNING in AI Launchpad
- Verify deployment URL is correct (full URL, not just ID)
- Ensure you're using the right region

### Issue: 403 Forbidden
**Solution**:
- Check resource group is correct
- Verify service binding has permissions
- Check if deployment is in the correct resource group

### Issue: 401 Unauthorized
**Solution**:
- Service credentials might be wrong
- Check service binding: `cf env expense-management-srv`
- Try unbinding and rebinding: `cf restage expense-management-srv`

---

## 📖 SAP Official Documentation

API Format (from SAP Help):
```bash
curl --location '$DEPLOYMENT_URL/embeddings?api-version=2023-05-15' \
--header 'AI-Resource-Group: <Resource Group Id>' \
--header 'Content-Type: application/json' \
--header "Authorization: Bearer $AUTH_TOKEN" \
--data '{
    "input": "sample input prompt"
}'
```

Supported Models:
- `text-embedding-ada-002` (deprecated)
- `text-embedding-3-small` ✅ (recommended, 1536 dimensions)
- `text-embedding-3-large` (3072 dimensions)
