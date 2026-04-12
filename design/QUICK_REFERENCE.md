# Quick Reference - AI Auto-Mapping Feature

## 🚀 Quick Start Commands

### Local Development
```bash
# Install dependencies
npm install

# Start server
npm start

# Access app
open http://localhost:4004
```

### Deploy to BTP
```bash
# Build MTA
mbt build

# Deploy
cf deploy mta_archives/expense-management_1.0.0.mtar

# Check status
cf apps
cf services
```

---

## 📋 Common Operations

### 1. Upload & Process Document
**UI:**
1. Open Policy Object Page
2. Click "Upload Doc"
3. Select PDF/DOCX file
4. Wait for processing (chunks + embeddings auto-generated)

**API:**
```bash
# Upload
curl -X POST '/policy/uploadPolicyDocument' \
  -H 'Content-Type: application/json' \
  -d '{
    "policyID": "EXP_TRAVEL_2026",
    "fileName": "policy.pdf",
    "content": "<base64-content>",
    "mimeType": "application/pdf"
  }'

# Process (embeddings auto-generated)
curl -X POST '/policy/processDocument' \
  -H 'Content-Type: application/json' \
  -d '{
    "documentID": "<doc-uuid>",
    "chunkSize": 500,
    "overlapSize": 50
  }'
```

### 2. Auto-Map Chunks to Rules
**UI:**
1. Click "Rule Mapping"
2. Click "Auto Map All Chunks"
3. Confirm action
4. Review results
5. Click "Save Mappings"

**API:**
```bash
curl -X POST '/policy/autoMapAllChunksVector' \
  -H 'Content-Type: application/json' \
  -d '{
    "policyID": "<policy-uuid>",
    "topK": 3,
    "threshold": 0.7
  }'
```

### 3. Generate Embeddings Manually
**For all rules in a policy:**
```bash
curl -X POST '/policy/generatePolicyRuleEmbeddings' \
  -H 'Content-Type: application/json' \
  -d '{ "policyID": "<policy-uuid>" }'
```

**For all chunks in a document:**
```bash
curl -X POST '/policy/generateChunkEmbeddings' \
  -H 'Content-Type: application/json' \
  -d '{ "documentID": "<doc-uuid>" }'
```

**For a single rule:**
```bash
curl -X POST '/policy/generateRuleEmbedding' \
  -H 'Content-Type: application/json' \
  -d '{ "ruleID": "<rule-uuid>" }'
```

---

## 🔍 Monitoring & Debugging

### Check Logs
```bash
# Real-time logs
cf logs expense-management-srv

# Recent logs
cf logs expense-management-srv --recent

# Filter for GenAI
cf logs expense-management-srv | grep "GenAI"

# Filter for errors
cf logs expense-management-srv | grep "ERROR"
```

### Check Services
```bash
# List all services
cf services

# Check service binding
cf env expense-management-srv

# Check AI Core service
cf service expense-management-aicore
```

### Verify Embeddings Generated
```sql
-- Check rules with embeddings
SELECT COUNT(*) FROM PolicyRule WHERE embeddingGenerated = true;

-- Check chunks with embeddings
SELECT COUNT(*) FROM DocumentChunk WHERE embeddingGenerated = true;

-- Check embedding details
SELECT ID, ruleID, embeddingGenerated, embeddingTimestamp
FROM PolicyRule
WHERE policy_ID = '<policy-uuid>';
```

### Verify Mappings Created
```sql
-- Count mappings by type
SELECT mappingType, COUNT(*) as count
FROM ChunkRuleMapping
GROUP BY mappingType;

-- Check semantic mappings
SELECT cm.*, r.ruleID, r.category, cm.confidence
FROM ChunkRuleMapping cm
JOIN PolicyRule r ON cm.rule_ID = r.ID
WHERE cm.mappingType = 'Semantic'
ORDER BY cm.confidence DESC;
```

---

## ⚙️ Configuration Settings

### Vector Search Parameters
| Parameter | Default | Range | Description |
|-----------|---------|-------|-------------|
| `topK` | 3 | 1-10 | Number of similar rules per chunk |
| `threshold` | 0.7 | 0.0-1.0 | Minimum similarity score (70%) |

**Adjust in UI:** Edit `ObjectPageExtension.js` line ~378

```javascript
// High precision (fewer, more accurate mappings)
{ topK: 1, threshold: 0.85 }

// Balanced (default)
{ topK: 3, threshold: 0.7 }

// High recall (more mappings, lower confidence)
{ topK: 5, threshold: 0.5 }
```

### Embedding Model
**Default:** `text-embedding-ada-002` (1536 dimensions)

