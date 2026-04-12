# Deployment Checklist

Use this checklist to ensure all steps are completed for deploying the AI-powered auto-mapping feature.

## ✅ Pre-Deployment Checklist

### 1. Local Development Environment
- [ ] Node.js installed (v18 or later)
- [ ] CF CLI installed: `cf -v`
- [ ] MBT installed: `mbt -v`
- [ ] Logged in to CF: `cf login`
- [ ] Dependencies installed: `npm install`

### 2. SAP BTP Account Setup
- [ ] Cloud Foundry space created
- [ ] HANA Cloud instance provisioned (version >= 2025.28.18)
- [ ] HANA Cloud instance started and running
- [ ] SAP Generative AI Hub entitlement available
- [ ] Space has sufficient quotas (memory, services)

### 3. SAP Generative AI Hub Configuration
- [ ] AI Core service plan: `extended` available
- [ ] Navigate to GenAI Hub in BTP Cockpit
- [ ] Check "Deployments" section
- [ ] Verify `text-embedding-ada-002` deployment exists
- [ ] Verify deployment status is "Running"
- [ ] Note resource group (usually "default")

### 4. Code Review
- [ ] `db/schema.cds` - Vector columns added
- [ ] `srv/policy-service.cds` - 5 new actions defined
- [ ] `srv/policy-service.js` - Actions implemented
- [ ] `srv/lib/genai-service.js` - File exists
- [ ] `srv/lib/vector-search.js` - File exists
- [ ] `app/.../ObjectPageExtension.js` - Auto-map handler added
- [ ] `app/.../RuleMappingDialog.fragment.xml` - Auto-map button added
- [ ] `mta.yaml` - Deployment descriptor created
- [ ] `xs-security.json` - Security config created
- [ ] `package.json` - AI Core config added

---

## 🚀 Deployment Steps

### Step 1: Build Project
```bash
cd /Users/I060231/Desktop/geasdcgit/expense-poc/expense-management
mbt build
```
- [ ] Build completed successfully
- [ ] File created: `mta_archives/expense-management_1.0.0.mtar`

### Step 2: Create Services (if not exists)
```bash
# HANA Cloud (via BTP Cockpit UI - skip if already exists)
# AI Core service
cf create-service aicore extended expense-management-aicore

# XSUAA service
cf create-service xsuaa application expense-management-uaa -c xs-security.json
```
- [ ] AI Core service created or already exists
- [ ] XSUAA service created or already exists
- [ ] Check: `cf services`

### Step 3: Deploy MTA
```bash
cf deploy mta_archives/expense-management_1.0.0.mtar
```
- [ ] Deployment started
- [ ] Wait 5-10 minutes
- [ ] Deployment completed successfully
- [ ] No errors in deployment log

### Step 4: Verify Deployment
```bash
# Check apps
cf apps

# Check services
cf services

# Check app logs
cf logs expense-management-srv --recent
```
- [ ] App status: `running`
- [ ] All services bound: `expense-management-db`, `expense-management-aicore`, `expense-management-uaa`
- [ ] No errors in logs
- [ ] GenAI service initialized (check logs for "✅ SAP Generative AI Hub service initialized")

### Step 5: Get Application URL
```bash
cf app expense-management-app --urls
```
- [ ] URL obtained
- [ ] URL format: `https://<app-name>.cfapps.<region>.hana.ondemand.com`

---

## 🧪 Testing Checklist

### Test 1: Basic Access
- [ ] Open application URL in browser
- [ ] Login successful (XSUAA authentication)
- [ ] Policy Management app loads

### Test 2: Create Policy with Rules
- [ ] Create new Policy (e.g., "EXP_TRAVEL_2026")
- [ ] Add at least 5 Policy Rules with different categories
  - [ ] Rule 1: Meal category
  - [ ] Rule 2: Travel category
  - [ ] Rule 3: Accommodation category
  - [ ] Rule 4: Other category
  - [ ] Rule 5: Another category

### Test 3: Upload Document
- [ ] Open Policy Object Page
- [ ] Click "Upload Doc" action
- [ ] Select a PDF or DOCX file (policy document)
- [ ] Upload successful
- [ ] Document listed in Documents section

### Test 4: Process Document
- [ ] Click "Process Document" or verify auto-processing
- [ ] Wait for processing (3-10 seconds)
- [ ] Success message displayed
- [ ] Chunk count shown (e.g., "Created 50 chunks")
- [ ] Check logs for "✅ Generated embeddings" messages

### Test 5: Verify Embeddings Generated
**Via UI:**
- [ ] Navigate to Document Chunks
- [ ] Check embedding status (should see timestamp)

