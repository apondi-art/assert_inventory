#!/bin/sh

set -e  # Exit on any error

echo "=========================================="
echo "  KatIMS Backend Starting"
echo "  Environment: ${NODE_ENV:-production}"
echo "=========================================="

# Check if knex is available
echo "📦 Checking dependencies..."
if ! command -v npx >/dev/null 2>&1; then
    echo "❌ Error: npx not found"
    exit 1
fi

# Check if migrations directory exists
echo "📁 Checking migrations directory..."
if [ -d "./migrations" ]; then
    echo "✅ Found migrations directory"
    ls -la ./migrations/ | tail -5
else
    echo "⚠️  Migrations directory not found at ./migrations"
    echo "📂 Current directory contents:"
    ls -la
fi

# Check knexfile exists
if [ -f "./knexfile.cjs" ]; then
    echo "✅ Found knexfile.cjs"
else
    echo "❌ Error: knexfile.cjs not found"
    exit 1
fi

# Run database migrations
echo ""
echo "🔄 Running database migrations..."
echo "=========================================="

# Try to run migrations with detailed output
if npx knex migrate:latest --knexfile knexfile.cjs --verbose; then
    echo "✅ Migrations completed successfully."
else
    MIGRATION_EXIT_CODE=$?
    echo ""
    echo "⚠️  Migration command failed with exit code: $MIGRATION_EXIT_CODE"
    echo "🔍 Checking migration status..."
    
    # Show current migration status
    npx knex migrate:status --knexfile knexfile.cjs || true
    
    # Try to unlock if locked
    echo "🔓 Attempting to unlock migrations..."
    npx knex migrate:unlock --knexfile knexfile.cjs 2>/dev/null || true
    
    # Try running migrations again
    echo "🔄 Retrying migrations..."
    if npx knex migrate:latest --knexfile knexfile.cjs; then
        echo "✅ Migrations completed on retry."
    else
        echo "❌ Migration failed permanently. Check the logs above for details."
        echo "💡 Common issues:"
        echo "   - Database connection problems"
        echo "   - Migration file errors"
        echo "   - Missing environment variables"
        # Don't exit - let the app try to start anyway
        echo "⚠️  Continuing with app startup despite migration failure..."
    fi
fi

echo ""
echo "=========================================="
echo "🚀 Starting application..."
echo "=========================================="

# Execute the command passed to the script
exec "$@"
