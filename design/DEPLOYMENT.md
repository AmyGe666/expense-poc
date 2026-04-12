# Deployment Guide - Expense Management with AI Auto-Mapping

## Quick Start

### 1. Install Dependencies

```bash
npm install
npm install --save pdf-parse@1.1.1
```

### 2. Local Development (SQLite)

```bash
# Deploy database
cds deploy --to sqlite

# Start server
npm start
```

Access at: http://localhost:4004

### 3. Deploy to SAP BTP

#### Prerequisites
- SAP BTP account with Cloud Foundry enabled
- Cloud Foundry CLI installed: `cf -v`
- MBT (Multi-target Application Build Tool): `mbt -v`
- Logged in to CF: `cf login`

#### Step-by-Step Deployment

**1. Create Services in BTP**

```bash
# Create HANA Cloud service instance (via BTP Cockpit)
# Go to: BTP Cockpit → Subaccount → Cloud Foundry → Spaces → <your-space>
# Create a HANA Cloud instance (takes ~15 minutes)

# Create SAP Generative AI Hub service
cf create-service aicore extended expense-management-aicore

# Create XSUAA service
cf create-service xsuaa application expense-management-uaa -c xs-security.json
```

**2. Configure AI Core Deployment**

Before deployment, ensure your SAP Generative AI Hub has the OpenAI deployment configured:

1. Go to BTP Cockpit → SAP Generative AI Hub
2. Navigate to "Deployments"
3. Ensure `text-embedding-ada-002` deployment is active
4. Note the deployment URL and resource group (usually "default")

**3. Build MTA**

```bash
# Install MBT if not already installed
npm install -g mbt

# Build the project
mbt build
```

This creates: `mta_archives/expense-management_1.0.0.mtar`

**4. Deploy MTA**

```bash
# Deploy to Cloud Foundry
cf deploy mta_archives/expense-management_1.0.0.mtar
```

Wait for deployment to complete (~5-10 minutes).

**5. Verify Deployment**

```bash
# Check app status
cf apps

# Check services
cf services

# View logs
cf logs expense-management-srv --recent
```

**6. Access Application**

```bash
# Get app URL
cf app expense-management-app --urls
```

Open the URL in your browser.

---

## Configuration

### 1. Update CDS Configuration for HANA

Update `package.json`:

```json
{
  "cds": {
    "requires": {
      "db": {
        "kind": "hana-cloud"
      },
      "aicore": {
        "kind": "rest"
      }
    }
  }
}
```

### 2. Configure AI Core (Production)

The AI Core service is automatically bound via MTA. Verify binding:

```bash
cf env expense-management-srv
```

Look for `VCAP_SERVICES` → `aicore` section.

### 3. Local Testing with AI Core

For local testing with real AI Core service:

1. Create service key:
```bash
cf create-service-key expense-management-aicore local-key
cf service-key expense-management-aicore local-key
```

2. Create `.env` file:
```env
AICORE_SERVICE_URL=<url from service key>
AICORE_CLIENT_ID=<clientid from service key>
AICORE_CLIENT_SECRET=<clientsecret from service key>
AICORE_AI_API_URL=<serviceurls.AI_API_URL from service key>
```

3. Update `package.json`:
```json
{
  "cds": {
    "requires": {
      "aicore": {
        "kind": "rest",
        "credentials": {
          "url": "{{env.AICORE_SERVICE_URL}}",
          "clientid": "{{env.AICORE_CLIENT_ID}}",
          "clientsecret": "{{env.AICORE_CLIENT_SECRET}}",
          "serviceurls": {
            "AI_API_URL": "{{env.AICORE_AI_API_URL}}"
          }
        }
      }
    }
  }
}
```

---

## Database Migration (SQLite → HANA Cloud)

If you already have data in SQLite and want to migrate to HANA Cloud:

### Option 1: Export/Import via CSV

```bash
# Export data from SQLite
sqlite3 db.sqlite <<EOF
.headers on
.mode csv
.output expense_policy.csv
SELECT * FROM expense_management_ExpensePolicy;
.output policy_rule.csv
SELECT * FROM expense_management_PolicyRule;
.quit
EOF

# Import to HANA Cloud using SQL scripts
# (Create INSERT statements from CSV)
```

### Option 2: Rebuild from Scratch

```bash
# Deploy fresh to HANA Cloud
cds deploy --to hana --store-credentials
```

---

## Testing the Auto-Mapping Feature

### 1. Test Embedding Generation

**Via UI:**
1. Upload a policy document (PDF/DOCX)
2. Document is processed → chunks created → embeddings auto-generated ✅

**Via API:**
```bash
# Check if embeddings were generated
curl -X GET 'http://localhost:4004/policy/DocumentChunk?$select=ID,chunkIndex,embeddingGenerated'

# Expected: embeddingGenerated = true for all chunks
```

### 2. Test Vector Search

```bash
# Auto-map all chunks
curl -X POST 'http://localhost:4004/policy/autoMapAllChunksVector' \
  -H 'Content-Type: application/json' \
  -d '{
    "policyID": "<your-policy-uuid>",
    "topK": 3,
    "threshold": 0.7
  }'

# Expected response:
# {
#   "processedChunks": 25,
#   "totalMappings": 68,
#   "avgSimilarity": 0.82,
#   "message": "..."
# }
```