**Via API:**
```bash
# Replace with your app URL
APP_URL="https://expense-management-srv.cfapps.eu10.hana.ondemand.com"

# Check rule embeddings
curl -X GET "$APP_URL/policy/PolicyRule?\$select=ID,ruleID,embeddingGenerated"

# Check chunk embeddings
curl -X GET "$APP_URL/policy/DocumentChunk?\$select=ID,chunkIndex,embeddingGenerated"
```
- [ ] All rules have `embeddingGenerated: true`
- [ ] All chunks have `embeddingGenerated: true`

### Test 6: Auto-Map Chunks (Main Feature)
- [ ] Click "Rule Mapping" action
- [ ] Dialog opens with chunks list
- [ ] Click "Auto Map All Chunks" button
- [ ] Confirmation dialog shows:
  - [ ] Settings (Top K: 3, Threshold: 0.7)
  - [ ] Explanation text
- [ ] Click "OK" to confirm
- [ ] Busy indicator appears
- [ ] Wait 5-15 seconds
- [ ] Success message displayed with statistics:
  - [ ] Processed Chunks: XX
  - [ ] Total Mappings: XX
  - [ ] Average Similarity: XX%
- [ ] Click "OK" to refresh
- [ ] Mapping data refreshed in dialog
- [ ] MultiComboBox dropdowns show selected rules
- [ ] Review mappings (should see 1-3 rules per chunk)

### Test 7: Save Mappings
- [ ] Review auto-mapped rules for each chunk
- [ ] Manually adjust if needed
- [ ] Click "Save Mappings"
- [ ] Success message displayed
- [ ] Dialog closes

### Test 8: Verify Mappings in Database
**Via API:**
```bash
# Check mappings by type
curl -X GET "$APP_URL/policy/ChunkRuleMapping?\$expand=rule&\$filter=mappingType eq 'Semantic'"
```
- [ ] Mappings exist
- [ ] `mappingType` = "Semantic"
- [ ] `confidence` scores between 0.7-1.0
- [ ] `relevanceScore` populated

---

## 📊 Expected Results

After all tests, you should have:
- ✅ **1 Policy** with 5+ rules
- ✅ **1 Document** with 20-100 chunks
- ✅ **100% embeddings** generated for rules and chunks
- ✅ **Multiple mappings** created (typically 50-200 mappings for 50 chunks)
- ✅ **High similarity** scores (average 0.7-0.9)
- ✅ **Zero errors** in logs

---

## 🐛 Troubleshooting

If any test fails, consult the troubleshooting section:

### Issue: GenAI service initialization failed
**Check logs:**
```bash
cf logs expense-management-srv --recent | grep "GenAI"
```
**Solution:** See [DEPLOYMENT.md - Troubleshooting](DEPLOYMENT.md#troubleshooting)

### Issue: Embeddings not generated
**Check:**
- [ ] AI Core service bound: `cf services`
- [ ] Deployment active in GenAI Hub
- [ ] Logs show no API errors
**Solution:** Manually trigger: `POST /generateChunkEmbeddings`

### Issue: Vector search returns 0 results
**Check:**
- [ ] Embeddings exist: `SELECT COUNT(*) FROM PolicyRule WHERE embeddingGenerated = true`
- [ ] Threshold not too high (try 0.5)
**Solution:** Lower threshold or regenerate embeddings

---

## 📝 Documentation Reference

- [ ] Read [VECTOR_MAPPING.md](VECTOR_MAPPING.md) - Feature guide
- [ ] Read [DEPLOYMENT.md](DEPLOYMENT.md) - Deployment guide
- [ ] Read [QUICK_REFERENCE.md](QUICK_REFERENCE.md) - Quick commands
- [ ] Read [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md) - Technical details

---

## 🎯 Success Criteria

You can mark the deployment as successful when:
- ✅ All tests passed
- ✅ Auto-mapping creates relevant chunk-rule associations
- ✅ Average similarity > 0.7
- ✅ No errors in application logs
- ✅ UI is responsive and user-friendly
- ✅ AI Core costs are within acceptable range (<$1/month for testing)

---

## 📞 Support Contacts

If you need help:
1. **Check logs first:** `cf logs expense-management-srv --recent`
2. **Review troubleshooting guides:** [DEPLOYMENT.md](DEPLOYMENT.md)
3. **Check SAP documentation:**
   - [SAP GenAI Hub](https://help.sap.com/docs/sap-ai-core)
   - [HANA Vector Engine](https://help.sap.com/docs/hana-cloud-database)
4. **Contact your BTP administrator** for service-related issues

---

## 🎉 Next Steps After Deployment

Once everything is working:
- [ ] Set up monitoring alerts
- [ ] Configure backup strategy
- [ ] Document custom threshold settings
- [ ] Train users on auto-mapping feature
- [ ] Monitor AI Core usage and costs
- [ ] Plan for production rollout

---

**Date:** ________________
**Deployed by:** ________________
**Status:** ⬜ In Progress | ⬜ Completed | ⬜ Failed
**Notes:**
_____________________________________________________________
_____________________________________________________________
_____________________________________________________________
