const fs = require('fs-extra');
const path = require('path');
const FirebaseConfig = require('../config/FirebaseConfig');

class ProjectMetadataBackup {
  constructor() {
    this.firebaseConfig = new FirebaseConfig();
  }

  async backupProjectMetadata(backupPath) {
    await this.firebaseConfig.initialize();
    
    const metadataPath = path.join(backupPath, 'project-metadata');
    await fs.ensureDir(metadataPath);

    console.log('📋 Starting comprehensive project metadata backup...');

    // Backup Firebase project configuration
    await this.backupFirebaseConfig(metadataPath);
    
    // Backup Firestore indexes and rules
    await this.backupFirestoreConfiguration(metadataPath);
    
    // Backup Storage rules
    await this.backupStorageConfiguration(metadataPath);
    
    // Backup Authentication configuration
    await this.backupAuthConfiguration(metadataPath);
    
    // Backup Firebase Functions (if accessible)
    await this.backupFirebaseFunctions(metadataPath);
    
    // Create project rebuild guide
    await this.createRebuildGuide(metadataPath);

    console.log('✅ Project metadata backup completed');
  }

  async backupFirebaseConfig(metadataPath) {
    const configPath = path.join(metadataPath, 'firebase-config');
    await fs.ensureDir(configPath);

    const projectConfig = {
      projectId: process.env.FIREBASE_PROJECT_ID,
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      timestamp: new Date().toISOString(),
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch
      }
    };

    // Try to get additional project info from Firebase Admin
    try {
      const app = this.firebaseConfig.getApp();
      projectConfig.firebaseApp = {
        name: app.name,
        options: {
          projectId: app.options.projectId,
          storageBucket: app.options.storageBucket
        }
      };
    } catch (error) {
      console.warn('   ⚠️  Could not retrieve Firebase app configuration');
    }