### 3. Verify Mappings

```bash
# Check created mappings
curl -X GET 'http://localhost:4004/policy/ChunkRuleMapping?$expand=chunk,rule'

# Expected: mappingType = "Semantic" for auto-mapped entries
```

---

## Monitoring

### 1. Application Logs

```bash
# Tail logs in real-time
cf logs expense-management-srv

# View recent logs
cf logs expense-management-srv --recent

# Filter for errors
cf logs expense-management-srv --recent | grep ERROR
```

### 2. Check AI Core Usage

1. Go to BTP Cockpit → SAP Generative AI Hub
2. Navigate to "Usage" or "Monitoring"
3. Check API call counts and costs

### 3. HANA Cloud Monitoring

1. Go to BTP Cockpit → HANA Cloud Central
2. Select your HANA instance
3. View "Monitoring" dashboard
4. Check:
   - CPU/Memory usage
   - Storage usage
   - Active connections

---

## Troubleshooting

### Issue 1: MTA Build Fails

**Error:** `Cannot find module '@sap/cds-dk'`

**Solution:**
```bash
npm install -g @sap/cds-dk
```

### Issue 2: HANA Deployment Fails

**Error:** `HDI container creation failed`

**Solution:**
1. Check if HANA Cloud instance is running
2. Verify service binding in `mta.yaml`
3. Check CF space quotas:
   ```bash
   cf space <your-space>
   ```

### Issue 3: AI Core Service Binding Fails

**Error:** `Service 'aicore' not found`

**Solution:**
1. Check available services in marketplace:
   ```bash
   cf marketplace | grep aicore
   ```
2. If not available, contact your BTP administrator
3. Ensure you have "SAP Generative AI Hub" entitlement

### Issue 4: Vector Search Returns Error

**Error:** `COSINE_SIMILARITY function not found`

**Solution:**
1. Check HANA Cloud version:
   ```sql
   SELECT VERSION FROM M_DATABASE;
   ```
2. Upgrade to version >= 2025.28.18
3. Contact SAP support if needed

### Issue 5: Embeddings Not Generated

**Check logs:**
```bash
cf logs expense-management-srv --recent | grep "GenAI"
```

**Common issues:**
- AI Core service not bound → Check `cf services`
- Deployment not active → Check GenAI Hub dashboard
- Token expiry → Restart app: `cf restart expense-management-srv`

---

## Performance Optimization

### 1. Enable Connection Pooling

Update `package.json`:
```json
{
  "cds": {
    "requires": {
      "db": {
        "kind": "hana-cloud",
        "pool": {
          "min": 2,
          "max": 10
        }
      }
    }
  }
}
```

### 2. Cache Embeddings

Already implemented! Embeddings are stored in database and only regenerated when content changes.

### 3. Batch Processing

For large documents (>100 chunks), the system automatically processes embeddings in batches of 10.

---

## Scaling

### Horizontal Scaling

Update `mta.yaml` to add multiple instances:

```yaml
modules:
  - name: expense-management-srv
    type: nodejs
    parameters:
      instances: 2  # Scale to 2 instances
      memory: 512M
```

Deploy:
```bash
mbt build
cf deploy mta_archives/expense-management_1.0.0.mtar
```

### Vertical Scaling

Increase memory/CPU:

```yaml
modules:
  - name: expense-management-srv
    parameters:
      memory: 1024M  # Increase from 512M
      disk-quota: 2048M
```

---

## Backup and Recovery

### 1. Backup HANA Data

```bash
# Create backup of HDI container
cf create-service-key expense-management-db backup-key
cf service-key expense-management-db backup-key

# Use HANA Studio or DBeaver to connect and export data
```

### 2. Backup Embeddings

Export embeddings as JSON:

```bash
curl -X GET 'http://localhost:4004/policy/PolicyRule?$select=ID,ruleID,embedding' > rules_embeddings.json
curl -X GET 'http://localhost:4004/policy/DocumentChunk?$select=ID,chunkIndex,embedding' > chunks_embeddings.json
```

### 3. Restore

Re-deploy the application and re-import data using SQL or OData batch operations.

---

## CI/CD Integration

### GitHub Actions Example

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to BTP

on:
  push:
    branches: [ main ]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2

      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: '18'

      - name: Install dependencies
        run: |
          npm install
          npm install -g mbt

      - name: Build MTA
        run: mbt build

      - name: Deploy to CF
        run: |
          cf login -a ${{ secrets.CF_API }} -u ${{ secrets.CF_USER }} -p ${{ secrets.CF_PASSWORD }}
          cf deploy mta_archives/expense-management_1.0.0.mtar
```

---

## Support

For issues or questions:
1. Check logs: `cf logs expense-management-srv --recent`
2. Review [VECTOR_MAPPING.md](./VECTOR_MAPPING.md) for feature details
3. Contact your SAP BTP administrator for service-related issues

---

## Next Steps

After successful deployment:

1. ✅ Test document upload and processing
2. ✅ Verify embedding generation
3. ✅ Test auto-mapping functionality
4. ✅ Monitor AI Core usage and costs
5. ✅ Set up regular backups
6. ✅ Configure CI/CD pipeline (optional)

Enjoy your AI-powered Expense Policy Management! 🚀
