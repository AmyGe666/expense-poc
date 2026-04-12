# Local Testing Guide

## 🖥️ Testing Options

You have **3 options** for local testing:

### Option 1: Mock AI Service (Recommended for Local)
✅ Test complete workflow locally
✅ No cloud services needed
✅ Instant feedback
❌ Uses random embeddings (not real AI)
❌ Similarity scores are simulated

### Option 2: Local with Real AI Service
✅ Test with real OpenAI embeddings
✅ Accurate similarity scores
❌ Requires SAP GenAI Hub service key
❌ Slower (API calls to cloud)

### Option 3: Deploy to BTP (Cloud Testing)
✅ Full production environment
✅ Real AI and vector search
❌ Requires BTP account
❌ Longer deployment time

---

## Option 1: Local Testing with Mock AI (Quick Start)

### Step 1: Install Dependencies

```bash
cd /Users/I060231/Desktop/geasdcgit/expense-poc/expense-management

# Install all dependencies
npm install
```

### Step 2: Deploy SQLite Database

```bash
# Deploy database schema
cds deploy --to sqlite

# This creates db.sqlite with all tables including vector columns
```

### Step 3: Start Server with Mock AI

```bash
# Set environment variable to use mock AI
export USE_MOCK_AI=true

# Start server
npm start
```

You should see:
```
🧪 Using MOCK GenAI service for local testing
🧪 MOCK GenAI Service initialized (local testing mode)
⚠️  Using random embeddings - not real OpenAI embeddings

[cds] - server listening on { url: 'http://localhost:4004' }
```

### Step 4: Access Application

Open browser: **http://localhost:4004**

You'll see:
- Welcome page with service links
- Policy Service: http://localhost:4004/policy
- Fiori App: http://localhost:4004/policy-management/webapp/index.html

### Step 5: Test the Workflow

#### A. Create a Policy

1. Navigate to: http://localhost:4004/policy-management/webapp/index.html
2. Click "Create" button
3. Fill in:
   - Policy ID: `EXP_TRAVEL_2026`
   - Version: `1.0`
   - Status: `Draft`
   - Effective From: `2026-01-01`
   - Effective To: `2026-12-31`
   - Owner: `Finance Department`
   - Description: `Travel expense policy for 2026`
4. Click "Create"

#### B. Add Policy Rules

1. Open the policy you just created
2. Go to "Rules" section
3. Click "Create" to add rules:

**Rule 1:**
- Rule ID: `MEAL_TIER1_MAX`
- Rule Type: `Threshold`
- Category: `Meal`
- City Tier: `Tier1`
- Threshold Value: `50.00`
- Severity: `Hard`
- Weight: `10`
- Description: `Maximum meal expense for Tier 1 cities`

**Rule 2:**
- Rule ID: `FLIGHT_DOMESTIC_MAX`
- Rule Type: `Threshold`
- Category: `Travel`
- City Tier: `All`
- Threshold Value: `500.00`
- Severity: `Hard`
- Weight: `20`
- Description: `Maximum domestic flight expense`

**Rule 3:**
- Rule ID: `HOTEL_TIER2_MAX`
- Rule Type: `Threshold`
- Category: `Accommodation`
- City Tier: `Tier2`
- Threshold Value: `150.00`
- Severity: `Soft`
- Weight: `15`
- Description: `Maximum hotel expense for Tier 2 cities`

Add 2-3 more rules with different categories.

#### C. Upload a Test Document

1. Create a test text file `test-policy.txt`:
```
TRAVEL EXPENSE POLICY 2026

Section 1: Meal Allowances
Employees traveling to major metropolitan areas (Tier 1 cities) are allowed
a maximum of $50 per day for meal expenses. This includes breakfast, lunch,
and dinner. Receipts must be submitted for all meal expenses over $25.

Section 2: Flight Bookings
Domestic flights must be booked in economy class. The maximum allowed expense
for domestic flights is $500 per trip. International flights may be booked in
business class for flights over 6 hours.

Section 3: Accommodation
Hotel accommodations in Tier 2 cities should not exceed $150 per night.
Employees must book hotels through the company's approved vendor list.
Extended stays (over 7 days) may qualify for reduced rates.

Section 4: Ground Transportation
Taxi or ride-sharing services are permitted for airport transfers and business
meetings. The daily maximum for ground transportation is $75.

Section 5: Miscellaneous Expenses
Internet charges, phone calls, and other incidental expenses are reimbursable
up to $25 per day. Entertainment expenses require prior approval from management.
```

2. In the Policy Object Page, click "Upload Doc"
3. Select `test-policy.txt`
4. Wait for processing

