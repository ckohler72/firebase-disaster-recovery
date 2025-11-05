# Firebase Disaster Recovery Tool

A comprehensive Electron desktop application for backing up Firebase projects and Google Cloud infrastructure for disaster recovery purposes. Features both a modern GUI interface and CLI support.

## Features

### Desktop Application (Electron)
- **Modern GUI Interface**: Beautiful dark-themed desktop application with intuitive navigation
- **Authentication Setup Wizard**: Guided setup process with automatic tool detection and installation instructions
- **Project Management**: Create, edit, and manage multiple Firebase projects
- **Visual Backup Progress**: Real-time progress tracking with step-by-step status updates
- **Backup History**: View and manage all your backups with easy restore options
- **Scheduled Backups**: Configure automated backups with cron expressions
- **Authentication Management**: Monitor and refresh Google Cloud and Firebase authentication status

### Backup & Recovery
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
- **Metadata-Only Mode**: Collect configuration without downloading data

### CLI Support
- **Command-Line Interface**: Full CLI support for automation and scripting
- **Batch Operations**: Run backups and restores from command line
- **Integration Ready**: Easy to integrate into CI/CD pipelines

## Prerequisites

### Required Tools
- **Node.js**: 16.0.0 or higher
- **Google Cloud SDK (gcloud)**: Required for Google Cloud authentication
  - Installation: See [Installation Instructions](#installation-instructions) below
- **Firebase CLI**: Required for Firebase authentication
  - Installation: `npm install -g firebase-tools`
  - Or: `brew install firebase-cli` (macOS)

### Firebase Project Setup
- Firebase project with Admin SDK enabled
- Authentication method (choose one):
  - Google Cloud CLI authentication (recommended)
  - Firebase CLI authentication
  - Service account key file (`serviceAccountKey.json`)

## Installation

### 1. Clone or Download
```bash
git clone <repository-url>
cd Firebase-DR
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Installation Instructions for Required Tools

The application includes a setup wizard that will detect missing tools and provide installation instructions. However, you can also install them manually:

#### Google Cloud SDK (gcloud)

**macOS:**
```bash
# Using Homebrew (recommended)
brew install --cask google-cloud-sdk

# Or download from:
# https://cloud.google.com/sdk/docs/install
```

**Windows:**
- Download and run the installer from: https://cloud.google.com/sdk/docs/install-sdk#windows
- Or use Chocolatey: `choco install gcloudsdk`

**Linux:**
```bash
# Download and run the installation script
curl https://sdk.cloud.google.com | bash
exec -l $SHELL
```

**Verify installation:**
```bash
gcloud --version
```

#### Firebase CLI

**All Platforms:**
```bash
# Using npm (requires Node.js)
npm install -g firebase-tools

# Or using Homebrew (macOS)
brew install firebase-cli
```

**Verify installation:**
```bash
firebase --version
```

### 4. Run the Application

**Desktop Application:**
```bash
npm start
# or
npm run electron
```

**Development Mode:**
```bash
npm run dev
```

## First-Time Setup

When you first launch the application, you'll be guided through a setup wizard:

1. **Authentication Setup**: The setup wizard will check for required tools
   - If tools are missing, you'll see warnings with links to installation instructions
   - Click "View Installation Instructions" for detailed setup guides

2. **Google Cloud Authentication**:
   - Click "Authenticate Google Cloud"
   - This will open a browser window for OAuth authentication
   - If OAuth fails, it will fall back to gcloud CLI authentication

3. **Firebase Authentication**:
   - Click "Authenticate Firebase"
   - This will open a browser window for OAuth authentication
   - If OAuth fails, it will fall back to Firebase CLI authentication

4. **Complete Setup**: Once both authentications are successful, click "Complete Setup"

5. **Project Management**: After setup, you can:
   - Create new projects from the Projects page
   - Fetch projects automatically from Firebase/Google Cloud
   - Configure backup directories
   - Start backing up your projects

## Using the Desktop Application

### Project Management
- Navigate to the **Projects** page to manage your Firebase projects
- Click **Create Project** to add a new project
- Use **Fetch** to automatically import projects from Firebase/Google Cloud
- Select multiple projects to bulk import
- Set a project as current to use it for backups

### Backup Operations
1. Navigate to the **Backup** page
2. Select a project from the dropdown (or enter a Project ID manually)
3. Choose backup options:
   - Firestore Data
   - Storage Files
   - Authentication Users
   - Project Metadata
   - Infrastructure Config
   - Metadata Only (no data download)
4. Click **Start Backup**
5. Monitor progress in real-time with the progress bar and step indicators

### Restore Operations
1. Navigate to the **Restore** page
2. Enter the backup path or select from history
3. Choose **Dry Run** to preview without executing
4. Click **Start Restore**

### Scheduled Backups
1. Navigate to the **Scheduled** page
2. Click **Create Schedule**
3. Configure:
   - Schedule name
   - Project to backup
   - Cron expression (e.g., `0 2 * * *` for daily at 2 AM)
   - Backup options
   - Enable/disable schedule
4. Schedules run automatically in the background

### Backup History
- Navigate to the **History** page to view all backups
- Click **Restore** on any backup to restore from it

### Authentication Management
- Navigate to the **Auth** page to:
  - View current authentication status
  - Re-authenticate Google Cloud or Firebase
  - Export/import configuration
  - Access project management

## CLI Usage

The application also supports command-line usage for automation:

### Backup Operations
```bash
# Full backup (with data download)
npm run backup-cli

# Configuration documentation only (no data download)
npm run backup-cli -- --metadata-only

# Backup only specific services
node src/index.js backup --firestore-only
node src/index.js backup --storage-only
node src/index.js backup --auth-only
```

### Restore Operations
```bash
# Restore from backup
npm run restore-cli

# Dry run (preview without executing)
node src/index.js restore --dry-run

# Restore specific services only
node src/index.js restore --firestore-only
node src/index.js restore --storage-only
node src/index.js restore --auth-only
```

### Using auth.sh Script (Alternative CLI Setup)

For CLI-only usage without the Electron app:

```bash
# Run the authentication script
./auth.sh

# Or use the npm script
npm run auth
```

**What the script does:**
1. Checks Prerequisites: Verifies Google Cloud CLI and Firebase CLI are installed
2. Authenticates: Logs you into Google Cloud and sets up application default credentials
3. Lists Projects: Shows all Firebase projects you have access to
4. Interactive Selection: Lets you choose which project to work with
5. Tests Connections: Verifies access to Firestore, Storage, Auth, and Functions
6. Sets Environment: Automatically configures project settings
7. Validates Setup: Tests the disaster recovery tool connection

## Configuration

### Environment Variables (CLI Mode)

For CLI usage, create a `.env` file in the project root:

```env
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
BACKUP_DIRECTORY=./backups
```

### Desktop Application Configuration

The desktop application stores configuration in:
- **Database files**: `~/Library/Application Support/Firebase Disaster Recovery/databases/` (macOS)
- **Settings**: Electron store configuration
- **Projects**: Managed through the GUI

## Building the Application

### Development Build
```bash
npm run dev
```

### Production Build
```bash
# Build for current platform
npm run build

# Build for macOS
npm run build:mac

# Build for Windows
npm run build:win

# Build for Linux
npm run build:linux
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

## Security Considerations

- **Service Account Keys**: Never commit to version control (already in `.gitignore`)
- **Environment Variables**: Never commit `.env` files (already in `.gitignore`)
- **Database Files**: User data stored locally is not committed (already in `.gitignore`)
- **Security Rules**: Review and update for your environment
- **Authentication**: Reconfigure OAuth providers after restore
- **CORS Settings**: Update if using custom domains

## Dependencies

### Updated Dependencies (Security Fixes)
- **@seald-io/nedb** (v4.1.2): Secure replacement for nedb (fixes prototype pollution vulnerabilities)
- **Electron** (v35.7.5): Updated to fix ASAR integrity bypass vulnerability

### Key Dependencies
- `electron`: Desktop application framework
- `electron-store`: Settings storage
- `@seald-io/nedb`: Secure database for projects, backups, and schedules
- `firebase-admin`: Firebase SDK
- `node-cron`: Scheduled backups
- `express`: OAuth callback server

## Troubleshooting

### Tools Not Detected
- Make sure `gcloud` and `firebase` are in your PATH
- Restart the application after installing tools
- Check installation with: `gcloud --version` and `firebase --version`

### Authentication Issues
- Use the **Auth** page to check authentication status
- Click **Reauth** buttons to refresh authentication
- Check that you have proper permissions in Google Cloud Console

### Backup Failures
- Check that the selected project has proper permissions
- Verify authentication is still valid
- Check backup directory permissions

## Development

### Project Structure
```
Firebase-DR/
├── electron/          # Electron main process
│   ├── main.js       # Main process entry point
│   ├── preload.js    # Preload script (IPC bridge)
│   └── services/     # OAuth service
├── renderer/         # Renderer process (UI)
│   ├── index.html    # Main application UI
│   └── setup.html    # Setup wizard UI
├── src/              # CLI application code
│   ├── services/     # Backup/restore services
│   └── utils/        # Utility functions
└── package.json      # Dependencies and scripts
```

## License

MIT
