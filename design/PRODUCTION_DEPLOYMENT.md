# Production Deployment Guide - HANA Cloud Ready

## ✅ Changes Made for BTP/HANA Deployment

All code has been reverted from SQLite testing mode to HANA Cloud production mode.

### 📝 Summary of Changes

#### 1. **Database Schema** (`db/schema.cds`)
- ✅ Restored `hana.REAL_VECTOR(1536)` for embedding columns
- ✅ Removed SQLite-compatible `LargeString` type
- ✅ HANA-specific vector type for optimal performance

#### 2. **Vector Search** (`srv/lib/vector-search.js`)
- ✅ Removed SQLite JavaScript-based similarity calculations
- ✅ Restored HANA native `COSINE_SIMILARITY` function
- ✅ Using `TO_REAL_VECTOR` for proper HANA vector format

#### 3. **GenAI Service** (`srv/policy-service.js`)
- ✅ Removed mock AI service references
- ✅ Using real SAP Generative AI Hub integration
- ✅ Will use OpenAI text-embedding-ada-002 model

#### 4. **UI Configuration** (`app/.../ObjectPageExtension.js`)
- ✅ Threshold set to 0.7 (70% similarity) for production
- ✅ Removed mock AI warnings from dialog
- ✅ Production-ready confirmation messages

#### 5. **Dependencies** (`package.json`)
- ✅ Added `@sap/hana-client` for HANA connectivity
- ✅ AI Core service configuration preserved
- ✅ HANA deploy format configured

---

## 🚀 Deployment Steps

### Prerequisites

1. **SAP BTP Account** with:
   - Cloud Foundry space
   - HANA Cloud instance (version >= 2025.28.18)
   - SAP Generative AI Hub service access

2. **Local Tools**:
   ```bash
   cf -v          # Cloud Foundry CLI
   mbt -v         # Multi-Target Build Tool
   node -v        # Node.js 18+
   ```

3. **Login to Cloud Foundry**:
   ```bash
   cf login
   cf target -o <your-org> -s <your-space>
   ```

### Step 1: Create Services

```bash
# AI Core service (if not exists)
cf create-service aicore extended expense-management-aicore

# XSUAA service
cf create-service xsuaa application expense-management-uaa -c xs-security.json

# HANA Cloud instance should already exist (created via BTP Cockpit)
```

### Step 2: Verify GenAI Hub Deployment

1. Go to BTP Cockpit → SAP Generative AI Hub
2. Navigate to "Deployments"
3. Ensure `text-embedding-ada-002` deployment is **active**
4. Note the resource group (usually "default")

### Step 3: Build MTA

```bash
cd /Users/I060231/Desktop/geasdcgit/expense-poc/expense-management

# Build
mbt build

# This creates: mta_archives/expense-management_1.0.0.mtar
```

### Step 4: Deploy to BTP

```bash
# Deploy
cf deploy mta_archives/expense-management_1.0.0.mtar

# Wait 5-10 minutes for deployment
```

### Step 5: Verify Deployment

```bash
# Check apps
cf apps

# Expected:
# - expense-management-srv (started)
# - expense-management-app (started)
# - expense-management-db-deployer (stopped - runs once)

# Check services
cf services

# Expected:
# - expense-management-db (hana)
# - expense-management-aicore (aicore)
# - expense-management-uaa (xsuaa)

# View logs
cf logs expense-management-srv --recent | grep "GenAI"

# Should see:
# ✅ SAP Generative AI Hub service initialized
```

### Step 6: Get Application URL

```bash
cf app expense-management-app

# URL format: https://expense-management-app.cfapps.<region>.hana.ondemand.com
```

---

## 🧪 Post-Deployment Testing

### 1. Access Application

Open the URL in browser and login with BTP credentials.

### 2. Create Test Policy

1. Create Policy: `EXP_TRAVEL_2026`
2. Add 5+ rules with different categories
3. Save

### 3. Upload Document

1. Open Policy Object Page
2. Click "Upload Doc"
3. Upload a policy document (PDF/DOCX)
4. Wait for processing
5. **Verify**: Check logs for "✅ Generated embeddings"

```bash
cf logs expense-management-srv --recent | grep "embedding"
```

### 4. Test Auto-Mapping

1. Click "Rule Mapping"
2. Click "Auto Map All Chunks"
3. **Expected**: Confirmation dialog shows threshold 0.7
4. Click "OK"
5. Wait ~5-10 seconds
6. **Expected**: Success with 70-90% similarity scores

### 5. Verify Vector Search

```bash
# SSH to app container
cf ssh expense-management-srv

# Connect to HANA
# Check if vectors were created
SELECT COUNT(*) FROM expense_management_PolicyRule WHERE embeddingGenerated = true;
SELECT COUNT(*) FROM expense_management_DocumentChunk WHERE embeddingGenerated = true;

# Check vector search works
SELECT
    ruleID,
    COSINE_SIMILARITY(embedding, TO_REAL_VECTOR('[0.1,0.2,...]')) as similarity
FROM expense_management_PolicyRule
WHERE embedding IS NOT NULL
LIMIT 5;
```

