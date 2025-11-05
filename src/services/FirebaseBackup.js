const fs = require('fs-extra');
const path = require('path');
const FirebaseConfig = require('../config/FirebaseConfig');
const ProjectMetadataBackup = require('./ProjectMetadataBackup');
const InfrastructureBackup = require('./InfrastructureBackup');

class FirebaseBackup {
  constructor() {
    this.firebaseConfig = new FirebaseConfig();
    this.projectMetadataBackup = new ProjectMetadataBackup();
    this.infrastructureBackup = new InfrastructureBackup();
  }

  async validateConfiguration() {
    return await this.firebaseConfig.validateConfiguration();
  }

  async backupFirestore(backupPath, options = {}) {
    await this.firebaseConfig.initialize();
    
    const firestorePath = path.join(backupPath, 'firestore');
    await fs.ensureDir(firestorePath);

    console.log('📊 Starting Firestore configuration backup...');
    
    // Check if we should download actual data
    const downloadData = options.downloadData !== false; // Default to true for backward compatibility
    
    if (!downloadData) {
      console.log('   📋 Collecting Firestore configuration from environment...');
      
      // Collect actual Firestore configuration
      const firestoreConfig = {
        timestamp: new Date().toISOString(),
        projectId: process.env.FIREBASE_PROJECT_ID,
        collections: [],
        indexes: [],
        rules: null
      };

      try {
        // Try to get Firestore data using gcloud commands
        const { execSync } = require('child_process');
        
        // Get Firestore collections - extract from indexes since gcloud doesn't have a direct collections list command
        try {
          // We'll extract collection names from indexes after we get them
          firestoreConfig.collections = "Will be extracted from indexes";
        } catch (error) {
          firestoreConfig.collections = "Collections cannot be retrieved";
        }

        // Get Firestore rules using gcloud (rules are stored in Firebase, not directly accessible via gcloud)
        try {
          // Try Firebase CLI as fallback for rules
          const rulesOutput = execSync('firebase firestore:rules --project=' + process.env.FIREBASE_PROJECT_ID, { encoding: 'utf8' });
          firestoreConfig.rules = rulesOutput.trim();
        } catch (error) {
          firestoreConfig.rules = "Rules cannot be retrieved - check Firebase CLI authentication or Firebase Console";
        }

        // Get Firestore indexes using gcloud
        try {
          const indexesOutput = execSync('gcloud firestore indexes composite list --format="json"', { encoding: 'utf8' });
          const indexes = JSON.parse(indexesOutput);
          firestoreConfig.indexes = indexes;
          
          // Extract collection names from indexes
          const collectionNames = new Set();
          indexes.forEach(index => {
            // Extract collection name from index name path like: projects/.../collectionGroups/COLLECTION_NAME/indexes/...
            const match = index.name?.match(/collectionGroups\/([^\/]+)\/indexes/);
            if (match && match[1]) {
              collectionNames.add(match[1]);
            }
          });
          firestoreConfig.collections = Array.from(collectionNames).sort();
        } catch (error) {
          // Fallback to Firebase CLI for indexes
          try {
            const indexesOutput = execSync('firebase firestore:indexes --project=' + process.env.FIREBASE_PROJECT_ID, { encoding: 'utf8' });
            firestoreConfig.indexes = indexesOutput.trim();
            firestoreConfig.collections = "Collections extracted from Firebase CLI indexes";
          } catch (fallbackError) {
            firestoreConfig.indexes = "Indexes cannot be retrieved - check gcloud/Firebase CLI authentication";
            firestoreConfig.collections = "Collections cannot be retrieved";
          }
        }

        // Get Firestore database information
        try {
          const dbOutput = execSync('gcloud firestore databases list --format="json"', { encoding: 'utf8' });
          const databases = JSON.parse(dbOutput);
          firestoreConfig.databases = databases.map(db => ({
            name: db.name,
            type: db.type,
            location: db.location,
            state: db.state
          }));
        } catch (error) {
          firestoreConfig.databases = "Database information cannot be retrieved";
        }

      } catch (error) {
        console.log(`   ⚠️  Error collecting Firestore config: ${error.message}`);
        firestoreConfig.error = error.message;
      }

      await fs.writeFile(
        path.join(firestorePath, 'firestore-config.txt'),
        `# Firestore Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Databases
${Array.isArray(firestoreConfig.databases) ? 
  firestoreConfig.databases.map(db => 
    `- ${db.name} (${db.type}) - Location: ${db.location} - State: ${db.state}`
  ).join('\n') : firestoreConfig.databases}

## Collections
${Array.isArray(firestoreConfig.collections) ? 
  firestoreConfig.collections.length > 0 ? 
    firestoreConfig.collections.map(col => `- ${col}`).join('\n') : 
    'No collections found' : 
  firestoreConfig.collections}

## Security Rules
${firestoreConfig.rules || 'Unable to retrieve - check Firebase Console'}

## Indexes
${Array.isArray(firestoreConfig.indexes) ? 
  firestoreConfig.indexes.length > 0 ? 
    `Found ${firestoreConfig.indexes.length} composite indexes:\n${firestoreConfig.indexes.map(index => 
      `- Collection: ${index.collectionGroup} - Fields: ${index.fields?.map(f => f.fieldPath).join(', ') || 'N/A'}`
    ).join('\n')}` : 
    'No indexes found' : 
  firestoreConfig.indexes}

## Notes
- This configuration was collected from the live Firebase project
- Document counts are approximate
- Rules and indexes may need manual verification in Firebase Console
`
      );

      await fs.writeJson(path.join(firestorePath, 'firestore-config.json'), firestoreConfig, { spaces: 2 });
      console.log('✅ Firestore configuration collected');
      return;
    }

    // Original data download logic (when downloadData is true)
    if (!this.firebaseConfig.getFirestore()) {
      console.log('⚠️  Firestore not available - skipping data download');
      return;
    }

    const firestore = this.firebaseConfig.getFirestore();
    
    // Get all collections
    const collectionsSnapshot = await firestore.listCollections();
    const collections = [];

    for (const collection of collectionsSnapshot) {
      console.log(`   📁 Processing collection: ${collection.id}`);
      
      const collectionData = {
        id: collection.id,
        documents: []
      };

      // Get all documents in the collection
      const documentsSnapshot = await collection.get();
      
      for (const doc of documentsSnapshot.docs) {
        const docData = {
          id: doc.id,
          data: doc.data(),
          createTime: doc.createTime,
          updateTime: doc.updateTime
        };

        // Handle subcollections
        const subcollectionsSnapshot = await doc.ref.listCollections();
        if (subcollectionsSnapshot.length > 0) {
          docData.subcollections = {};
          
          for (const subcollection of subcollectionsSnapshot) {
            console.log(`      📂 Processing subcollection: ${collection.id}/${doc.id}/${subcollection.id}`);
            
            const subcollectionData = {
              id: subcollection.id,
              documents: []
            };

            const subdocsSnapshot = await subcollection.get();
            for (const subdoc of subdocsSnapshot.docs) {
              subcollectionData.documents.push({
                id: subdoc.id,
                data: subdoc.data(),
                createTime: subdoc.createTime,
                updateTime: subdoc.updateTime
              });
            }

            docData.subcollections[subcollection.id] = subcollectionData;
          }
        }

        collectionData.documents.push(docData);
      }

      collections.push(collectionData);
    }

    // Save collections data
    await fs.writeJson(path.join(firestorePath, 'collections.json'), collections, { spaces: 2 });
    
    console.log(`✅ Firestore backup completed: ${collections.length} collections`);
  }

