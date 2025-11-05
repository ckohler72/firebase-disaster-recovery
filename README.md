# Firebase Disaster Recovery Tool

A comprehensive Node.js application for backing up Firebase projects including Firestore data, Storage files, and Authentication users for disaster recovery purposes.

## Features

- **Complete Firebase Backup**: Firestore data, Storage files, and Authentication users
- **Real Infrastructure Data Collection**: Live CDN, load balancers, DNS, SSL certificates, secrets from Google Cloud
- **Comprehensive Secrets Management**: Collects actual Secret Manager secrets (names, metadata, IAM policies)
- **Live Authentication Configuration**: Real Firebase Auth settings, IAM policies, and provider configurations
- **Complete Firestore Structure**: Extracts actual collections, indexes, and database configurations
- **Full Google Cloud Coverage**: 94+ APIs, service accounts, networks, compute instances, Cloud Functions, Cloud Run
- **Infrastructure as Code Templates**: Terraform, Docker, Kubernetes configurations
- **Disaster Recovery Package**: Everything needed to rebuild your entire stack remotely
- **Automated Restoration**: Scripts for automated project restoration
- **Compressed Archives**: Create compressed backup files for easy storage
- **CLI Interface**: Easy-to-use command-line interface
- **Metadata-Only Mode**: Collect configuration without downloading data

## Prerequisites

- Node.js 16.0.0 or higher
- Firebase project with Admin SDK enabled
- Authentication method (choose one):
  - `auth.sh` script for Google Cloud authentication (recommended)
  - Service account key file (`serviceAccountKey.json`)

## Installation

1. Clone or download this project
2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up authentication (choose one method):
   
   **Option A: Using auth.sh (Recommended)**
   - The `auth.sh` script is already included and handles everything automatically
   - Run: `./auth.sh` to authenticate and select your Firebase project
   - The script will:
     - Authenticate with Google Cloud
     - Show you a list of available Firebase projects
     - Let you select the project you want to work with
     - Test the connection to all Firebase services
     - Set up environment variables automatically
   
   **Option B: Using service account key**
   - Go to Firebase Console → Project Settings → Service Accounts
   - Generate a new private key
   - Save the JSON file as `serviceAccountKey.json` in the project root

## Authentication Setup

### Using auth.sh (Recommended)

The included `auth.sh` script provides an interactive setup process:

```bash
# Run the authentication script
./auth.sh

# Or use the npm script
npm run auth
```

**What the script does:**
1. **Checks Prerequisites**: Verifies Google Cloud CLI and Firebase CLI are installed
2. **Authenticates**: Logs you into Google Cloud and sets up application default credentials
3. **Lists Projects**: Shows all Firebase projects you have access to
4. **Interactive Selection**: Lets you choose which project to work with
5. **Tests Connections**: Verifies access to Firestore, Storage, Auth, and Functions
6. **Sets Environment**: Automatically configures project settings
7. **Validates Setup**: Tests the disaster recovery tool connection

**Example output:**
```
🔥 Firebase Disaster Recovery - Authentication Setup
==================================================

✅ Google Cloud CLI and Firebase CLI are installed

🔐 Authenticating with Google Cloud...
🔑 Setting up application default credentials...

📋 Fetching your Firebase projects...

Available Firebase projects:

1) My Production App (my-prod-app)
2) My Staging App (my-staging-app)
3) My Test Project (my-test-project)

Select a project (1-3): 1

✅ Selected project: My Production App (my-prod-app)

🔧 Setting project context...
🧪 Testing Firebase connection...
   ✅ Firestore: Accessible
   ✅ Storage: Accessible
   ✅ Authentication: Accessible
   ✅ Functions: Accessible

🎉 Authentication setup complete!

📋 Project Information:
   Project ID: my-prod-app
   Project Name: My Production App
   Storage Bucket: my-prod-app.appspot.com

💡 Next steps:
   1. Update your .env file with:
      FIREBASE_PROJECT_ID=my-prod-app
      FIREBASE_STORAGE_BUCKET=my-prod-app.appspot.com
   2. Run the disaster recovery tool:
      npm run backup -- --metadata-only

✅ Disaster recovery tool connection successful!
🚀 Ready to use the Firebase Disaster Recovery Tool!
```

## Configuration

Create a `.env` file in the project root:

```env
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
BACKUP_DIRECTORY=./backups
```

## Usage

### Quick Start - Create Rebuild Package
```bash
# Create comprehensive rebuild package (recommended)
npm run rebuild-package

# Create configuration-only rebuild package (no data download)
npm run rebuild-package -- --metadata-only

# Custom output directory
npm run rebuild-package -- --output ./my-rebuild-package
```

### Backup Operations
```bash
# Full backup (with data download)
npm run backup

# Configuration documentation only (no data download)
npm run backup -- --metadata-only

# Backup only specific services
node src/index.js backup --firestore-only
node src/index.js backup --storage-only
node src/index.js backup --auth-only

# Configuration only for specific services
node src/index.js backup --firestore-only --metadata-only
node src/index.js backup --storage-only --metadata-only

# Backup without compression
node src/index.js backup --no-compress
```

### Restore Operations
```bash
# Restore from backup
npm run restore

# Dry run (preview without executing)
node src/index.js restore --dry-run

# Restore specific services only
node src/index.js restore --firestore-only
node src/index.js restore --storage-only
node src/index.js restore --auth-only
```

