# Expense Policy Management - Vector-Based Auto-Mapping

## 🆕 AI-Powered Auto-Mapping Feature

This application now includes AI-powered automatic chunk-to-rule mapping using SAP Generative AI Hub and HANA Cloud Vector Engine.

### Architecture

```
┌─────────────────┐
│  Policy         │
│  Document       │
│  (PDF/DOCX)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐      ┌──────────────────┐
│  Text Chunks    │─────▶│  OpenAI          │
│  (500 chars)    │      │  Embeddings API  │
└────────┬────────┘      │  (via GenAI Hub) │
         │               └─────────┬────────┘
         │                         │
         │                         ▼
         │               ┌──────────────────┐
         │               │  1536-dim        │
         │               │  Vectors         │
         │               └─────────┬────────┘
         │                         │
         ▼                         ▼
┌─────────────────┐      ┌──────────────────┐
│  Policy Rules   │◀─────│  HANA Vector     │
│  (Categories,   │      │  Similarity      │
│   Thresholds)   │      │  Search          │
└─────────────────┘      └──────────────────┘
         │
         ▼
┌─────────────────┐
│  Chunk-Rule     │
│  Mappings       │
│  (Semantic)     │
└─────────────────┘
```

### Features

1. **Automatic Embedding Generation**
   - When documents are processed, embeddings are auto-generated for all chunks
   - Uses OpenAI `text-embedding-ada-002` model (1536 dimensions)
   - Embeddings stored directly in HANA Cloud using `REAL_VECTOR` type

2. **Vector Similarity Search**
   - HANA's `COSINE_SIMILARITY` function for semantic search
   - Configurable threshold (default: 0.7 / 70% similarity)
   - Top-K results (default: 3-5 similar rules per chunk)

3. **Auto-Mapping Actions**
   - `autoMapAllChunksVector`: Map all chunks in a policy automatically
   - `autoMapChunkVector`: Map a single chunk
   - `generateRuleEmbedding`: Generate embedding for a single rule
   - `generatePolicyRuleEmbeddings`: Generate embeddings for all rules in a policy
   - `generateChunkEmbeddings`: Generate embeddings for all chunks in a document

4. **UI Integration**
   - "Auto Map All Chunks" button in Rule Mapping dialog
   - Shows progress and statistics (processed chunks, mappings created, avg similarity)
   - Preserves existing manual mappings
   - Auto-refreshes mapping data after completion

---

## Prerequisites

### 1. SAP BTP Services

You need the following services in your SAP BTP subaccount:

- ✅ **HANA Cloud** (Version 2025.28.18 or later with Vector Engine support)
- ✅ **SAP Generative AI Hub** (extended plan)
- ✅ **XSUAA** (for authentication)

### 2. Check HANA Cloud Vector Engine Support

Connect to your HANA Cloud instance and run:

```sql
SELECT VERSION FROM M_DATABASE;
```

Ensure version is >= 2025.28.18 (QRC 1/2023 or later).

### 3. Check SAP Generative AI Hub Access

1. Go to SAP BTP Cockpit → Subaccount → Instances and Subscriptions
2. Check if "SAP Generative AI Hub" service is available
3. Create an instance with `extended` plan if not exists:
   ```bash
   cf create-service aicore extended expense-management-aicore
   ```

---

## Deployment

### Option 1: Deploy using MTA (Recommended)

1. **Build the MTA archive**
   ```bash
   mbt build
   ```

2. **Deploy to Cloud Foundry**
   ```bash
   cf deploy mta_archives/expense-management_1.0.0.mtar
   ```

3. **Verify services are bound**
   ```bash
   cf services
   ```

   You should see:
   - `expense-management-db` (HANA HDI Container)
   - `expense-management-aicore` (AI Core service)
   - `expense-management-uaa` (XSUAA)

### Option 2: Deploy using CAP CLI

1. **Add HANA support**
   ```bash
   cds add hana
   ```

2. **Build the database**
   ```bash
   cds build --production
   ```

3. **Deploy database to HANA Cloud**
   ```bash
   cf create-service hana hdi-shared expense-management-db
   cf push expense-management-srv
   ```