To change model, edit `srv/lib/genai-service.js`:
```javascript
async generateEmbedding(text, model = 'text-embedding-ada-002')
```

---

## 🐛 Troubleshooting

### Issue: Embeddings not generated
**Symptoms:** `embeddingGenerated = false` after document processing

**Check:**
```bash
cf logs expense-management-srv --recent | grep "GenAI"
```

**Solutions:**
1. Verify AI Core service bound: `cf services`
2. Check deployment active in GenAI Hub
3. Restart app: `cf restart expense-management-srv`
4. Regenerate manually using API

### Issue: Vector search returns no results
**Symptoms:** Auto-map returns 0 mappings

**Check:**
```sql
-- Rules have embeddings?
SELECT COUNT(*) FROM PolicyRule WHERE embeddingGenerated = true;

-- Chunks have embeddings?
SELECT COUNT(*) FROM DocumentChunk WHERE embeddingGenerated = true;
```

**Solutions:**
1. Generate embeddings: `POST /generatePolicyRuleEmbeddings`
2. Lower threshold: Try 0.5 instead of 0.7
3. Increase topK: Try 5-10 instead of 3

### Issue: COSINE_SIMILARITY function error
**Symptoms:** SQL error when running vector search

**Check:**
```sql
SELECT VERSION FROM M_DATABASE;
```

**Solution:**
- Upgrade HANA Cloud to version >= 2025.28.18
- Contact SAP support if needed

### Issue: AI Core 401 Unauthorized
**Symptoms:** Token expired or invalid credentials

**Solution:**
```bash
# Restart app to refresh token
cf restart expense-management-srv

# Check service binding
cf env expense-management-srv | grep aicore

# Recreate service binding
cf unbind-service expense-management-srv expense-management-aicore
cf bind-service expense-management-srv expense-management-aicore
cf restage expense-management-srv
```

---

## 📊 Performance Metrics

### Expected Times
| Operation | Time | Notes |
|-----------|------|-------|
| Upload Document | 2-5s | Depends on file size |
| Process Document (50 chunks) | 3-7s | Chunking only |
| Generate Embeddings (50 chunks) | 10-20s | OpenAI API calls |
| Vector Search (1 chunk) | 10-50ms | HANA query |
| Auto-Map All (50 chunks) | 2-5s | Batch search + DB inserts |

### Rate Limits
- **OpenAI API:** ~60 requests/minute (via GenAI Hub)
- **Batch Processing:** 10 embeddings in parallel
- **Vector Search:** No limit (HANA-native)

---

## 💡 Best Practices

### 1. Document Upload
- ✅ Upload PDF or DOCX files
- ✅ Keep documents < 5MB
- ✅ Text-heavy documents work best
- ❌ Don't upload images/scans without OCR

### 2. Auto-Mapping
- ✅ Review AI suggestions before saving
- ✅ Start with default threshold (0.7)
- ✅ Adjust threshold based on results
- ❌ Don't blindly trust all mappings

### 3. Embeddings
- ✅ Let auto-generation happen during processing
- ✅ Regenerate if content changes
- ❌ Don't regenerate unnecessarily (costs money)

### 4. Deployment
- ✅ Use MTA for production
- ✅ Monitor AI Core usage and costs
- ✅ Set up log aggregation
- ❌ Don't store credentials in code

---

## 📞 Quick Links

- **Feature Guide:** [VECTOR_MAPPING.md](VECTOR_MAPPING.md)
- **Deployment Guide:** [DEPLOYMENT.md](DEPLOYMENT.md)
- **Implementation Summary:** [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md)
- **SAP GenAI Hub Docs:** https://help.sap.com/docs/sap-ai-core
- **HANA Vector Engine:** https://help.sap.com/docs/hana-cloud-database

---

## 🎯 Key Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/policy/uploadPolicyDocument` | POST | Upload document |
| `/policy/processDocument` | POST | Process into chunks + embeddings |
| `/policy/autoMapAllChunksVector` | POST | Auto-map all chunks |
| `/policy/autoMapChunkVector` | POST | Auto-map single chunk |
| `/policy/generatePolicyRuleEmbeddings` | POST | Generate rule embeddings |
| `/policy/generateChunkEmbeddings` | POST | Generate chunk embeddings |
| `/policy/ChunkRuleMapping` | GET | View mappings |
| `/policy/PolicyRule` | GET | View rules |
| `/policy/DocumentChunk` | GET | View chunks |

---

## 🔐 Security Notes

- **XSUAA:** Authentication required for all endpoints
- **AI Core:** Uses OAuth 2.0 client credentials flow
- **HANA:** HDI container with isolated schema
- **Embeddings:** Stored securely in HANA Cloud

---

**Print this page for easy reference! 📄**