**Expected Result:**
```
✅ Success!

File: test-policy.txt
Chunks: 25-30 (depending on file size)
Embeddings: Generated ✨

You can now use "Rule Mapping".
```

#### D. Auto-Map Chunks to Rules

1. Click "Rule Mapping" action
2. You'll see the Rule Mapping Dialog with:
   - List of all chunks
   - "Auto Map All Chunks" button

3. Click "Auto Map All Chunks"

**Confirmation Dialog:**
```
This will use AI to automatically map all chunks to the most similar
rules based on semantic similarity.

Settings:
• Top K: 3 (up to 3 similar rules per chunk)
• Threshold: 0.7 (minimum 70% similarity)

Existing manual mappings will be preserved. Do you want to proceed?
```

4. Click "OK"

**Expected Result (after 5-10 seconds):**
```
✅ Auto-mapping completed!

Processed Chunks: 28
Total Mappings Created: 65
Average Similarity: 82.5%

Mock AI generated deterministic embeddings based on text content.
```

5. Review the mappings in the table
   - Each chunk should have 1-3 rules selected
   - Rules should be somewhat relevant based on text similarity

6. Click "Save Mappings"

### Step 6: Verify Mappings

Check the database:

```bash
# Connect to SQLite
sqlite3 db.sqlite

# Check mappings
SELECT
    crm.ID,
    dc.chunkIndex,
    pr.ruleID,
    crm.mappingType,
    crm.confidence
FROM expense_management_ChunkRuleMapping crm
JOIN expense_management_DocumentChunk dc ON crm.chunk_ID = dc.ID
JOIN expense_management_PolicyRule pr ON crm.rule_ID = pr.ID
LIMIT 10;

# Expected output:
# - mappingType should be "Semantic"
# - confidence should be between 0.7 and 1.0
```

---

## Option 2: Local Testing with Real AI Service

If you want to test with **real OpenAI embeddings** locally:

### Prerequisites

- SAP Generative AI Hub service instance in BTP
- Service key credentials

### Step 1: Create Service Key

```bash
# Login to Cloud Foundry
cf login

# Create service key
cf create-service-key expense-management-aicore local-key

# Get service key credentials
cf service-key expense-management-aicore local-key
```

You'll get JSON output like:
```json
{
  "url": "https://...auth.server.com",
  "clientid": "your-client-id",
  "clientsecret": "your-client-secret",
  "serviceurls": {
    "AI_API_URL": "https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com"
  }
}
```

### Step 2: Configure Local Environment

Create `.env` file:

```bash
# In project root
cat > .env << 'EOF'
USE_MOCK_AI=false
AICORE_SERVICE_URL=https://...auth.server.com
AICORE_CLIENT_ID=your-client-id
AICORE_CLIENT_SECRET=your-client-secret
AICORE_AI_API_URL=https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com
EOF
```

### Step 3: Update Package.json

The package.json already has the AI Core configuration. No changes needed.

### Step 4: Start Server

```bash
# Load environment variables and start
npm start
```

You should see:
```
🚀 Using real GenAI service (SAP Generative AI Hub)
✅ SAP Generative AI Hub service initialized

[cds] - server listening on { url: 'http://localhost:4004' }
```

### Step 5: Test with Real AI

Follow the same workflow as Option 1, but now:
- ✅ Real OpenAI embeddings are generated
- ✅ Similarity scores are accurate
- ✅ Better mapping quality

**Note:** Each API call costs ~$0.0001 per 1K tokens. Testing with 50 chunks + 5 rules = ~$0.003 total.

---

## 🧪 Verification Commands

### Check if Mock or Real AI is Used

```bash
# Check logs when server starts
npm start | grep "Using"

# Expected:
# 🧪 Using MOCK GenAI service for local testing
# OR
# 🚀 Using real GenAI service (SAP Generative AI Hub)
```

### Test Embedding Generation API

```bash
# Test generate rule embedding
curl -X POST 'http://localhost:4004/policy/generateRuleEmbedding' \
  -H 'Content-Type: application/json' \
  -d '{
    "ruleID": "<rule-uuid-from-database>"
  }'

# Expected response:
# {
#   "ruleID": "...",
#   "success": true,
#   "message": "Embedding generated successfully"
# }
```

### Test Auto-Mapping API

```bash
# Get policy ID
curl 'http://localhost:4004/policy/ExpensePolicy?$select=ID,policyID'

# Auto-map all chunks
curl -X POST 'http://localhost:4004/policy/autoMapAllChunksVector' \
  -H 'Content-Type: application/json' \
  -d '{
    "policyID": "<policy-uuid>",
    "topK": 3,
    "threshold": 0.7
  }'

# Expected response:
# {
#   "policyID": "...",
#   "processedChunks": 28,
#   "totalMappings": 65,
#   "avgSimilarity": 0.825,
#   "message": "Auto-mapped 65 chunk-rule pairs..."
# }
```

