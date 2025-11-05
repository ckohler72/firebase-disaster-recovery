const admin = require('firebase-admin');
const fs = require('fs-extra');
const path = require('path');
const { execSync } = require('child_process');

class FirebaseConfig {
  constructor() {
    this.app = null;
    this.firestore = null;
    this.storage = null;
    this.auth = null;
    this.initialized = false;
  }

  async initialize(options = {}) {
    if (this.initialized) {
      return;
    }

    try {
      // Check if service account key exists first (most reliable)
      const serviceAccountPath = process.env.SERVICE_ACCOUNT_KEY_PATH || './serviceAccountKey.json';
      
      if (await fs.pathExists(serviceAccountPath)) {
        console.log('🔐 Using service account key for authentication...');
        
        const serviceAccount = await fs.readJson(serviceAccountPath);

        // Initialize Firebase Admin SDK with service account
        this.app = admin.initializeApp({
          credential: admin.credential.cert(serviceAccount),
          projectId: process.env.FIREBASE_PROJECT_ID,
          storageBucket: process.env.FIREBASE_STORAGE_BUCKET
        });
        
        console.log('✅ Authentication successful via service account key');
      } else {
        console.log('🔐 Using application default credentials...');
        
        // Initialize Firebase Admin SDK with application default credentials
        try {
          this.app = admin.initializeApp({
            projectId: process.env.FIREBASE_PROJECT_ID,
            storageBucket: process.env.FIREBASE_STORAGE_BUCKET
          });
          
          console.log('✅ Authentication successful via application default credentials');
        } catch (error) {
          if (error.message.includes('already exists')) {
            // App already exists, get the existing one
            this.app = admin.app();
            console.log('✅ Using existing Firebase app');
          } else {
            throw error;
          }
        }
      }

      this.firestore = admin.firestore();
      this.storage = admin.storage();
      this.auth = admin.auth();

      this.initialized = true;
      console.log('✅ Firebase Admin SDK initialized successfully');
    } catch (error) {
      console.error(`❌ Firebase initialization failed: ${error.message}`);
      console.log('');
      console.log('🔧 To fix this issue:');
      console.log('   1. Run: gcloud auth application-default login');
      console.log('   2. Or download a service account key from Firebase Console');
      console.log('   3. Then run the command again');
      console.log('');
      throw error;
    }
  }

  async validateConfiguration() {
    try {
      await this.initialize();

      // Validate project ID
      if (!process.env.FIREBASE_PROJECT_ID) {
        throw new Error('FIREBASE_PROJECT_ID environment variable is required');
      }

      // Test Firestore connection
      await this.firestore.collection('_test').limit(1).get();

      // Test Storage connection
      const bucket = this.storage.bucket();
      await bucket.exists();

      // Test Auth connection
      await this.auth.listUsers(1);

      return true;
    } catch (error) {
      console.error(`Configuration validation failed: ${error.message}`);
      console.log('');
      console.log('🔧 To fix this issue:');
      console.log('   1. Run: ./auth.sh');
      console.log('   2. This will set up all authentication credentials');
      console.log('   3. Then run the command again');
      console.log('');
      return false;
    }
  }

  getFirestore() {
    if (!this.initialized) {
      throw new Error('Firebase not initialized. Call initialize() first.');
    }
    return this.firestore;
  }

  getStorage() {
    if (!this.initialized) {
      throw new Error('Firebase not initialized. Call initialize() first.');
    }
    return this.storage;
  }

  getAuth() {
    if (!this.initialized) {
      throw new Error('Firebase not initialized. Call initialize() first.');
    }
    return this.auth;
  }

  getApp() {
    if (!this.initialized) {
      throw new Error('Firebase not initialized. Call initialize() first.');
    }
    return this.app;
  }
}

module.exports = FirebaseConfig;