4. **Bind AI Core service**
   ```bash
   cf bind-service expense-management-srv expense-management-aicore
   cf restage expense-management-srv
   ```

---

## Configuration

### Environment Variables

The AI Core service credentials are automatically injected when bound via MTA. For local testing, create a `.env` file:

```env
AICORE_SERVICE_URL=https://<your-aicore-url>
AICORE_CLIENT_ID=<your-client-id>
AICORE_CLIENT_SECRET=<your-client-secret>
AICORE_AI_API_URL=https://<your-ai-api-url>
```

### Vector Search Parameters

You can adjust auto-mapping parameters in `ObjectPageExtension.js`:

```javascript
{
    policyID: oExtension._currentPolicyID,
    topK: 3,          // Number of similar rules per chunk (1-10)
    threshold: 0.7    // Minimum similarity score (0.0-1.0)
}
```

**Recommendations:**
- **High Precision**: `topK: 1-2, threshold: 0.85`
- **Balanced**: `topK: 3, threshold: 0.7` (default)
- **High Recall**: `topK: 5-10, threshold: 0.5`

---

## Usage

### 1. Upload Policy Document

1. Open a Policy in the Object Page
2. Click "Upload Doc" action
3. Select a PDF or DOCX file
4. Document is processed and chunks are created
5. Embeddings are auto-generated for all chunks ✨

### 2. Auto-Map Chunks to Rules

**Option A: Auto-Map All Chunks**
1. Click "Rule Mapping" action
2. Click "Auto Map All Chunks" button
3. Confirm the action
4. AI will automatically map chunks to similar rules
5. Review and adjust mappings if needed
6. Click "Save Mappings"

**Option B: Manual Mapping**
1. Click "Rule Mapping" action
2. For each chunk, select rules from dropdown
3. Click "Save Mappings"

### 3. Generate Embeddings Manually (if needed)

If embeddings weren't auto-generated, you can trigger them via OData actions:

**For all rules in a policy:**
```http
POST /policy/generatePolicyRuleEmbeddings
Content-Type: application/json

{
    "policyID": "<policy-uuid>"
}
```

**For all chunks in a document:**
```http
POST /policy/generateChunkEmbeddings
Content-Type: application/json

{
    "documentID": "<document-uuid>"
}
```

---

## Database Schema

### Vector Columns

**PolicyRule** entity:
```cds
entity PolicyRule : cuid, managed {
    // ... existing fields
    embedding           : hana.REAL_VECTOR(1536);
    embeddingGenerated  : Boolean default false;
    embeddingTimestamp  : DateTime;
}
```

**DocumentChunk** entity:
```cds
entity DocumentChunk : cuid, managed {
    // ... existing fields
    embedding           : hana.REAL_VECTOR(1536);
    embeddingGenerated  : Boolean default false;
    embeddingTimestamp  : DateTime;
    embeddingModel      : String(100);
}
```

**ChunkRuleMapping** entity:
```cds
entity ChunkRuleMapping : cuid, managed {
    chunk           : Association to DocumentChunk;
    rule            : Association to PolicyRule;
    relevanceScore  : Decimal(5, 4);  // 0.0 to 1.0
    mappingType     : String(20) enum {
        Manual    = 'Manual';
        Semantic  = 'Semantic';  // 🆕 AI-generated
        Keyword   = 'Keyword';
    };
    confidence      : Decimal(5, 4);
}
```

---

## API Reference

### Auto-Mapping Actions

#### autoMapAllChunksVector
Auto-map all chunks in a policy using vector similarity search.

**Request:**
```http
POST /policy/autoMapAllChunksVector
Content-Type: application/json

{
    "policyID": "<uuid>",
    "topK": 3,
    "threshold": 0.7
}
```

**Response:**
```json
{
    "policyID": "<uuid>",
    "processedChunks": 25,
    "totalMappings": 68,
    "avgSimilarity": 0.82,
    "message": "Auto-mapped 68 chunk-rule pairs with avg similarity 82%"
}
```

#### autoMapChunkVector
Auto-map a single chunk using vector similarity search.

