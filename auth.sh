#!/bin/bash

# Firebase Disaster Recovery - Authentication Script
# This script helps you authenticate and select a Firebase project

set -e

# Force interactive mode
export PS1="> "
export TERM=xterm

# Check if we're in an interactive environment
if [ ! -t 0 ] || [ ! -t 1 ]; then
    echo "❌ This script requires an interactive terminal."
    echo "   Please run it in a terminal where you can interact with it."
    echo "   If you're running this in an IDE or non-interactive environment,"
    echo "   please open a terminal and run: ./auth.sh"
    exit 1
fi

echo "🔥 Firebase Disaster Recovery - Authentication Setup"
echo "=================================================="
echo ""

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo "❌ Google Cloud CLI (gcloud) is not installed."
    echo "   Please install it from: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

# Check if firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo "❌ Firebase CLI is not installed."
    echo "   Please install it with: npm install -g firebase-tools"
    exit 1
fi

echo "✅ Google Cloud CLI and Firebase CLI are installed"
echo ""

# Authenticate with Google Cloud CLI
echo "🔐 Authenticating with Google Cloud CLI..."
gcloud auth login

# Set up application default credentials
echo "🔑 Setting up application default credentials..."
gcloud auth application-default login

# Set quota project to match the selected project (will be set after project selection)
echo "🔧 Application default credentials configured"

# Authenticate with Firebase CLI
echo "🔥 Authenticating with Firebase CLI..."
firebase login --reauth

echo ""
echo "📋 Fetching your Firebase projects..."

# Create a temporary file to store project list
TEMP_FILE=$(mktemp)

# Get Firebase projects and save to temp file
echo "   Attempting to fetch Firebase projects..."
if ! firebase projects:list 2>/dev/null > "$TEMP_FILE"; then
    echo "   ⚠️  Firebase CLI authentication issue detected"
    echo "   Trying alternative method..."
    
    # Try to re-authenticate Firebase CLI
    echo "   Re-authenticating Firebase CLI..."
    echo "   This will open a browser window for authentication..."
    if firebase login --reauth; then
        echo "   ✅ Firebase CLI re-authenticated"
        firebase projects:list 2>/dev/null > "$TEMP_FILE"
    else
        echo "   ⚠️  Firebase CLI re-authentication failed"
        echo "   Trying complete logout and fresh login..."
        firebase logout 2>/dev/null
        if firebase login; then
            echo "   ✅ Firebase CLI fresh login successful"
            firebase projects:list 2>/dev/null > "$TEMP_FILE"
        else
            echo "   ⚠️  Firebase CLI fresh login failed"
            echo "   Will try Google Cloud projects as fallback..."
        fi
    fi
fi

echo "Available Firebase projects:"
echo ""

