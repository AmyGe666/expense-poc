#!/bin/bash

echo "🔍 Verifying HANA Cloud Production Readiness..."
echo "=============================================="
echo ""

ERRORS=0

# Check 1: Schema has HANA types
echo "1️⃣  Checking db/schema.cds..."
if grep -q "hana.REAL_VECTOR" db/schema.cds; then
    echo "   ✅ HANA REAL_VECTOR found"
else
    echo "   ❌ ERROR: HANA REAL_VECTOR not found"
    ERRORS=$((ERRORS+1))
fi

if grep -q "LargeString.*Vector Embedding" db/schema.cds; then
    echo "   ❌ ERROR: SQLite LargeString still present"
    ERRORS=$((ERRORS+1))
else
    echo "   ✅ No SQLite types found"
fi

# Check 2: Vector search uses HANA functions
echo ""
echo "2️⃣  Checking srv/lib/vector-search.js..."
if grep -q "COSINE_SIMILARITY" srv/lib/vector-search.js; then
    echo "   ✅ COSINE_SIMILARITY found"
else
    echo "   ❌ ERROR: COSINE_SIMILARITY not found"
    ERRORS=$((ERRORS+1))
fi

if grep -q "cosineSimilarity(vec1, vec2)" srv/lib/vector-search.js; then
    echo "   ❌ ERROR: JavaScript cosine similarity still present"
    ERRORS=$((ERRORS+1))
else
    echo "   ✅ No JavaScript similarity code found"
fi

# Check 3: No mock AI in production code
echo ""
echo "3️⃣  Checking srv/policy-service.js..."
if grep -q "mock-genai-service" srv/policy-service.js; then
    echo "   ❌ ERROR: Mock AI reference found"
    ERRORS=$((ERRORS+1))
else
    echo "   ✅ No mock AI references"
fi

if grep -q "require('./lib/genai-service')" srv/policy-service.js; then
    echo "   ✅ Real GenAI service configured"
else
    echo "   ❌ ERROR: GenAI service not configured"
    ERRORS=$((ERRORS+1))
fi

# Check 4: Production threshold
echo ""
echo "4️⃣  Checking UI threshold..."
if grep -q "threshold: 0.7" app/policy-management/webapp/ext/ObjectPageExtension.js; then
    echo "   ✅ Production threshold (0.7) configured"
else
    echo "   ⚠️  WARNING: Threshold might not be 0.7"
fi

if grep -q "threshold: 0.01" app/policy-management/webapp/ext/ObjectPageExtension.js; then
    echo "   ❌ ERROR: Testing threshold (0.01) still present"
    ERRORS=$((ERRORS+1))
else
    echo "   ✅ No testing threshold found"
fi

# Check 5: HANA client dependency
echo ""
echo "5️⃣  Checking package.json..."
if grep -q "@sap/hana-client" package.json; then
    echo "   ✅ HANA client dependency found"
else
    echo "   ⚠️  WARNING: HANA client not in dependencies"
fi

# Check 6: MTA configuration
echo ""
echo "6️⃣  Checking mta.yaml..."
if [ -f "mta.yaml" ]; then
    echo "   ✅ mta.yaml exists"
    
    if grep -q "aicore" mta.yaml; then
        echo "   ✅ AI Core service configured"
    else
        echo "   ❌ ERROR: AI Core service not configured"
        ERRORS=$((ERRORS+1))
    fi
    
    if grep -q "hana" mta.yaml; then
        echo "   ✅ HANA service configured"
    else
        echo "   ❌ ERROR: HANA service not configured"
        ERRORS=$((ERRORS+1))
    fi
else
    echo "   ❌ ERROR: mta.yaml not found"
    ERRORS=$((ERRORS+1))
fi

# Check 7: Security configuration
echo ""
echo "7️⃣  Checking xs-security.json..."
if [ -f "xs-security.json" ]; then
    echo "   ✅ xs-security.json exists"
else
    echo "   ❌ ERROR: xs-security.json not found"
    ERRORS=$((ERRORS+1))
fi

# Summary
echo ""
echo "=============================================="
if [ $ERRORS -eq 0 ]; then
    echo "✅ ALL CHECKS PASSED!"
    echo ""
    echo "🚀 Application is ready for HANA Cloud deployment"
    echo ""
    echo "Next steps:"
    echo "  1. mbt build"
    echo "  2. cf deploy mta_archives/expense-management_1.0.0.mtar"
    echo ""
    echo "See PRODUCTION_DEPLOYMENT.md for detailed instructions."
    exit 0
else
    echo "❌ $ERRORS ERROR(S) FOUND!"
    echo ""
    echo "Please fix the errors above before deploying."
    exit 1
fi