**Request:**
```http
POST /policy/autoMapChunkVector
Content-Type: application/json

{
    "chunkID": "<uuid>",
    "topK": 5,
    "threshold": 0.65
}
```

**Response:**
```json
{
    "chunkID": "<uuid>",
    "mappedCount": 3,
    "suggestions": [
        {
            "ruleID": "MEAL_TIER1_MAX",
            "similarity": 0.89,
            "category": "Meal"
        },
        {
            "ruleID": "TRAVEL_FLIGHT_MAX",
            "similarity": 0.76,
            "category": "Travel"
        }
    ],
    "message": "Found 3 similar rules"
}
```

---

## Troubleshooting

### Issue: "GenAI service not initialized"

**Solution:**
1. Check if AI Core service is bound:
   ```bash
   cf env expense-management-srv | grep aicore
   ```
2. Verify service credentials are correct
3. Check logs:
   ```bash
   cf logs expense-management-srv --recent
   ```

### Issue: "Embedding generation failed"

**Possible causes:**
- AI Core service quota exceeded
- Deployment not configured in SAP Generative AI Hub
- Network connectivity issues

**Solution:**
1. Check AI Core deployment status in BTP Cockpit
2. Ensure `text-embedding-ada-002` deployment is active
3. Check resource quotas

### Issue: "Vector search returns no results"

**Possible causes:**
- Embeddings not generated for rules/chunks
- Threshold too high
- No rules in the policy

**Solution:**
1. Check if embeddings exist:
   ```sql
   SELECT COUNT(*) FROM PolicyRule WHERE embeddingGenerated = true;
   SELECT COUNT(*) FROM DocumentChunk WHERE embeddingGenerated = true;
   ```
2. Lower the threshold (try 0.5)
3. Re-generate embeddings if missing

### Issue: "HANA vector functions not found"

**Solution:**
1. Verify HANA Cloud version >= 2025.28.18
2. Upgrade HANA Cloud instance if needed
3. Check Vector Engine is enabled in HANA configuration

---

## Performance Considerations

### Embedding Generation
- **Time**: ~100-200ms per text (depends on text length)
- **Cost**: ~$0.0001 per 1K tokens (OpenAI pricing)
- **Batch processing**: 10 texts in parallel

### Vector Search
- **Time**: ~10-50ms per search (depends on dataset size)
- **Scalability**: O(n) but highly optimized in HANA
- **Index**: HANA automatically optimizes vector searches

### Recommendations
- Generate embeddings asynchronously after document upload
- Cache embeddings (don't regenerate unless content changes)
- Use batch operations for bulk processing
- Monitor AI Core quota usage

---

## Cost Estimation

### OpenAI Embeddings (via GenAI Hub)
- Model: `text-embedding-ada-002`
- Cost: ~$0.0001 per 1K tokens
- Average: ~500 tokens per chunk

**Example:**
- 1 Policy Document = 50 chunks
- 1 Policy = 20 rules
- Total tokens: (50 + 20) × 500 = 35,000 tokens
- Cost: 35 × $0.0001 = **$0.0035 per policy**

### HANA Cloud Storage
- Vector storage: 1536 dimensions × 4 bytes = 6KB per vector
- 1000 vectors = ~6MB
- Negligible cost compared to standard HANA storage

---

## Future Enhancements

- [ ] Support for custom embedding models (e.g., multilingual models)
- [ ] Hybrid search (combine vector + keyword search)
- [ ] Active learning (user feedback improves mappings over time)
- [ ] Visualization of similarity scores in UI
- [ ] Batch re-mapping when rules change
- [ ] Export/import embeddings for backup

---

## References

- [SAP Generative AI Hub Documentation](https://help.sap.com/docs/sap-ai-core/sap-ai-core-service-guide/generative-ai-hub)
- [HANA Cloud Vector Engine](https://help.sap.com/docs/hana-cloud-database/sap-hana-cloud-sap-hana-database-vector-engine-guide)
- [OpenAI Embeddings](https://platform.openai.com/docs/guides/embeddings)
- [CAP Service Integration](https://cap.cloud.sap/docs/guides/using-services)

---

## License

UNLICENSED - Internal Use Only