### List Backups
```bash
# List all available backups
npm run list
```

## Backup Structure

### Standard Backup
```
backups/
├── firebase-backup-YYYY-MM-DD-HH-mm-ss/
│   ├── firestore/
│   │   ├── collections.json (actual data)
│   │   ├── firestore-config.json (real collections, indexes, databases)
│   │   └── firestore-config.txt (human-readable format)
│   ├── storage/
│   │   ├── files/ (actual files)
│   │   ├── files-metadata.json
│   │   ├── storage-config.json (real bucket metadata, file samples)
│   │   └── storage-config.txt
│   ├── auth/
│   │   ├── users.json (actual user data)
│   │   ├── auth-config.json (real Firebase Auth config, IAM policies)
│   │   └── auth-config.txt
│   ├── infrastructure/
│   │   ├── secrets/
│   │   │   ├── secrets-config.json (141+ actual secrets from Secret Manager)
│   │   │   └── secrets-config.txt
│   │   ├── cdn/
│   │   │   ├── cdn-config.json (real CDN backend services)
│   │   │   └── cdn-config.txt
│   │   ├── load-balancer/
│   │   │   ├── load-balancer-config.json (real URL maps, forwarding rules)
│   │   │   └── load-balancer-config.txt
│   │   ├── dns/
│   │   │   ├── dns-config.json (real DNS zones and records)
│   │   │   └── dns-config.txt
│   │   ├── ssl/
│   │   │   ├── ssl-config.json (real SSL certificates, expiration dates)
│   │   │   └── ssl-config.txt
│   │   └── cloud-provider/
│   │       ├── cloud-provider-config.json (94+ APIs, 18 service accounts, networks)
│   │       └── cloud-provider-config.txt
│   ├── project-metadata/
│   └── metadata.json
```

### Rebuild Package
```
rebuild-package/
├── rebuild-package-YYYY-MM-DD-HH-mm-ss/
│   ├── backup/                    # Complete Firebase backup
│   │   ├── firestore/            # Firestore data
│   │   ├── storage/              # Storage files
│   │   ├── auth/                 # Authentication users
│   │   ├── project-metadata/     # Firebase configuration
│   │   └── infrastructure/       # Complete infrastructure config
│   │       ├── secrets/          # Environment variables & API keys
│   │       ├── cdn/              # CDN configuration
│   │       ├── load-balancer/    # Load balancer config
│   │       ├── dns/              # DNS and domain config
│   │       ├── ssl/              # SSL/TLS certificates
│   │       ├── cloud-provider/   # Cloud provider config
│   │       ├── templates/        # Infrastructure as Code
│   │       └── documentation/    # Infrastructure guides
│   ├── documentation/            # Comprehensive guides
│   │   ├── COMPLETE_REBUILD_GUIDE.md
│   │   └── TECHNICAL_DOCUMENTATION.md
│   ├── scripts/                  # Automated deployment scripts
│   │   ├── restore-all.js
│   │   ├── setup.js
│   │   └── package.json
│   ├── env.example               # Environment template
│   └── metadata.json            # Package metadata
```

## Rebuild Package Features

The rebuild package (`npm run rebuild-package`) creates a comprehensive disaster recovery package that includes:

### 📦 Complete Backup
- All Firestore collections and documents with real structure (12+ collections, 107 indexes)
- All Storage files with metadata and bucket configuration
- All Authentication user accounts with real Firebase Auth settings
- **141+ actual secrets** from Google Cloud Secret Manager
- **Real infrastructure data**: CDN backend services, load balancer URL maps, DNS zones, SSL certificates
- **Complete Google Cloud coverage**: 94+ APIs, 18 service accounts, networks, subnets, Cloud Functions, Cloud Run
- Project configuration and metadata

### 📖 Documentation
- **Complete Rebuild Guide**: Step-by-step instructions for rebuilding your entire stack
- **Infrastructure Guide**: Detailed infrastructure rebuild procedures
- **Technical Documentation**: Data formats, API references, and technical details
- **Configuration Templates**: Ready-to-use templates for all services

### 🚀 Automated Scripts
- **Setup Script**: Validates environment and creates necessary files
- **Restore Script**: Automated restoration of all Firebase services
- **Infrastructure Scripts**: Templates for infrastructure deployment
- **Dry Run Mode**: Preview operations before executing

### 🔧 Configuration Templates
- Environment variable templates
- Security rules templates
- Authentication provider configuration guides
- Functions deployment instructions
- **Infrastructure as Code templates** (Terraform, Docker, Kubernetes)
- **CDN and load balancer configurations**
- **DNS and SSL certificate management**

## Remote Rebuild Process

1. **Create Rebuild Package**: `npm run rebuild-package`
2. **Transfer Package**: Copy the rebuild package to your new environment
3. **Set Up New Project**: Create new Firebase project
4. **Run Setup Script**: `node scripts/setup.js`
5. **Configure Environment**: Update `.env` with new project details
6. **Restore Data**: `node scripts/restore-all.js all`
7. **Verify**: Test all functionality

## Security Considerations

- **Service Account Keys**: Never commit to version control
- **Environment Variables**: Update all hardcoded project IDs
- **Security Rules**: Review and update for your environment
- **Authentication**: Reconfigure OAuth providers
- **CORS Settings**: Update if using custom domains

## License

MIT
