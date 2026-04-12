#!/bin/bash

echo "🚀 Starting Expense Policy Management - Local Testing"
echo "================================================"
echo ""

# Set mock AI mode
export USE_MOCK_AI=true

# Check if database exists
if [ ! -f "db.sqlite" ]; then
    echo "📊 Database not found. Deploying SQLite database..."
    cds deploy --to sqlite

    if [ $? -ne 0 ]; then
        echo "❌ Database deployment failed!"
        exit 1
    fi
    echo "✅ Database deployed successfully"
else
    echo "✅ Database already exists (db.sqlite)"
fi

echo ""
echo "🧪 Using MOCK AI service for local testing"
echo "   (Set USE_MOCK_AI=false to use real SAP GenAI Hub)"
echo ""

# Start server in background
echo "🖥️  Starting CAP server..."
npm start &
SERVER_PID=$!

# Save PID to file for easy cleanup
echo $SERVER_PID > .server.pid

# Wait for server to start
echo "⏳ Waiting for server to initialize..."
sleep 6

# Check if server is running
if ps -p $SERVER_PID > /dev/null; then
    echo "✅ Server started successfully (PID: $SERVER_PID)"
    echo ""
    echo "📍 Application URLs:"
    echo "   Service:    http://localhost:4004/policy"
    echo "   Fiori App:  http://localhost:4004/policy-management/webapp/index.html"
    echo ""
    echo "🧪 Testing Steps:"
    echo "   1. Create a Policy (e.g., EXP_TRAVEL_2026)"
    echo "   2. Add 5+ Policy Rules with different categories"
    echo "   3. Click 'Upload Doc' and upload a test document"
    echo "   4. Click 'Rule Mapping' → 'Auto Map All Chunks'"
    echo "   5. Review mappings and click 'Save'"
    echo ""
    echo "📚 Documentation:"
    echo "   Full guide: LOCAL_TESTING.md"
    echo ""
    echo "🛑 To stop server:"
    echo "   ./stop-server.sh"
    echo "   OR: kill $SERVER_PID"
    echo ""

    # Try to open browser (macOS)
    if command -v open > /dev/null; then
        echo "🌐 Opening browser..."
        sleep 2
        open http://localhost:4004/policy-management/webapp/index.html
    fi

    echo ""
    echo "✨ Happy testing! Press Ctrl+C to view logs or run './stop-server.sh' to stop."

    # Keep script running and show logs
    tail -f /dev/null
else
    echo "❌ Server failed to start!"
    exit 1
fi