  async backupStorage(backupPath, options = {}) {
    await this.firebaseConfig.initialize();
    
    const storagePath = path.join(backupPath, 'storage');
    await fs.ensureDir(storagePath);

    console.log('📦 Starting Storage configuration backup...');
    
    // Check if we should download actual data
    const downloadData = options.downloadData !== false; // Default to true for backward compatibility
    
    if (!downloadData) {
      console.log('   📋 Collecting Storage configuration from environment...');
      
      // Collect actual Storage configuration
      const storageConfig = {
        timestamp: new Date().toISOString(),
        projectId: process.env.FIREBASE_PROJECT_ID,
        bucketName: process.env.FIREBASE_STORAGE_BUCKET,
        files: [],
        totalFiles: 0,
        totalSize: 0
      };

      try {
        const storage = this.firebaseConfig.getStorage();
        const bucket = storage.bucket();
        const [files] = await bucket.getFiles();
        
        storageConfig.totalFiles = files.length;
        
        // Sample first 10 files to understand structure
        const sampleFiles = files.slice(0, 10);
        for (const file of sampleFiles) {
          const [metadata] = await file.getMetadata();
          storageConfig.files.push({
            name: file.name,
            size: metadata.size,
            contentType: metadata.contentType,
            timeCreated: metadata.timeCreated,
            updated: metadata.updated
          });
          storageConfig.totalSize += parseInt(metadata.size || 0);
        }

        // Get bucket metadata
        const [bucketMetadata] = await bucket.getMetadata();
        storageConfig.bucketMetadata = {
          location: bucketMetadata.location,
          storageClass: bucketMetadata.storageClass,
          lifecycle: bucketMetadata.lifecycle
        };

      } catch (error) {
        console.log(`   ⚠️  Error collecting Storage config: ${error.message}`);
        storageConfig.error = error.message;
      }

      await fs.writeFile(
        path.join(storagePath, 'storage-config.txt'),
        `# Firebase Storage Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Bucket Information
- Bucket Name: ${storageConfig.bucketName}
- Total Files: ${storageConfig.totalFiles}
- Total Size: ${(storageConfig.totalSize / 1024 / 1024).toFixed(2)} MB
- Location: ${storageConfig.bucketMetadata?.location || 'Unknown'}
- Storage Class: ${storageConfig.bucketMetadata?.storageClass || 'Unknown'}

## Sample Files (first 10)
${storageConfig.files.map(file => 
  `- ${file.name} (${(file.size / 1024).toFixed(2)} KB, ${file.contentType})`
).join('\n')}

## Security Rules
Rules cannot be retrieved via Admin SDK - check Firebase Console > Storage > Rules

## CORS Configuration
CORS settings cannot be retrieved via Admin SDK - check Firebase Console

## Notes
- This configuration was collected from the live Firebase project
- File counts and sizes are approximate
- Security rules and CORS settings need manual verification in Firebase Console
`
      );

      await fs.writeJson(path.join(storagePath, 'storage-config.json'), storageConfig, { spaces: 2 });
      console.log('✅ Storage configuration collected');
      return;
    }

    // Original data download logic (when downloadData is true)
    if (!this.firebaseConfig.getStorage()) {
      console.log('⚠️  Storage not available - skipping data download');
      return;
    }

    const storage = this.firebaseConfig.getStorage();
    const bucket = storage.bucket();
    const [files] = await bucket.getFiles();
    
    const filesMetadata = [];
    let downloadedCount = 0;

    for (const file of files) {
      try {
        console.log(`   📄 Downloading: ${file.name}`);
        
        const filePath = path.join(storagePath, 'files', file.name);
        await fs.ensureDir(path.dirname(filePath));
        
        await file.download({ destination: filePath });
        
        // Get file metadata
        const [metadata] = await file.getMetadata();
        filesMetadata.push({
          name: file.name,
          size: metadata.size,
          contentType: metadata.contentType,
          timeCreated: metadata.timeCreated,
          updated: metadata.updated,
          md5Hash: metadata.md5Hash,
          localPath: filePath
        });
        
        downloadedCount++;
      } catch (error) {
        console.warn(`   ⚠️  Failed to download ${file.name}: ${error.message}`);
        filesMetadata.push({
          name: file.name,
          error: error.message,
          size: 0
        });
      }
    }

    // Save files metadata
    await fs.writeJson(path.join(storagePath, 'files-metadata.json'), filesMetadata, { spaces: 2 });
    
    console.log(`✅ Storage backup completed: ${downloadedCount}/${files.length} files downloaded`);
  }