---

## 📊 Expected Results

### With Real AI (Production):

**Embedding Generation:**
- ✅ Takes 100-200ms per text
- ✅ High-quality semantic vectors
- ✅ Stored as HANA REAL_VECTOR

**Auto-Mapping:**
- ✅ Similarity scores: 70-95%
- ✅ Highly accurate associations
- ✅ Rules genuinely related to chunk content

**Example Output:**
```
✅ Auto-mapping completed!

Processed Chunks: 50
Total Mappings Created: 128
Average Similarity: 82.3%

Mapped 128 chunk-rule pairs across 50 chunks (avg similarity: 82%)
```

---

## 🔧 Configuration

### Adjust Threshold (if needed)

If you want to change the similarity threshold:

**File**: `app/policy-management/webapp/ext/ObjectPageExtension.js`

**Line**: ~398

```javascript
threshold: 0.7  // Change this value
// 0.85 = High precision (fewer, more accurate)
// 0.7  = Balanced (recommended)
// 0.5  = High recall (more mappings, lower confidence)
```

### AI Core Model Configuration

If you want to use a different embedding model:

**File**: `srv/lib/genai-service.js`

**Line**: ~77

```javascript
async generateEmbedding(text, model = 'text-embedding-ada-002')
```

Change model to:
- `text-embedding-3-small` (faster, cheaper)
- `text-embedding-3-large` (more accurate, expensive)

---

## 🐛 Troubleshooting

### Issue: GenAI service not initialized

**Check:**
```bash
cf env expense-management-srv | grep aicore
```

**Solution:**
```bash
cf bind-service expense-management-srv expense-management-aicore
cf restage expense-management-srv
```

### Issue: HANA vector functions not found

**Check HANA version:**
```sql
SELECT VERSION FROM M_DATABASE;
```

**Required**: >= 2025.28.18

**Solution**: Upgrade HANA Cloud instance if needed.

### Issue: Embeddings not generated

**Check logs:**
```bash
cf logs expense-management-srv --recent | grep "embedding\|GenAI"
```

**Common causes:**
- AI Core deployment not active
- Token expired
- API quota exceeded

**Solution:**
```bash
# Restart app to refresh token
cf restart expense-management-srv

# Check AI Core deployment status in BTP Cockpit
```

### Issue: Vector search returns 0 results

**Check:**
```sql
-- Do rules have embeddings?
SELECT ruleID, embeddingGenerated FROM expense_management_PolicyRule;

-- Do chunks have embeddings?
SELECT chunkIndex, embeddingGenerated FROM expense_management_DocumentChunk;
```

**Solution:**
1. Generate rule embeddings: `POST /generatePolicyRuleEmbeddings`
2. Generate chunk embeddings (auto-generated during processing)
3. Lower threshold if needed (try 0.5)

---

## 💰 Cost Monitoring

### OpenAI Embeddings (via GenAI Hub)

- **Model**: text-embedding-ada-002
- **Cost**: ~$0.0001 per 1K tokens
- **Average**: 500 tokens per chunk

**Monthly estimate (100 documents):**
- 100 docs × 50 chunks = 5,000 chunks
- 100 policies × 20 rules = 2,000 rules
- Total: 7,000 embeddings × 500 tokens = 3.5M tokens
- **Cost**: ~$0.35/month

### Monitor Usage:

1. Go to BTP Cockpit → SAP Generative AI Hub
2. Navigate to "Usage" or "Monitoring"
3. Check API call counts and costs

---

## 📚 Key Files for Production

All these files are now HANA-ready:

- ✅ `db/schema.cds` - HANA REAL_VECTOR types
- ✅ `srv/lib/genai-service.js` - Real AI integration
- ✅ `srv/lib/vector-search.js` - HANA vector search
- ✅ `srv/policy-service.js` - Production service
- ✅ `app/.../ObjectPageExtension.js` - 0.7 threshold
- ✅ `mta.yaml` - Deployment descriptor
- ✅ `xs-security.json` - XSUAA configuration
- ✅ `package.json` - HANA dependencies

---

## ✅ Production Readiness Checklist

- [x] HANA REAL_VECTOR types configured
- [x] AI Core service binding in mta.yaml
- [x] GenAI Hub integration (real, not mock)
- [x] Vector search using HANA functions
- [x] Production threshold (0.7) configured
- [x] XSUAA security configured
- [x] Dependencies updated
- [x] Documentation complete

---

## 🎯 Next Steps

1. **Build MTA**: `mbt build`
2. **Deploy**: `cf deploy mta_archives/expense-management_1.0.0.mtar`
3. **Test**: Follow post-deployment testing steps
4. **Monitor**: Check logs and AI Core usage
5. **Optimize**: Adjust threshold based on results

---

**Ready for production deployment!** 🚀

All SQLite testing code has been removed. The application is now configured for HANA Cloud and SAP Generative AI Hub.
