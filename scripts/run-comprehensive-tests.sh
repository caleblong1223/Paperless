#!/bin/bash

# Comprehensive Testing Suite for Solar Panel Production Tracking
# This script runs all available tests in an optimized order

set -e  # Exit on any error

echo "🧪 Solar Panel Production Tracking - Comprehensive Test Suite"
echo "============================================================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print status messages
print_status() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

# Function to run a test suite
run_test_suite() {
    local name=$1
    local command=$2
    local description=$3

    echo ""
    print_status $BLUE "🔬 Running: $name"
    echo "   $description"
    echo "   Command: $command"

    if eval "$command"; then
        print_status $GREEN "✅ $name - PASSED"
        return 0
    else
        print_status $RED "❌ $name - FAILED"
        return 1
    fi
}

# Track results
total_tests=0
passed_tests=0
failed_tests=0

# 1. Backend Unit Tests (Fastest)
echo ""
print_status $BLUE "📦 Phase 1: Backend Unit Tests"
print_status $BLUE "================================="

run_test_suite "Compliance Tests" "node backend/test/test-compliance-simple.js" "Basic compliance framework validation"
if [ $? -eq 0 ]; then ((passed_tests++)); else ((failed_tests++)); fi
((total_tests++))

run_test_suite "Offline/Online Transition" "node backend/test/test-offline-online-transition.js" "Data synchronization testing"
if [ $? -eq 0 ]; then ((passed_tests++)); else ((failed_tests++)); fi
((total_tests++))

run_test_suite "Workflow Engine" "node backend/test/test-workflow-engine.js" "Panel workflow processing validation"
if [ $? -eq 0 ]; then ((passed_tests++)); else ((failed_tests++)); fi
((total_tests++))

# 2. E2E Smoke Tests (Medium speed)
echo ""
print_status $BLUE "🌐 Phase 2: E2E Smoke Tests"
print_status $BLUE "==========================="

run_test_suite "E2E Smoke Test" "npm run test:e2e:smoke" "Basic UI functionality validation"
if [ $? -eq 0 ]; then ((passed_tests++)); else ((failed_tests++)); fi
((total_tests++))

# 3. Performance Tests (Slowest, run last)
echo ""
print_status $BLUE "⚡ Phase 3: Performance Tests"
print_status $BLUE "============================="

# Check if k6 is available
if command -v k6 &> /dev/null; then
    run_test_suite "Performance Tests" "npm run test:performance" "Load and performance testing"
    if [ $? -eq 0 ]; then ((passed_tests++)); else ((failed_tests++)); fi
    ((total_tests++))
else
    print_status $YELLOW "⚠️  Skipping performance tests - k6 not installed"
fi

# Summary
echo ""
print_status $BLUE "📊 Test Results Summary"
print_status $BLUE "======================="
echo "Total Test Suites: $total_tests"
print_status $GREEN "✅ Passed: $passed_tests"
if [ $failed_tests -gt 0 ]; then
    print_status $RED "❌ Failed: $failed_tests"
fi

success_rate=$(echo "scale=1; ($passed_tests * 100) / $total_tests" | bc 2>/dev/null || echo "100.0")
echo "Success Rate: ${success_rate}%"

if [ $failed_tests -eq 0 ]; then
    print_status $GREEN "🎉 All tests passed! System is ready for production."
    exit 0
else
    print_status $RED "⚠️  $failed_tests test suite(s) failed. Check the output above for details."
    exit 1
fi