    await fs.writeJson(path.join(configPath, 'project-config.json'), projectConfig, { spaces: 2 });
    console.log('   📄 Firebase project configuration backed up');
  }

  async backupFirestoreConfiguration(metadataPath) {
    const firestorePath = path.join(metadataPath, 'firestore-config');
    await fs.ensureDir(firestorePath);

    const firestoreConfig = {
      timestamp: new Date().toISOString(),
      note: "Firestore indexes and rules need to be manually backed up from Firebase Console",
      instructions: {
        indexes: "Go to Firebase Console > Firestore > Indexes and export composite indexes",
        rules: "Go to Firebase Console > Firestore > Rules and copy the rules",
        securityRules: "Document your Firestore security rules in firestore-rules.txt"
      }
    };

    // Create placeholder files for manual backup
    await fs.writeFile(
      path.join(firestorePath, 'firestore-rules.txt'),
      `# Firestore Security Rules
# Copy your Firestore security rules from Firebase Console > Firestore > Rules
# and paste them here

rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Add your rules here
  }
}
`
    );

    await fs.writeFile(
      path.join(firestorePath, 'firestore-indexes.txt'),
      `# Firestore Indexes
# Document your composite indexes here
# Go to Firebase Console > Firestore > Indexes to see all indexes

# Example:
# Collection: users
# Fields: status (Ascending), createdAt (Descending)
# Collection: posts  
# Fields: authorId (Ascending), published (Ascending), createdAt (Descending)
`
    );

    await fs.writeJson(path.join(firestorePath, 'firestore-config.json'), firestoreConfig, { spaces: 2 });
    console.log('   📄 Firestore configuration templates created');
  }

  async backupStorageConfiguration(metadataPath) {
    const storagePath = path.join(metadataPath, 'storage-config');
    await fs.ensureDir(storagePath);

    const storageConfig = {
      bucket: process.env.FIREBASE_STORAGE_BUCKET,
      timestamp: new Date().toISOString(),
      note: "Storage rules need to be manually backed up from Firebase Console",
      instructions: {
        rules: "Go to Firebase Console > Storage > Rules and copy the rules",
        cors: "Document any CORS configuration if applicable"
      }
    };

    // Create placeholder for storage rules
    await fs.writeFile(
      path.join(storagePath, 'storage-rules.txt'),
      `# Firebase Storage Security Rules
# Copy your Storage security rules from Firebase Console > Storage > Rules
# and paste them here

rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      // Add your rules here
    }
  }
}
`
    );

    await fs.writeJson(path.join(storagePath, 'storage-config.json'), storageConfig, { spaces: 2 });
    console.log('   📄 Storage configuration templates created');
  }

  async backupAuthConfiguration(metadataPath) {
    const authPath = path.join(metadataPath, 'auth-config');
    await fs.ensureDir(authPath);

    const authConfig = {
      timestamp: new Date().toISOString(),
      note: "Authentication configuration needs to be manually documented",
      instructions: {
        providers: "Document enabled sign-in providers",
        settings: "Document authentication settings and policies",
        templates: "Document any custom email templates"
      }
    };

    // Create template for auth configuration
    await fs.writeFile(
      path.join(authPath, 'auth-providers.txt'),
      `# Authentication Providers Configuration
# Document your enabled sign-in providers from Firebase Console > Authentication > Sign-in method

## Enabled Providers:
- Email/Password: [Yes/No]
- Google: [Yes/No]
- Facebook: [Yes/No]
- Twitter: [Yes/No]
- GitHub: [Yes/No]
- Apple: [Yes/No]
- Microsoft: [Yes/No]
- Yahoo: [Yes/No]
- Phone: [Yes/No]

## Provider Settings:
# Document any specific settings for each provider
# Example: OAuth redirect URIs, API keys, etc.
`
    );

    await fs.writeFile(
      path.join(authPath, 'auth-settings.txt'),
      `# Authentication Settings
# Document your authentication settings from Firebase Console > Authentication > Settings

## User Management:
- Allow users to sign up: [Yes/No]
- Email verification required: [Yes/No]
- Password reset enabled: [Yes/No]

## Security:
- Password strength requirements: [Document requirements]
- Account lockout policy: [Document policy]
- Session timeout: [Document timeout settings]

## Templates:
- Email verification template: [Custom/Default]
- Password reset template: [Custom/Default]
- Email change template: [Custom/Default]
`
    );

    await fs.writeJson(path.join(authPath, 'auth-config.json'), authConfig, { spaces: 2 });
    console.log('   📄 Authentication configuration templates created');
  }

  async backupFirebaseFunctions(metadataPath) {
    const functionsPath = path.join(metadataPath, 'functions-config');
    await fs.ensureDir(functionsPath);

    const functionsConfig = {
      timestamp: new Date().toISOString(),
      note: "Firebase Functions need to be backed up from your local functions directory",
      instructions: {
        sourceCode: "Copy your functions source code to functions-source/ directory",
        packageJson: "Include functions/package.json",
        firebaseJson: "Include firebase.json configuration",
        environment: "Document any environment variables or secrets"
      }
    };

    // Create template for functions documentation
    await fs.writeFile(
      path.join(functionsPath, 'functions-setup.txt'),
      `# Firebase Functions Setup
# Document your Firebase Functions configuration

## Functions Directory Structure:
# Copy your entire functions/ directory to functions-source/

## Environment Variables:
# Document any environment variables used in your functions
# Example:
# FIREBASE_CONFIG_API_KEY=your-api-key
# CUSTOM_API_ENDPOINT=https://api.example.com

## Dependencies:
# Include your functions/package.json file

## Configuration:
# Include your firebase.json file
# Include any .env files (remove sensitive data)
`
    );

    await fs.writeJson(path.join(functionsPath, 'functions-config.json'), functionsConfig, { spaces: 2 });
    console.log('   📄 Functions configuration templates created');
  }

  async createRebuildGuide(metadataPath) {
    const rebuildGuide = `# Firebase Project Rebuild Guide

This guide contains everything needed to rebuild your Firebase project from scratch.

## Project Information
- **Project ID**: ${process.env.FIREBASE_PROJECT_ID}
- **Storage Bucket**: ${process.env.FIREBASE_STORAGE_BUCKET}
- **Backup Created**: ${new Date().toISOString()}

## Rebuild Steps

### 1. Create New Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Create a project"
3. Enter project name and configure settings
4. Enable Google Analytics (if needed)

### 2. Enable Required Services
1. **Firestore Database**: Enable Firestore in test mode initially
2. **Storage**: Enable Firebase Storage
3. **Authentication**: Enable Authentication
4. **Functions**: Enable Cloud Functions (if using)

### 3. Configure Authentication
1. Go to Authentication > Sign-in method
2. Enable required providers (see auth-config/auth-providers.txt)
3. Configure provider settings (see auth-config/auth-settings.txt)
4. Set up custom email templates if needed

### 4. Set Up Firestore
1. Go to Firestore Database
2. Import your data from firestore/collections.json
3. Set up security rules (see firestore-config/firestore-rules.txt)
4. Create composite indexes (see firestore-config/firestore-indexes.txt)

### 5. Configure Storage
1. Go to Storage
2. Upload files from storage/files/ directory
3. Set up security rules (see storage-config/storage-rules.txt)

### 6. Deploy Functions (if applicable)
1. Install Firebase CLI: \`npm install -g firebase-tools\`
2. Copy functions source code from functions-source/
3. Run \`firebase deploy --only functions\`

### 7. Update Application Configuration
1. Download new service account key
2. Update your application's Firebase configuration
3. Test all functionality

## Important Notes
- **Security Rules**: Must be manually configured in Firebase Console
- **Indexes**: Must be manually created in Firebase Console
- **Authentication Providers**: Must be manually configured
- **Environment Variables**: Update any hardcoded project IDs
- **CORS Settings**: Reconfigure if using custom domains

## Files Included in This Backup
- \`firestore/collections.json\`: Complete Firestore data
- \`storage/files/\`: All storage files
- \`auth/users.json\`: User accounts
- \`project-metadata/\`: Configuration templates and guides

## Support
For questions about rebuilding, refer to:
- [Firebase Documentation](https://firebase.google.com/docs)
- [Firebase Console](https://console.firebase.google.com/)
- Your original project documentation

---
*This rebuild guide was automatically generated by Firebase Disaster Recovery Tool*
`;

    await fs.writeFile(path.join(metadataPath, 'REBUILD_GUIDE.md'), rebuildGuide);
    console.log('   📖 Rebuild guide created');
  }
}

module.exports = ProjectMetadataBackup;
