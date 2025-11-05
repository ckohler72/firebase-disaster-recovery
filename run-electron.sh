#!/bin/bash

# Firebase Disaster Recovery - Electron Run Script
# This script runs the Electron app locally

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Get the directory where the script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

echo -e "${BLUE}🔥 Firebase Disaster Recovery - Electron App${NC}"
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Error: Node.js is not installed${NC}"
    echo "Please install Node.js 16+ from https://nodejs.org/"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo -e "${RED}❌ Error: Node.js version 16+ is required${NC}"
    echo "Current version: $(node -v)"
    exit 1
fi

echo -e "${GREEN}✅ Node.js version: $(node -v)${NC}"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ Error: npm is not installed${NC}"
    exit 1
fi

echo -e "${GREEN}✅ npm version: $(npm -v)${NC}"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}⚠️  node_modules not found. Installing dependencies...${NC}"
    npm install
    echo ""
fi

# Check if Electron is installed
if [ ! -d "node_modules/electron" ]; then
    echo -e "${YELLOW}⚠️  Electron not found. Installing dependencies...${NC}"
    npm install
    echo ""
fi

# Check if electron/main.js exists
if [ ! -f "electron/main.js" ]; then
    echo -e "${RED}❌ Error: electron/main.js not found${NC}"
    exit 1
fi

# Check if renderer directory exists
if [ ! -d "renderer" ]; then
    echo -e "${RED}❌ Error: renderer directory not found${NC}"
    exit 1
fi

echo -e "${GREEN}✅ All checks passed!${NC}"
echo ""
echo -e "${BLUE}Starting Electron app...${NC}"
echo ""

# Set environment variables
export NODE_ENV=${NODE_ENV:-development}
export ELECTRON_IS_DEV=${ELECTRON_IS_DEV:-1}

# Find electron executable
if [ -f "node_modules/.bin/electron" ]; then
    ELECTRON_CMD="./node_modules/.bin/electron"
elif command -v electron &> /dev/null; then
    ELECTRON_CMD="electron"
elif command -v npx &> /dev/null; then
    ELECTRON_CMD="npx electron"
else
    echo -e "${RED}❌ Error: Electron executable not found${NC}"
    echo "Please run: npm install"
    exit 1
fi

# Check for dev mode flag
if [ "$1" == "--dev" ] || [ "$1" == "-d" ]; then
    echo -e "${YELLOW}🔧 Running in development mode${NC}"
    export ELECTRON_IS_DEV=1
    $ELECTRON_CMD . --dev
else
    $ELECTRON_CMD .
fi

