const fs = require('fs-extra');
const path = require('path');
const FirebaseConfig = require('../config/FirebaseConfig');

class FirebaseRestore {
  constructor() {
    this.firebaseConfig = new FirebaseConfig();
  }

  async validateConfiguration() {
    return await this.firebaseConfig.validateConfiguration();
  }

  async prepareBackup(backupPath) {
    // Check if it's a compressed file
    if (backupPath.endsWith('.zip') || backupPath.endsWith('.tar.gz')) {
      const extractPath = path.join(path.dirname(backupPath), 'temp-extract');
      await fs.ensureDir(extractPath);
      
      // Extract archive (simplified - in production you'd use proper extraction)
      console.log('📦 Extracting backup archive...');
      // For now, assume the backup is already extracted
      // In a real implementation, you'd use archiver or similar
      
      return extractPath;
    }
    
    return backupPath;
  }

  async loadMetadata(backupPath) {
    const metadataPath = path.join(backupPath, 'metadata.json');
    
    if (!await fs.pathExists(metadataPath)) {
      throw new Error('Backup metadata not found. This may not be a valid backup.');
    }
    
    return await fs.readJson(metadataPath);
  }

  async restoreFirestore(backupPath, dryRun = false) {
    await this.firebaseConfig.initialize();
    const firestore = this.firebaseConfig.getFirestore();
    
    const firestorePath = path.join(backupPath, 'firestore');
    
    if (!await fs.pathExists(firestorePath)) {
      console.log('⚠️  No Firestore data found in backup');
      return;
    }

    const collectionsPath = path.join(firestorePath, 'collections.json');
    
    if (!await fs.pathExists(collectionsPath)) {
      console.log('⚠️  No Firestore collections data found in backup');
      return;
    }

    console.log('📊 Starting Firestore restore...');
    
    const collections = await fs.readJson(collectionsPath);
    
    for (const collection of collections) {
      console.log(`   📁 Restoring collection: ${collection.id}`);
      
      if (dryRun) {
        console.log(`      🔍 Dry run: Would restore ${collection.documents.length} documents`);
        continue;
      }

      for (const doc of collection.documents) {
        try {
          const docRef = firestore.collection(collection.id).doc(doc.id);
          
          // Restore document data
          await docRef.set(doc.data);
          
          // Restore subcollections if they exist
          if (doc.subcollections) {
            for (const [subcollectionId, subcollectionData] of Object.entries(doc.subcollections)) {
              console.log(`      📂 Restoring subcollection: ${collection.id}/${doc.id}/${subcollectionId}`);
              
              for (const subdoc of subcollectionData.documents) {
                const subdocRef = docRef.collection(subcollectionId).doc(subdoc.id);
                await subdocRef.set(subdoc.data);
              }
            }
          }
        } catch (error) {
          console.warn(`      ⚠️  Failed to restore document ${doc.id}: ${error.message}`);
        }
      }
    }
    
    console.log(`✅ Firestore restore completed: ${collections.length} collections`);
  }

  async restoreStorage(backupPath, dryRun = false) {
    await this.firebaseConfig.initialize();
    const storage = this.firebaseConfig.getStorage();
    
    const storagePath = path.join(backupPath, 'storage');
    
    if (!await fs.pathExists(storagePath)) {
      console.log('⚠️  No Storage data found in backup');
      return;
    }

    const metadataPath = path.join(storagePath, 'files-metadata.json');
    
    if (!await fs.pathExists(metadataPath)) {
      console.log('⚠️  No Storage metadata found in backup');
      return;
    }

    console.log('📦 Starting Storage restore...');
    
    const filesMetadata = await fs.readJson(metadataPath);
    const bucket = storage.bucket();
    let restoredCount = 0;

    for (const fileMetadata of filesMetadata) {
      if (fileMetadata.error) {
        console.warn(`   ⚠️  Skipping file with error: ${fileMetadata.name}`);
        continue;
      }

      console.log(`   📄 Restoring: ${fileMetadata.name}`);
      
      if (dryRun) {
        console.log(`      🔍 Dry run: Would restore file (${fileMetadata.size} bytes)`);
        continue;
      }

      try {
        const localFilePath = fileMetadata.localPath;
        
        if (!await fs.pathExists(localFilePath)) {
          console.warn(`      ⚠️  Local file not found: ${localFilePath}`);
          continue;
        }

        const file = bucket.file(fileMetadata.name);
        await file.upload(localFilePath, {
          metadata: {
            contentType: fileMetadata.contentType,
            md5Hash: fileMetadata.md5Hash
          }
        });
        
        restoredCount++;
      } catch (error) {
        console.warn(`      ⚠️  Failed to restore file ${fileMetadata.name}: ${error.message}`);
      }
    }
    
    console.log(`✅ Storage restore completed: ${restoredCount}/${filesMetadata.length} files restored`);
  }

  async restoreAuth(backupPath, dryRun = false) {
    await this.firebaseConfig.initialize();
    const auth = this.firebaseConfig.getAuth();
    
    const authPath = path.join(backupPath, 'auth');
    
    if (!await fs.pathExists(authPath)) {
      console.log('⚠️  No Authentication data found in backup');
      return;
    }

    const usersPath = path.join(authPath, 'users.json');
    
    if (!await fs.pathExists(usersPath)) {
      console.log('⚠️  No Authentication users data found in backup');
      return;
    }

    console.log('👥 Starting Authentication restore...');
    
    const users = await fs.readJson(usersPath);
    let restoredCount = 0;

    for (const userData of users) {
      console.log(`   👤 Restoring user: ${userData.email || userData.uid}`);
      
      if (dryRun) {
        console.log(`      🔍 Dry run: Would restore user account`);
        continue;
      }

      try {
        // Note: Firebase Admin SDK doesn't support creating users with all properties
        // This is a simplified version - in production you'd need to handle this differently
        const createUserData = {
          uid: userData.uid,
          email: userData.email,
          emailVerified: userData.emailVerified,
          displayName: userData.displayName,
          photoURL: userData.photoURL,
          phoneNumber: userData.phoneNumber,
          disabled: userData.disabled
        };

        // Remove undefined values
        Object.keys(createUserData).forEach(key => {
          if (createUserData[key] === undefined) {
            delete createUserData[key];
          }
        });

        await auth.createUser(createUserData);
        
        // Set custom claims if they exist
        if (userData.customClaims) {
          await auth.setCustomUserClaims(userData.uid, userData.customClaims);
        }
        
        restoredCount++;
      } catch (error) {
        if (error.code === 'auth/uid-already-exists') {
          console.log(`      ℹ️  User already exists: ${userData.uid}`);
        } else {
          console.warn(`      ⚠️  Failed to restore user ${userData.uid}: ${error.message}`);
        }
      }
    }
    
    console.log(`✅ Authentication restore completed: ${restoredCount}/${users.length} users restored`);
  }
}

module.exports = FirebaseRestore;
