#!/bin/bash
# Script to run migration 005 in production
# Usage: ./scripts/run-migration-prod.sh

set -e

echo "⚠️  This will run migration 005-add-start-date-index.sql on your PRODUCTION database"
echo ""
read -p "Are you sure you want to continue? (yes/no): " confirm

if [ "$confirm" != "yes" ]; then
    echo "Aborted."
    exit 1
fi

if [ -z "$DATABASE_URL" ]; then
    echo "❌ Error: DATABASE_URL environment variable is not set"
    echo "Please set it to your production database URL"
    exit 1
fi

echo "Running migration on production database..."
psql "$DATABASE_URL" -f scripts/005-add-start-date-index.sql

echo "✅ Migration completed successfully!"
