#!/bin/bash

echo "🛑 Stopping Expense Policy Management server..."

if [ -f ".server.pid" ]; then
    SERVER_PID=$(cat .server.pid)

    if ps -p $SERVER_PID > /dev/null; then
        kill $SERVER_PID
        echo "✅ Server stopped (PID: $SERVER_PID)"
        rm .server.pid
    else
        echo "⚠️  Server not running (PID: $SERVER_PID)"
        rm .server.pid
    fi
else
    echo "⚠️  No server PID file found"
    echo "   Attempting to kill all cds-serve processes..."
    pkill -f "cds-serve"

    if [ $? -eq 0 ]; then
        echo "✅ Processes stopped"
    else
        echo "ℹ️  No cds-serve processes found"
    fi
fi

echo ""
echo "Server stopped. Run './test-local.sh' to start again."