  async getCollectionCount(collection) {
    try {
      const snapshot = await collection.limit(1000).get();
      return snapshot.size;
    } catch (error) {
      return 'Unknown';
    }
  }

  async getFirestoreRules() {
    // Note: Firestore rules can't be retrieved via Admin SDK
    // This would need to be done via Firebase CLI or REST API
    return "Rules cannot be retrieved via Admin SDK - check Firebase Console";
  }

  async getFirestoreIndexes() {
    // Note: Indexes can't be retrieved via Admin SDK
    // This would need to be done via Firebase CLI or REST API
    return "Indexes cannot be retrieved via Admin SDK - check Firebase Console";
  }

  async backupAuth(backupPath, options = {}) {
    await this.firebaseConfig.initialize();
    
    const authPath = path.join(backupPath, 'auth');
    await fs.ensureDir(authPath);

    console.log('👥 Starting Authentication configuration backup...');
    
    // Check if we should download actual data
    const downloadData = options.downloadData !== false; // Default to true for backward compatibility
    
    if (!downloadData) {
      console.log('   📋 Collecting Authentication configuration from environment...');
      
      // Collect actual Authentication configuration using Firebase Admin SDK and gcloud
      const authConfig = {
        timestamp: new Date().toISOString(),
        projectId: process.env.FIREBASE_PROJECT_ID,
        providers: [],
        settings: {},
        userStats: {},
        iamPolicies: []
      };

      try {
        const auth = this.firebaseConfig.getAuth();
        const { execSync } = require('child_process');
        
        // Get authentication providers
        try {
          const providersOutput = execSync('gcloud auth list --format="json"', { encoding: 'utf8' });
          const providers = JSON.parse(providersOutput);
          authConfig.providers = providers.map(provider => ({
            account: provider.account,
            status: provider.status,
            type: provider.type
          }));
        } catch (error) {
          authConfig.providers = "Unable to retrieve authentication providers";
        }

        // Get user statistics (without downloading actual user data)
        try {
          const listUsersResult = await auth.listUsers(1); // Get just 1 user to check access
          authConfig.userStats = {
            totalUsers: "Access confirmed - use existing user data backups",
            lastSignIn: "Check Firebase Console for detailed statistics"
          };
        } catch (error) {
          authConfig.userStats = "Unable to access user data - check Firebase Admin SDK permissions";
        }

        // Get project configuration
        try {
          const projectOutput = execSync(`gcloud projects describe ${process.env.FIREBASE_PROJECT_ID} --format="json"`, { encoding: 'utf8' });
          const project = JSON.parse(projectOutput);
          authConfig.settings = {
            projectId: project.projectId,
            projectNumber: project.projectNumber,
            lifecycleState: project.lifecycleState,
            labels: project.labels || {}
          };
        } catch (error) {
          authConfig.settings = "Unable to retrieve project settings";
        }

        // Get IAM policies for authentication
        try {
          const iamOutput = execSync(`gcloud projects get-iam-policy ${process.env.FIREBASE_PROJECT_ID} --format="json"`, { encoding: 'utf8' });
          const iamPolicy = JSON.parse(iamOutput);
          authConfig.iamPolicies = iamPolicy.bindings?.filter(binding => 
            binding.role?.includes('firebase') || 
            binding.role?.includes('auth') ||
            binding.members?.some(member => member.includes('firebase'))
          ) || [];
        } catch (error) {
          authConfig.iamPolicies = "Unable to retrieve IAM policies";
        }

      } catch (error) {
        console.log(`   ⚠️  Error collecting Auth config: ${error.message}`);
        authConfig.error = error.message;
      }

      await fs.writeFile(
        path.join(authPath, 'auth-config.txt'),
        `# Firebase Authentication Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Project Information
${typeof authConfig.settings === 'string' ? authConfig.settings : 
  `- Project ID: ${authConfig.settings.projectId}
- Project Number: ${authConfig.settings.projectNumber}
- State: ${authConfig.settings.lifecycleState}`}

## Authentication Providers (${Array.isArray(authConfig.providers) ? authConfig.providers.length : 'N/A'})
${Array.isArray(authConfig.providers) ? 
  authConfig.providers.map(provider => 
    `- ${provider.account} (${provider.type}) - Status: ${provider.status}`
  ).join('\n') : authConfig.providers}

## User Statistics
${typeof authConfig.userStats === 'string' ? authConfig.userStats : 
  Object.entries(authConfig.userStats).map(([key, value]) => `- ${key}: ${value}`).join('\n')}

## Firebase IAM Policies (${Array.isArray(authConfig.iamPolicies) ? authConfig.iamPolicies.length : 'N/A'})
${Array.isArray(authConfig.iamPolicies) ? 
  authConfig.iamPolicies.map(policy => 
    `- Role: ${policy.role} - Members: ${policy.members?.join(', ') || 'None'}`
  ).join('\n') : authConfig.iamPolicies}

## Sign-in Providers Configuration
Document the enabled sign-in providers in Firebase Console:
- [ ] Email/Password
- [ ] Google
- [ ] Facebook
- [ ] Twitter
- [ ] GitHub
- [ ] Apple
- [ ] Microsoft
- [ ] Phone (SMS)
- [ ] Anonymous

## Authentication Settings
Document the following settings:
- [ ] Email verification required
- [ ] Password reset settings
- [ ] Account linking settings
- [ ] Multi-factor authentication
- [ ] Session management
- [ ] User blocking settings

## Custom Email Templates
Document any custom email templates:
# Example:
# Email verification: Custom template with branding
# Password reset: Custom template with branding
# Email change: Default template

## Security Policies
# Document security policies
# Example:
# Password strength: Minimum 8 characters, mixed case, numbers
# Account deletion: Soft delete with 30-day retention
# Multi-factor authentication: Optional for admin users

## Data Backup Notes
# Document where your Authentication data is backed up
# Example: "User accounts backed up daily to secure database"
`
      );

      await fs.writeJson(path.join(authPath, 'auth-config.json'), authConfig, { spaces: 2 });
      console.log('✅ Authentication configuration collected');
      return;
    }

    // Original data download logic (when downloadData is true)
    if (!this.firebaseConfig.getAuth()) {
      console.log('⚠️  Authentication not available - skipping data download');
      return;
    }

    const auth = this.firebaseConfig.getAuth();
    const users = [];
    let nextPageToken;

    do {
      const listUsersResult = await auth.listUsers(1000, nextPageToken);
      
      for (const userRecord of listUsersResult.users) {
        const userData = {
          uid: userRecord.uid,
          email: userRecord.email,
          emailVerified: userRecord.emailVerified,
          displayName: userRecord.displayName,
          photoURL: userRecord.photoURL,
          phoneNumber: userRecord.phoneNumber,
          disabled: userRecord.disabled,
          metadata: {
            creationTime: userRecord.metadata.creationTime,
            lastSignInTime: userRecord.metadata.lastSignInTime,
            lastRefreshTime: userRecord.metadata.lastRefreshTime
          },
          customClaims: userRecord.customClaims,
          providerData: userRecord.providerData.map(provider => ({
            uid: provider.uid,
            email: provider.email,
            displayName: provider.displayName,
            photoURL: provider.photoURL,
            providerId: provider.providerId
          }))
        };

        users.push(userData);
      }

      nextPageToken = listUsersResult.pageToken;
    } while (nextPageToken);

    // Save users data
    await fs.writeJson(path.join(authPath, 'users.json'), users, { spaces: 2 });
    
    console.log(`✅ Authentication backup completed: ${users.length} users`);
  }

  async backupProjectMetadata(backupPath) {
    await this.projectMetadataBackup.backupProjectMetadata(backupPath);
  }

  async backupInfrastructure(backupPath) {
    await this.infrastructureBackup.backupInfrastructure(backupPath);
  }
}

module.exports = FirebaseBackup;