### Query Mappings

```bash
# Get all mappings
curl 'http://localhost:4004/policy/ChunkRuleMapping?\$expand=chunk,rule'

# Filter by mapping type
curl 'http://localhost:4004/policy/ChunkRuleMapping?\$filter=mappingType eq '\''Semantic'\''&\$expand=rule'
```

---

## 🎯 Expected Behavior

### With Mock AI (USE_MOCK_AI=true)

**Embeddings:**
- Generated instantly (no API calls)
- Deterministic (same text = same embedding)
- Based on text hash function

**Similarity Scores:**
- Simulated based on text comparison
- Range: 0.5 - 0.95
- Not as accurate as real AI

**Mappings:**
- Created quickly
- Some relevance (based on text similarity)
- Good for testing workflow

### With Real AI (USE_MOCK_AI=false)

**Embeddings:**
- Generated via OpenAI API (~100-200ms per text)
- High quality semantic vectors
- Costs ~$0.0001 per 1K tokens

**Similarity Scores:**
- Accurate semantic similarity
- Range: typically 0.6 - 0.95 for relevant matches
- Reflects true meaning similarity

**Mappings:**
- High quality associations
- Rules genuinely related to chunk content
- Production-ready results

---

## 📊 Performance Comparison

| Aspect | Mock AI | Real AI (Local) | Real AI (BTP) |
|--------|---------|-----------------|---------------|
| Setup Time | 1 min | 5 min | 30 min |
| Embedding Speed | Instant | 100-200ms/text | 100-200ms/text |
| Accuracy | Low | High | High |
| Cost | Free | ~$0.003/test | ~$0.003/test |
| Internet Required | No | Yes | Yes |
| Best For | UI testing | Quality testing | Production |

---

## 🐛 Troubleshooting Local Testing

### Issue: "Cannot find module 'pdf-parse'"

**Solution:**
```bash
npm install pdf-parse@1.1.1
```

### Issue: "SQLite database locked"

**Solution:**
```bash
# Stop all running instances
pkill -f "cds-serve"

# Delete and recreate database
rm db.sqlite
cds deploy --to sqlite

# Restart
npm start
```

### Issue: Mock AI not working

**Check:**
```bash
# Ensure environment variable is set
echo $USE_MOCK_AI

# If empty, set it:
export USE_MOCK_AI=true
npm start
```

### Issue: Real AI service fails locally

**Check:**
```bash
# Verify credentials in .env file
cat .env

# Test token generation
curl -X POST "$AICORE_SERVICE_URL/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "$AICORE_CLIENT_ID:$AICORE_CLIENT_SECRET" \
  -d "grant_type=client_credentials"

# Should return: { "access_token": "...", ... }
```

### Issue: HANA vector functions don't work in SQLite

**Expected:** SQLite doesn't support HANA's REAL_VECTOR type or COSINE_SIMILARITY function.

**Solution:**
- Mock AI service handles this gracefully
- For real vector search, deploy to HANA Cloud
- SQLite stores embeddings as TEXT (converted format)

---

## 🎬 Quick Start Script

Save this as `test-local.sh`:

```bash
#!/bin/bash

echo "🚀 Starting local testing..."

# Set mock AI mode
export USE_MOCK_AI=true

# Deploy database
echo "📊 Deploying database..."
cds deploy --to sqlite

# Start server in background
echo "🖥️  Starting server..."
npm start &
SERVER_PID=$!

# Wait for server to start
echo "⏳ Waiting for server to start..."
sleep 5

# Open browser
echo "🌐 Opening browser..."
open http://localhost:4004/policy-management/webapp/index.html

echo "✅ Server running at http://localhost:4004"
echo "📝 Server PID: $SERVER_PID"
echo ""
echo "To stop server: kill $SERVER_PID"
echo ""
echo "Follow the testing guide in LOCAL_TESTING.md"
```

Make it executable and run:
```bash
chmod +x test-local.sh
./test-local.sh
```

---

## 🎯 Next Steps

1. **Test locally with Mock AI first** ✅
   - Verify workflow works end-to-end
   - Test UI interactions
   - Check data persistence

2. **Test with Real AI (optional)** ⚡
   - Get service key from BTP
   - Configure .env file
   - Test with real embeddings

3. **Deploy to BTP** 🚀
   - Follow [DEPLOYMENT.md](DEPLOYMENT.md)
   - Use real HANA Cloud
   - Production-ready environment

---

**Ready to start?** Run:
```bash
export USE_MOCK_AI=true
npm start
```

Then open: http://localhost:4004/policy-management/webapp/index.html