# Parse the projects and create a simple list
INDEX=1
while IFS= read -r line; do
    # Check if this line contains project data
    if [[ "$line" =~ \│.*\│.*\│.*\│.*\│ ]] && [[ ! "$line" =~ "Project Display Name" ]] && [[ ! "$line" =~ "─" ]]; then
        # Extract project name and ID
        PROJECT_NAME=$(echo "$line" | awk -F'│' '{print $2}' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
        PROJECT_ID=$(echo "$line" | awk -F'│' '{print $3}' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
        
        if [ -n "$PROJECT_ID" ] && [ "$PROJECT_ID" != "Project ID" ]; then
            echo "$INDEX) $PROJECT_NAME ($PROJECT_ID)"
            echo "$PROJECT_ID|$PROJECT_NAME" >> "${TEMP_FILE}.projects"
            ((INDEX++))
        fi
    fi
done < "$TEMP_FILE"

# If no Firebase projects found, try gcloud
if [ ! -f "${TEMP_FILE}.projects" ] || [ ! -s "${TEMP_FILE}.projects" ]; then
    echo "   No Firebase projects found, trying gcloud..."
    gcloud projects list --format="value(projectId,name)" --filter="lifecycleState:ACTIVE" | head -20 | while IFS=$'\t' read -r project_id project_name; do
        if [ -n "$project_id" ]; then
            if [ -n "$project_name" ]; then
                echo "$INDEX) $project_name ($project_id)"
            else
                echo "$INDEX) $project_id ($project_id)"
            fi
            echo "$project_id|$project_name" >> "${TEMP_FILE}.projects"
            ((INDEX++))
        fi
    done
fi

# Check if we have any projects
if [ ! -f "${TEMP_FILE}.projects" ] || [ ! -s "${TEMP_FILE}.projects" ]; then
    echo "❌ No projects found through Firebase CLI or Google Cloud."
    echo ""
    echo "This could be due to:"
    echo "   - Authentication issues"
    echo "   - No Firebase projects in your account"
    echo "   - Network connectivity issues"
    echo ""
    echo "You can:"
    echo "   1. Enter your Firebase project ID manually"
    echo "   2. Exit and try running 'firebase login' separately"
    echo ""
    echo -n "Enter your Firebase project ID manually (or press Enter to exit): "
    read -r SELECTED_PROJECT_ID
    
    if [ -z "$SELECTED_PROJECT_ID" ]; then
        echo "❌ No project ID provided. Exiting."
        echo ""
        echo "To fix this issue:"
        echo "   1. Run: firebase login"
        echo "   2. Then run: ./auth.sh"
        echo "   3. Or manually edit .env file with your project details"
        rm -f "$TEMP_FILE" "${TEMP_FILE}.projects"
        exit 1
    fi
    
    SELECTED_PROJECT_NAME="$SELECTED_PROJECT_ID"
else
    echo ""
    echo -n "Select a project (1-$((INDEX-1))): "
    read -r SELECTION
    
    # Validate selection
    if ! [[ "$SELECTION" =~ ^[0-9]+$ ]] || [ "$SELECTION" -lt 1 ] || [ "$SELECTION" -gt $((INDEX-1)) ]; then
        echo "❌ Invalid selection. Please enter a number between 1 and $((INDEX-1))."
        rm -f "$TEMP_FILE" "${TEMP_FILE}.projects"
        exit 1
    fi
    
    # Get selected project from temp file
    SELECTED_LINE=$(sed -n "${SELECTION}p" "${TEMP_FILE}.projects")
    SELECTED_PROJECT_ID=$(echo "$SELECTED_LINE" | cut -d'|' -f1)
    SELECTED_PROJECT_NAME=$(echo "$SELECTED_LINE" | cut -d'|' -f2)
fi

# Clean up temp files
rm -f "$TEMP_FILE" "${TEMP_FILE}.projects"

echo ""
echo "✅ Selected project: $SELECTED_PROJECT_NAME ($SELECTED_PROJECT_ID)"
echo ""

# Clean the project ID of any extra spaces, color codes, and parenthetical text
CLEAN_PROJECT_ID=$(echo "$SELECTED_PROJECT_ID" | sed 's/\x1b\[[0-9;]*m//g' | sed 's/(current)//g' | sed 's/(.*)//g' | tr -d ' ' | tr -d '\t' | tr -d '\n' | tr -d '\r')
echo "🔧 Cleaned project ID: '$CLEAN_PROJECT_ID'"

# Set the project
echo "🔧 Setting project context..."
if gcloud config set project "$CLEAN_PROJECT_ID"; then
    echo "   ✅ Project set successfully"
else
    echo "   ❌ Failed to set project"
    exit 1
fi

# Set quota project for Application Default Credentials
echo "🔧 Setting quota project for Application Default Credentials..."
if gcloud auth application-default set-quota-project "$CLEAN_PROJECT_ID"; then
    echo "   ✅ Quota project set successfully"
else
    echo "   ⚠️  Failed to set quota project (this may cause quota issues)"
fi

# Try to set Firebase project (may fail if not in Firebase directory)
if firebase use "$CLEAN_PROJECT_ID" 2>/dev/null; then
    echo "   ✅ Firebase project set"
else
    echo "   ⚠️  Firebase project not set (not in Firebase directory - this is OK)"
fi

# Verify project context is set
echo "🔍 Verifying project context..."
CURRENT_PROJECT=$(gcloud config get-value project 2>/dev/null)
if [ "$CURRENT_PROJECT" = "$CLEAN_PROJECT_ID" ]; then
    echo "   ✅ Project context set correctly: '$CURRENT_PROJECT'"
else
    echo "   ❌ Project context issue: Expected '$CLEAN_PROJECT_ID', got '$CURRENT_PROJECT'"
    echo "   🔧 Attempting to fix project context..."
    gcloud config set project "$CLEAN_PROJECT_ID"
    CURRENT_PROJECT=$(gcloud config get-value project 2>/dev/null)
    if [ "$CURRENT_PROJECT" = "$CLEAN_PROJECT_ID" ]; then
        echo "   ✅ Project context fixed: '$CURRENT_PROJECT'"
    else
        echo "   ❌ Failed to fix project context"
        exit 1
    fi
fi

# Test basic project access
echo "🔍 Testing basic project access..."
if gcloud projects describe "$CLEAN_PROJECT_ID" &> /dev/null; then
    echo "   ✅ Can access project: $CLEAN_PROJECT_ID"
else
    echo "   ❌ Cannot access project: $CLEAN_PROJECT_ID"
    echo "   🔧 This might be a permissions issue"
fi

# Show current gcloud configuration
echo "🔍 Current gcloud configuration:"
echo "   Project: $(gcloud config get-value project 2>/dev/null || echo 'Not set')"
echo "   Account: $(gcloud config get-value account 2>/dev/null || echo 'Not set')"
echo "   Region: $(gcloud config get-value compute/region 2>/dev/null || echo 'Not set')"
echo "   Zone: $(gcloud config get-value compute/zone 2>/dev/null || echo 'Not set')"

# Test Firebase connection
echo "🧪 Testing Firebase connection..."

# Test Firestore access
echo "   Testing Firestore access..."
if gcloud firestore databases list --project="$CLEAN_PROJECT_ID" &> /dev/null; then
    echo "   ✅ Firestore: Accessible"
else
    ERROR_OUTPUT=$(gcloud firestore databases list --project="$CLEAN_PROJECT_ID" 2>&1 || true)
    echo "   ⚠️  Firestore: $(echo "$ERROR_OUTPUT" | head -1)"
fi

# Test Storage access
echo "   Testing Storage access..."
STORAGE_BUCKET="${CLEAN_PROJECT_ID}.appspot.com"
# Use gcloud with web-based authentication instead of gsutil
if gcloud storage buckets describe "gs://$STORAGE_BUCKET" --project="$CLEAN_PROJECT_ID" &> /dev/null; then
    echo "   ✅ Storage: Accessible"
else
    ERROR_OUTPUT=$(gcloud storage buckets describe "gs://$STORAGE_BUCKET" --project="$CLEAN_PROJECT_ID" 2>&1 || true)
    echo "   ⚠️  Storage: $(echo "$ERROR_OUTPUT" | head -1)"
    # If it's a bucket not found error, try listing buckets instead
    if echo "$ERROR_OUTPUT" | grep -q "not found\|404"; then
        echo "   🔍 Trying to list available buckets..."
        BUCKETS_OUTPUT=$(gcloud storage buckets list --project="$CLEAN_PROJECT_ID" 2>&1 || true)
        if echo "$BUCKETS_OUTPUT" | grep -q "gs://"; then
            echo "   📋 Available buckets: $(echo "$BUCKETS_OUTPUT" | grep "gs://" | head -3 | tr '\n' ' ')"
        else
            echo "   📋 No buckets found or access denied"
        fi
    fi
fi

# Test Authentication access
echo "   Testing Authentication access..."
if gcloud projects describe "$CLEAN_PROJECT_ID" &> /dev/null; then
    echo "   ✅ Authentication: Accessible"
else
    ERROR_OUTPUT=$(gcloud projects describe "$CLEAN_PROJECT_ID" 2>&1 || true)
    echo "   ⚠️  Authentication: $(echo "$ERROR_OUTPUT" | head -1)"
fi

# Test Functions access
echo "   Testing Functions access..."
if gcloud functions list --project="$CLEAN_PROJECT_ID" &> /dev/null; then
    echo "   ✅ Functions: Accessible"
else
    ERROR_OUTPUT=$(gcloud functions list --project="$CLEAN_PROJECT_ID" 2>&1 || true)
    echo "   ⚠️  Functions: $(echo "$ERROR_OUTPUT" | head -1)"
fi

echo ""
echo "🎉 Authentication setup complete!"
echo ""
echo "📋 Project Information:"
echo "   Project ID: $CLEAN_PROJECT_ID"
echo "   Project Name: $SELECTED_PROJECT_NAME"
echo "   Storage Bucket: $STORAGE_BUCKET"
echo ""
# Create/update .env file automatically
echo "📝 Creating .env file..."
# Clean the project ID and storage bucket of any extra spaces, color codes, and parenthetical text
CLEAN_PROJECT_ID=$(echo "$SELECTED_PROJECT_ID" | sed 's/\x1b\[[0-9;]*m//g' | sed 's/(current)//g' | sed 's/(.*)//g' | tr -d ' ' | tr -d '\t' | tr -d '\n' | tr -d '\r')
CLEAN_STORAGE_BUCKET=$(echo "$STORAGE_BUCKET" | sed 's/\x1b\[[0-9;]*m//g' | sed 's/(current)//g' | sed 's/(.*)//g' | tr -d ' ' | tr -d '\t' | tr -d '\n' | tr -d '\r')
cat > .env << EOF
FIREBASE_PROJECT_ID=$CLEAN_PROJECT_ID
FIREBASE_STORAGE_BUCKET=$CLEAN_STORAGE_BUCKET
BACKUP_DIRECTORY=./backups
EOF
echo "   ✅ .env file created/updated"

# Create .firebaserc file for Firebase CLI
echo "📝 Creating .firebaserc file..."
cat > .firebaserc << EOF
{
  "projects": {
    "default": "$CLEAN_PROJECT_ID"
  }
}
EOF
echo "   ✅ .firebaserc file created"

echo ""
echo "💡 Next steps:"
echo "   1. ✅ .env file automatically created with:"
echo "      FIREBASE_PROJECT_ID=$CLEAN_PROJECT_ID"
echo "      FIREBASE_STORAGE_BUCKET=$STORAGE_BUCKET"
echo "   2. Run the disaster recovery tool:"
echo "      npm run backup -- --metadata-only"
echo ""

# Export environment variables for current session
export FIREBASE_PROJECT_ID="$CLEAN_PROJECT_ID"
export FIREBASE_STORAGE_BUCKET="$STORAGE_BUCKET"

echo "🔧 Environment variables set for current session:"
echo "   FIREBASE_PROJECT_ID=$FIREBASE_PROJECT_ID"
echo "   FIREBASE_STORAGE_BUCKET=$FIREBASE_STORAGE_BUCKET"
echo ""

# Test the disaster recovery tool connection
echo "🧪 Testing disaster recovery tool connection..."
if node -e "
const FirebaseConfig = require('./src/config/FirebaseConfig');
const config = new FirebaseConfig();
config.initialize().then(() => {
  console.log('✅ Disaster recovery tool can connect to Firebase');
  process.exit(0);
}).catch(err => {
  console.log('❌ Disaster recovery tool connection failed:', err.message);
  process.exit(1);
});
" 2>/dev/null; then
    echo "✅ Disaster recovery tool connection successful!"
else
    echo "⚠️  Disaster recovery tool connection test failed"
    echo "   This might be normal if you're using --metadata-only mode"
fi

# Test infrastructure backup services
echo "🧪 Testing infrastructure backup services..."
echo "   Testing Secret Manager access..."
if gcloud secrets list --project="$CLEAN_PROJECT_ID" --limit=1 &> /dev/null; then
    echo "   ✅ Secret Manager: Accessible"
else
    ERROR_OUTPUT=$(gcloud secrets list --project="$CLEAN_PROJECT_ID" --limit=1 2>&1 || true)
    echo "   ⚠️  Secret Manager: $(echo "$ERROR_OUTPUT" | head -1)"
fi

echo "   Testing Compute Engine access..."
if gcloud compute backend-services list --project="$CLEAN_PROJECT_ID" --limit=1 &> /dev/null; then
    echo "   ✅ Compute Engine: Accessible"
else
    ERROR_OUTPUT=$(gcloud compute backend-services list --project="$CLEAN_PROJECT_ID" --limit=1 2>&1 || true)
    echo "   ⚠️  Compute Engine: $(echo "$ERROR_OUTPUT" | head -1)"
fi

echo "   Testing Cloud Storage access..."
if gcloud storage buckets list --project="$CLEAN_PROJECT_ID" --limit=1 &> /dev/null; then
    echo "   ✅ Cloud Storage (gcloud): Accessible"
else
    ERROR_OUTPUT=$(gcloud storage buckets list --project="$CLEAN_PROJECT_ID" --limit=1 2>&1 || true)
    echo "   ⚠️  Cloud Storage (gcloud): $(echo "$ERROR_OUTPUT" | head -1)"
fi

echo "   Testing gsutil access..."
if gsutil ls gs:// &> /dev/null; then
    echo "   ✅ Cloud Storage (gsutil): Accessible"
else
    ERROR_OUTPUT=$(gsutil ls gs:// 2>&1 || true)
    echo "   ⚠️  Cloud Storage (gsutil): $(echo "$ERROR_OUTPUT" | head -1)"
fi

echo "   Testing Cloud Functions access..."
if gcloud functions list --project="$CLEAN_PROJECT_ID" --limit=1 &> /dev/null; then
    echo "   ✅ Cloud Functions: Accessible"
else
    ERROR_OUTPUT=$(gcloud functions list --project="$CLEAN_PROJECT_ID" --limit=1 2>&1 || true)
    echo "   ⚠️  Cloud Functions: $(echo "$ERROR_OUTPUT" | head -1)"
fi

echo ""
echo "🚀 Ready to use the Firebase Disaster Recovery Tool!"