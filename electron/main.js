const { app, BrowserWindow, ipcMain, dialog, Notification } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const Datastore = require('@seald-io/nedb');
const Store = require('electron-store');
const OAuth2Service = require('./services/OAuth2Service');
const cron = require('node-cron');
const { execSync, spawn } = require('child_process');

// Initialize NeDB databases
const dbPath = path.join(app.getPath('userData'), 'databases');
fs.ensureDirSync(dbPath);

const configDb = new Datastore({
  filename: path.join(dbPath, 'config.db'),
  autoload: true
});

const backupsDb = new Datastore({
  filename: path.join(dbPath, 'backups.db'),
  autoload: true
});

const schedulesDb = new Datastore({
  filename: path.join(dbPath, 'schedules.db'),
  autoload: true
});

const projectsDb = new Datastore({
  filename: path.join(dbPath, 'projects.db'),
  autoload: true
});

// Initialize electron-store for simple settings
const store = new Store();

// Initialize OAuth service
const oauthService = new OAuth2Service();

// Scheduled backup jobs
let scheduledJobs = new Map();

let mainWindow;
let setupWindow;

function createMainWindow() {
  const iconPath = path.join(__dirname, '../fb.png');
  
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: iconPath,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#1a1a1a'
  });

  // Check if setup is complete
  const isSetupComplete = store.get('setupComplete', false);
  
  if (!isSetupComplete) {
    createSetupWindow();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createSetupWindow() {
  const iconPath = path.join(__dirname, '../fb.png');
  
  setupWindow = new BrowserWindow({
    width: 550,
    height: 700,
    modal: true,
    resizable: false,
    icon: iconPath,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#1a1a1a'
  });

  setupWindow.loadFile(path.join(__dirname, '../renderer/setup.html'));
  
  setupWindow.on('closed', () => {
    if (!store.get('setupComplete', false)) {
      app.quit();
    }
    setupWindow = null;
  });
}

// Load scheduled backups on app start
app.whenReady().then(() => {
  // Set app icon
  const iconPath = path.join(__dirname, '../fb.png');
  if (fs.existsSync(iconPath)) {
    app.dock?.setIcon(iconPath); // macOS dock icon
  }
  
  // Load enabled scheduled backups
  schedulesDb.find({ enabled: true }, (err, schedules) => {
    if (!err && schedules) {
      schedules.forEach(schedule => {
        startScheduledBackup(schedule);
      });
    }
  });
  
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handlers
ipcMain.handle('check-required-tools', async () => {
  const tools = {
    gcloud: { installed: false, error: null },
    firebase: { installed: false, error: null },
    node: { installed: false, version: null }
  };
  
  // Check gcloud
  try {
    execSync('gcloud --version', { stdio: 'ignore', timeout: 5000 });
    tools.gcloud.installed = true;
  } catch (error) {
    tools.gcloud.error = error.message;
  }
  
  // Check firebase CLI
  try {
    execSync('firebase --version', { stdio: 'ignore', timeout: 5000 });
    tools.firebase.installed = true;
  } catch (error) {
    tools.firebase.error = error.message;
  }
  
  // Check Node.js (should always be available since we're running in Node)
  try {
    const version = execSync('node --version', { encoding: 'utf8', timeout: 5000 }).trim();
    tools.node.installed = true;
    tools.node.version = version;
  } catch (error) {
    tools.node.error = error.message;
  }
  
  return tools;
});

ipcMain.handle('get-config', async () => {
  return new Promise((resolve, reject) => {
    configDb.findOne({ type: 'firebase-config' }, (err, doc) => {
      if (err) reject(err);
      else resolve(doc || null);
    });
  });
});

ipcMain.handle('save-config', async (event, config) => {
  // If config includes project info, save it as a project instead
  if (config.projectId) {
    // Save as project
    return new Promise((resolve, reject) => {
      projectsDb.insert({
        name: config.name || config.projectId,
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        backupDirectory: config.backupDirectory,
        createdAt: new Date(),
        updatedAt: new Date()
      }, (err, newDoc) => {
        if (err) reject(err);
        else {
          // Set as current project if first one
          projectsDb.count({}, (countErr, count) => {
            if (!countErr && count === 1) {
              store.set('currentProjectId', newDoc._id);
            }
            store.set('setupComplete', true);
            resolve({ success: true, project: newDoc });
          });
        }
      });
    });
  }
  
  // Legacy config save
  return new Promise((resolve, reject) => {
    configDb.update(
      { type: 'firebase-config' },
      { ...config, type: 'firebase-config', updatedAt: new Date() },
      { upsert: true },
      (err, numReplaced) => {
        if (err) reject(err);
        else {
          store.set('setupComplete', true);
          resolve({ success: true, numReplaced });
        }
      }
    );
  });
});

// Project Management IPC Handlers
ipcMain.handle('create-project', async (event, project) => {
  return new Promise((resolve, reject) => {
    projectsDb.insert({
      ...project,
      createdAt: new Date(),
      updatedAt: new Date()
    }, (err, newDoc) => {
      if (err) reject(err);
      else {
        // Set as current if no current project
        const currentId = store.get('currentProjectId');
        if (!currentId) {
          store.set('currentProjectId', newDoc._id);
        }
        resolve({ success: true, project: newDoc });
      }
    });
  });
});

ipcMain.handle('get-projects', async () => {
  return new Promise((resolve, reject) => {
    projectsDb.find({}).sort({ createdAt: -1 }).exec((err, docs) => {
      if (err) reject(err);
      else resolve(docs);
    });
  });
});

ipcMain.handle('get-project', async (event, projectId) => {
  return new Promise((resolve, reject) => {
    projectsDb.findOne({ _id: projectId }, (err, doc) => {
      if (err) reject(err);
      else resolve(doc);
    });
  });
});

ipcMain.handle('update-project', async (event, projectId, updates) => {
  return new Promise((resolve, reject) => {
    projectsDb.update(
      { _id: projectId },
      { $set: { ...updates, updatedAt: new Date() } },
      {},
      (err, numReplaced) => {
        if (err) reject(err);
        else resolve({ success: true, numReplaced });
      }
    );
  });
});

ipcMain.handle('delete-project', async (event, projectId) => {
  return new Promise((resolve, reject) => {
    projectsDb.remove({ _id: projectId }, {}, (err, numRemoved) => {
      if (err) reject(err);
      else {
        // If deleted project was current, clear it
        const currentId = store.get('currentProjectId');
        if (currentId === projectId) {
          store.delete('currentProjectId');
        }
        resolve({ success: true, numRemoved });
      }
    });
  });
});

ipcMain.handle('set-current-project', async (event, projectId) => {
  store.set('currentProjectId', projectId);
  return { success: true };
});

ipcMain.handle('get-current-project', async () => {
  const currentId = store.get('currentProjectId');
  if (!currentId) {
    // Try to get first project
    return new Promise((resolve, reject) => {
      projectsDb.findOne({}, (err, doc) => {
        if (err) reject(err);
        else {
          if (doc) {
            store.set('currentProjectId', doc._id);
            resolve(doc);
          } else {
            resolve(null);
          }
        }
      });
    });
  }
  
  return new Promise((resolve, reject) => {
    projectsDb.findOne({ _id: currentId }, (err, doc) => {
      if (err) reject(err);
      else resolve(doc);
    });
  });
});

ipcMain.handle('complete-setup', async () => {
  store.set('setupComplete', true);
  if (setupWindow) {
    setupWindow.close();
  }
  if (mainWindow) {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
  return { success: true };
});

ipcMain.handle('get-backups', async () => {
  return new Promise((resolve, reject) => {
    backupsDb.find({}).sort({ createdAt: -1 }).exec((err, docs) => {
      if (err) reject(err);
      else resolve(docs);
    });
  });
});

ipcMain.handle('save-backup-metadata', async (event, metadata) => {
  return new Promise((resolve, reject) => {
    backupsDb.insert({
      ...metadata,
      createdAt: new Date()
    }, (err, newDoc) => {
      if (err) reject(err);
      else resolve(newDoc);
    });
  });
});

ipcMain.handle('select-backup-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  
  if (!result.canceled) {
    store.set('backupDirectory', result.filePaths[0]);
    return result.filePaths[0];
  }
  return null;
});

ipcMain.handle('get-backup-directory', async () => {
  return store.get('backupDirectory', path.join(app.getPath('documents'), 'firebase-backups'));
});

ipcMain.handle('run-backup', async (event, options) => {
  // Import and run backup service
  const FirebaseBackup = require('../src/services/FirebaseBackup');
  const BackupManager = require('../src/utils/BackupManager');
  
  // Get project (either from options or current project)
  let project;
  if (options.projectId) {
    project = await new Promise((resolve, reject) => {
      projectsDb.findOne({ projectId: options.projectId }, (err, doc) => {
        if (err) reject(err);
        else resolve(doc);
      });
    });
  } else {
    project = await new Promise((resolve, reject) => {
      const currentId = store.get('currentProjectId');
      if (currentId) {
        projectsDb.findOne({ _id: currentId }, (err, doc) => {
          if (err) reject(err);
          else resolve(doc);
        });
      } else {
        resolve(null);
      }
    });
  }
  
  if (!project) {
    return { success: false, error: 'No project selected. Please select a project first.' };
  }
  
  const backupManager = new BackupManager(options.directory || project.backupDirectory || store.get('backupDirectory'));
  const firebaseBackup = new FirebaseBackup();
  
  try {
    const backupId = backupManager.generateBackupId();
    const backupPath = path.join(options.directory || project.backupDirectory || store.get('backupDirectory'), backupId);
    
    await fs.ensureDir(backupPath);
    
    // Set environment variables for Firebase services
    process.env.FIREBASE_PROJECT_ID = project.projectId;
    process.env.FIREBASE_STORAGE_BUCKET = project.storageBucket || `${project.projectId}.appspot.com`;
    
    // Send progress updates
    const sendProgress = (stage, message) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('backup-progress', { stage, message });
      }
    };
    
    sendProgress('firestore', 'Starting Firestore backup...');
    if (options.options.includes('firestore')) {
      await firebaseBackup.backupFirestore(backupPath, { downloadData: !options.metadataOnly });
      sendProgress('firestore', 'Firestore backup completed');
    }
    
    sendProgress('storage', 'Starting Storage backup...');
    if (options.options.includes('storage')) {
      await firebaseBackup.backupStorage(backupPath, { downloadData: !options.metadataOnly });
      sendProgress('storage', 'Storage backup completed');
    }
    
    sendProgress('auth', 'Starting Auth backup...');
    if (options.options.includes('auth')) {
      await firebaseBackup.backupAuth(backupPath, { downloadData: !options.metadataOnly });
      sendProgress('auth', 'Auth backup completed');
    }
    
    sendProgress('metadata', 'Starting Project Metadata backup...');
    if (options.options.includes('metadata')) {
      await firebaseBackup.backupProjectMetadata(backupPath);
      sendProgress('metadata', 'Project Metadata backup completed');
    }
    
    sendProgress('infrastructure', 'Starting Infrastructure backup...');
    if (options.options.includes('infrastructure')) {
      await firebaseBackup.backupInfrastructure(backupPath);
      sendProgress('infrastructure', 'Infrastructure backup completed');
    }
    
    // Save metadata to database
    const metadata = {
      backupId,
      timestamp: new Date().toISOString(),
      projectId: project.projectId,
      projectName: project.name,
      projectDbId: project._id,
      path: backupPath,
      options: {
        firestore: options.options.includes('firestore'),
        storage: options.options.includes('storage'),
        auth: options.options.includes('auth'),
        metadata: options.options.includes('metadata'),
        infrastructure: options.options.includes('infrastructure')
      }
    };
    
    await new Promise((resolve, reject) => {
      backupsDb.insert(metadata, (err, doc) => {
        if (err) reject(err);
        else resolve(doc);
      });
    });
    
    sendProgress('complete', 'Backup completed successfully!');
    
    // Show notification
    if (Notification.isSupported()) {
      new Notification({
        title: 'Backup Completed',
        body: `Backup ${backupId} completed successfully!`,
        icon: path.join(__dirname, '../fb.png')
      }).show();
    }
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backup-complete', { backupId, backupPath });
    }
    
    return { success: true, backupId, backupPath };
  } catch (error) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backup-error', { error: error.message });
    }
    
    // Show error notification
    if (Notification.isSupported()) {
      new Notification({
        title: 'Backup Failed',
        body: `Backup failed: ${error.message}`,
        icon: path.join(__dirname, '../fb.png')
      }).show();
    }
    
    return { success: false, error: error.message };
  }
});

ipcMain.handle('run-restore', async (event, options) => {
  const FirebaseRestore = require('../src/services/FirebaseRestore');
  const firebaseRestore = new FirebaseRestore();
  
  try {
    // Get project (either from options or current project)
    let project;
    if (options.projectId) {
      project = await new Promise((resolve, reject) => {
        projectsDb.findOne({ projectId: options.projectId }, (err, doc) => {
          if (err) reject(err);
          else resolve(doc);
        });
      });
    } else {
      project = await new Promise((resolve, reject) => {
        const currentId = store.get('currentProjectId');
        if (currentId) {
          projectsDb.findOne({ _id: currentId }, (err, doc) => {
            if (err) reject(err);
            else resolve(doc);
          });
        } else {
          resolve(null);
        }
      });
    }
    
    if (!project) {
      return { success: false, error: 'No project selected. Please select a project first.' };
    }
    
    // Send progress updates
    const sendProgress = (stage, message) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('restore-progress', { stage, message });
      }
    };
    
    sendProgress('preparing', 'Preparing backup...');
    const backupPath = await firebaseRestore.prepareBackup(options.backupPath);
    const metadata = await firebaseRestore.loadMetadata(backupPath);
    
    if (options.dryRun) {
      sendProgress('complete', 'Dry run completed successfully!');
      return { success: true, dryRun: true, metadata };
    }
    
    // Set environment variables
    process.env.FIREBASE_PROJECT_ID = project.projectId;
    process.env.FIREBASE_STORAGE_BUCKET = project.storageBucket || `${project.projectId}.appspot.com`;
    
    // Restore services
    if (metadata.options.firestore) {
      sendProgress('firestore', 'Restoring Firestore data...');
      await firebaseRestore.restoreFirestore(backupPath, false);
      sendProgress('firestore', 'Firestore restore completed');
    }
    
    if (metadata.options.storage) {
      sendProgress('storage', 'Restoring Storage files...');
      await firebaseRestore.restoreStorage(backupPath, false);
      sendProgress('storage', 'Storage restore completed');
    }
    
    if (metadata.options.auth) {
      sendProgress('auth', 'Restoring Authentication users...');
      await firebaseRestore.restoreAuth(backupPath, false);
      sendProgress('auth', 'Auth restore completed');
    }
    
    sendProgress('complete', 'Restore completed successfully!');
    
    // Show notification
    if (Notification.isSupported()) {
      new Notification({
        title: 'Restore Completed',
        body: `Restore completed successfully!`,
        icon: path.join(__dirname, '../fb.png')
      }).show();
    }
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('restore-complete', { metadata });
    }
    
    return { success: true, metadata };
  } catch (error) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('restore-error', { error: error.message });
    }
    
    // Show error notification
    if (Notification.isSupported()) {
      new Notification({
        title: 'Restore Failed',
        body: `Restore failed: ${error.message}`,
        icon: path.join(__dirname, '../fb.png')
      }).show();
    }
    
    return { success: false, error: error.message };
  }
});

ipcMain.handle('authenticate-google', async () => {
  try {
    // Try OAuth2 flow first (with timeout)
    const oauthPromise = oauthService.authenticateGoogle();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('OAuth authentication timed out')), 300000); // 5 minute timeout
    });
    
    const result = await Promise.race([oauthPromise, timeoutPromise]);
    
    // Store tokens securely
    if (result.success && result.tokens) {
      await new Promise((resolve, reject) => {
        configDb.update(
          { type: 'google-oauth-tokens' },
          { 
            type: 'google-oauth-tokens',
            tokens: result.tokens,
            updatedAt: new Date()
          },
          { upsert: true },
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });
      
      // Show success notification
      if (Notification.isSupported()) {
        new Notification({
          title: 'Google Cloud Authentication',
          body: 'Successfully authenticated with Google Cloud!',
          icon: path.join(__dirname, '../fb.png')
        }).show();
      }
    }
    
    return result;
  } catch (error) {
    // If OAuth2 fails, try using gcloud CLI as fallback
    console.log('OAuth2 failed, trying gcloud CLI fallback...', error.message);
    
    // Check if we're in development or production
    const isProduction = process.env.NODE_ENV === 'production' || !process.env.ELECTRON_IS_DEV;
    
    try {
      // Check if gcloud is installed
      try {
        execSync('gcloud --version', { stdio: 'ignore', timeout: 5000 });
      } catch (e) {
        const errorMsg = isProduction 
          ? 'OAuth authentication is not available in production builds. Please use gcloud CLI: run "gcloud auth login" in Terminal.'
          : 'gcloud CLI not found. Please install Google Cloud SDK or use OAuth2 authentication.';
        throw new Error(errorMsg);
      }
      
      // Run gcloud auth login
      return new Promise((resolve, reject) => {
        // Open gcloud auth login in browser
        const gcloudProcess = spawn('gcloud', ['auth', 'login', '--brief'], {
          stdio: 'inherit',
          shell: true
        });
        
        gcloudProcess.on('close', (code) => {
          if (code === 0) {
            // Also set up application default credentials
            const adcProcess = spawn('gcloud', ['auth', 'application-default', 'login'], {
              stdio: 'inherit',
              shell: true
            });
            
            adcProcess.on('close', (adcCode) => {
              if (adcCode === 0 || adcCode === null) {
                if (Notification.isSupported()) {
                  new Notification({
                    title: 'Google Cloud Authentication',
                    body: 'Successfully authenticated with Google Cloud via gcloud CLI!',
                    icon: path.join(__dirname, '../fb.png')
                  }).show();
                }
                resolve({ success: true, method: 'gcloud-cli' });
              } else {
                resolve({ success: true, method: 'gcloud-cli', warning: 'Application default credentials not set up' });
              }
            });
          } else {
            reject(new Error(`gcloud authentication failed with code ${code}`));
          }
        });
        
        gcloudProcess.on('error', (err) => {
          reject(new Error(`Failed to run gcloud: ${err.message}`));
        });
      });
    } catch (fallbackError) {
      // Return the original OAuth2 error with fallback info
      return { 
        success: false, 
        error: error.message,
        fallbackError: fallbackError.message,
        suggestion: isProduction 
          ? 'In production builds, use CLI authentication: Open Terminal and run "gcloud auth login" and "gcloud auth application-default login"'
          : 'Please run ./auth.sh in the terminal to set up authentication, or configure OAuth2 credentials.'
      };
    }
  }
});

ipcMain.handle('get-current-user', async () => {
  try {
    // Helper function to strip ANSI color codes and clean text
    const stripAnsiCodes = (str) => {
      if (!str) return str;
      // Remove ANSI escape codes (e.g., \x1b[39m, \x1b[90m)
      let cleaned = str.replace(/\x1b\[[0-9;]*m/g, '');
      // Remove "(current)" text
      cleaned = cleaned.replace(/\(current\)/gi, '');
      // Remove any other parenthetical text that might be status indicators
      cleaned = cleaned.replace(/\s*\([^)]*\)/g, '');
      // Remove extra whitespace
      return cleaned.trim();
    };
    
    const userInfo = {
      google: null,
      firebase: null,
      googleStatus: 'unknown',
      firebaseStatus: 'unknown'
    };
    
    // Get Google Cloud user
    try {
      const account = execSync('gcloud config get-value account', { encoding: 'utf8', timeout: 5000 }).trim();
      const cleanAccount = stripAnsiCodes(account);
      if (cleanAccount && cleanAccount !== '(unset)') {
        userInfo.google = cleanAccount;
        
        // Check if token is valid by trying a simple command
        try {
          execSync('gcloud projects list --limit=1', { encoding: 'utf8', timeout: 10000, stdio: 'ignore' });
          userInfo.googleStatus = 'authenticated';
        } catch (e) {
          userInfo.googleStatus = 'expired';
        }
      } else {
        userInfo.googleStatus = 'not_authenticated';
      }
    } catch (error) {
      userInfo.googleStatus = 'error';
      userInfo.googleError = error.message;
    }
    
    // Get Firebase user
    try {
      const firebaseOutput = execSync('firebase login:list', { encoding: 'utf8', timeout: 10000 });
      const lines = firebaseOutput.split('\n');
      
      // Parse Firebase login list - multiple formats possible:
      // Format 1: "Logged in as email@domain.com"
      // Format 2: "* email@domain.com (hash)"
      // Format 3: Multiple accounts listed
      for (const line of lines) {
        // Check for "Logged in as" format
        const loggedInMatch = line.match(/Logged in as\s+(.+)/i);
        if (loggedInMatch) {
          userInfo.firebase = stripAnsiCodes(loggedInMatch[1]);
          userInfo.firebaseStatus = 'authenticated';
          break;
        }
        
        // Check for "* email (hash)" format
        const starMatch = line.match(/^\*\s+(.+?)\s+\(/);
        if (starMatch) {
          userInfo.firebase = stripAnsiCodes(starMatch[1]);
          userInfo.firebaseStatus = 'authenticated';
          break;
        }
        
        // Check for "No authorized accounts found"
        if (line.includes('No authorized accounts found') || line.includes('not logged in')) {
          userInfo.firebaseStatus = 'not_authenticated';
          break;
        }
      }
      
      // If no match found, try to verify with a test command
      if (!userInfo.firebase) {
        try {
          execSync('firebase projects:list --limit=1', { encoding: 'utf8', timeout: 10000, stdio: 'ignore' });
          // If command succeeds, user is authenticated but we couldn't parse the email
          // Try to extract email from the output or use a generic message
          userInfo.firebaseStatus = 'authenticated';
          userInfo.firebase = 'Authenticated (email not detected)';
        } catch (e) {
          // If test command fails, check if it's an auth error
          if (e.message && (e.message.includes('authentication') || e.message.includes('login') || e.message.includes('unauthorized'))) {
            userInfo.firebaseStatus = 'not_authenticated';
          } else {
            // Other error - might still be authenticated but can't verify
            userInfo.firebaseStatus = 'unknown';
            userInfo.firebaseError = e.message;
          }
        }
      }
    } catch (error) {
      // If firebase login:list itself fails, try to verify with projects:list
      try {
        execSync('firebase projects:list --limit=1', { encoding: 'utf8', timeout: 10000, stdio: 'ignore' });
        userInfo.firebaseStatus = 'authenticated';
        userInfo.firebase = 'Authenticated (could not get email)';
      } catch (verifyError) {
        userInfo.firebaseStatus = 'error';
        userInfo.firebaseError = error.message;
      }
    }
    
    return { success: true, userInfo };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('reauth-google', async () => {
  try {
    return new Promise((resolve, reject) => {
      const gcloudProcess = spawn('gcloud', ['auth', 'login', '--reauth'], {
        stdio: 'inherit',
        shell: true
      });
      
      gcloudProcess.on('close', (code) => {
        if (code === 0 || code === null) {
          // Also refresh application default credentials
          const adcProcess = spawn('gcloud', ['auth', 'application-default', 'login'], {
            stdio: 'inherit',
            shell: true
          });
          
          adcProcess.on('close', (adcCode) => {
            if (Notification.isSupported()) {
              new Notification({
                title: 'Google Cloud Re-authentication',
                body: 'Successfully re-authenticated with Google Cloud!',
                icon: path.join(__dirname, '../fb.png')
              }).show();
            }
            resolve({ success: true, warning: adcCode !== 0 ? 'Application default credentials may need refreshing' : null });
          });
        } else {
          reject(new Error(`gcloud re-authentication failed with code ${code}`));
        }
      });
      
      gcloudProcess.on('error', (err) => {
        reject(new Error(`Failed to run gcloud: ${err.message}`));
      });
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('reauth-firebase', async () => {
  try {
    return new Promise((resolve, reject) => {
      const firebaseProcess = spawn('firebase', ['login', '--reauth'], {
        stdio: 'inherit',
        shell: true
      });
      
      firebaseProcess.on('close', (code) => {
        if (code === 0 || code === null) {
          if (Notification.isSupported()) {
            new Notification({
              title: 'Firebase Re-authentication',
              body: 'Successfully re-authenticated with Firebase!',
              icon: path.join(__dirname, '../fb.png')
            }).show();
          }
          resolve({ success: true });
        } else {
          reject(new Error(`firebase re-authentication failed with code ${code}`));
        }
      });
      
      firebaseProcess.on('error', (err) => {
        reject(new Error(`Failed to run firebase: ${err.message}`));
      });
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('fetch-firebase-projects', async () => {
  try {
    // Helper function to strip ANSI color codes and clean project names
    const stripAnsiCodes = (str) => {
      if (!str) return str;
      // Remove ANSI escape codes (e.g., \x1b[39m, \x1b[90m)
      let cleaned = str.replace(/\x1b\[[0-9;]*m/g, '');
      // Remove "(current)" text
      cleaned = cleaned.replace(/\(current\)/gi, '');
      // Remove any other parenthetical text that might be status indicators
      cleaned = cleaned.replace(/\s*\([^)]*\)/g, '');
      // Remove extra whitespace
      return cleaned.trim();
    };
    
    // Try Firebase CLI first
    try {
      const output = execSync('firebase projects:list', { encoding: 'utf8', timeout: 30000 });
      const projects = [];
      
      // Parse Firebase CLI output (table format)
      const lines = output.split('\n');
      for (const line of lines) {
        // Check if line contains project data (has pipe separators)
        if (line.includes('│') && !line.includes('Project Display Name') && !line.includes('─')) {
          const parts = line.split('│').map(p => stripAnsiCodes(p)).filter(p => p);
          if (parts.length >= 3) {
            const projectId = stripAnsiCodes(parts[2]);
            const projectName = stripAnsiCodes(parts[1]) || projectId;
            
            if (projectId && projectId !== 'Project ID') {
              projects.push({
                projectId: projectId.trim(),
                name: projectName.trim() || projectId.trim(),
                storageBucket: `${projectId.trim()}.appspot.com`
              });
            }
          }
        }
      }
      
      if (projects.length > 0) {
        return { success: true, projects, method: 'firebase-cli' };
      }
    } catch (firebaseError) {
      console.log('Firebase CLI failed, trying gcloud...', firebaseError.message);
    }
    
    // Fallback to gcloud
    try {
      const output = execSync('gcloud projects list --format="value(projectId,name)" --filter="lifecycleState:ACTIVE"', { 
        encoding: 'utf8', 
        timeout: 30000 
      });
      
      const projects = [];
      const lines = output.split('\n').filter(line => line.trim());
      
      for (const line of lines) {
        const parts = line.split('\t');
        const projectId = stripAnsiCodes(parts[0]);
        const projectName = stripAnsiCodes(parts[1]) || projectId;
        
        if (projectId) {
          projects.push({
            projectId: projectId.trim(),
            name: projectName.trim() || projectId.trim(),
            storageBucket: `${projectId.trim()}.appspot.com`
          });
        }
      }
      
      if (projects.length > 0) {
        return { success: true, projects, method: 'gcloud-cli' };
      }
    } catch (gcloudError) {
      console.log('gcloud CLI failed:', gcloudError.message);
      return { 
        success: false, 
        error: 'Failed to fetch projects. Please ensure you are authenticated.',
        details: gcloudError.message
      };
    }
    
    return { success: false, error: 'No projects found' };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('authenticate-firebase', async () => {
  try {
    // Try OAuth2 flow first (with timeout)
    const oauthPromise = oauthService.authenticateFirebase();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('OAuth authentication timed out')), 300000); // 5 minute timeout
    });
    
    const result = await Promise.race([oauthPromise, timeoutPromise]);
    
    // Store tokens securely
    if (result.success && result.tokens) {
      await new Promise((resolve, reject) => {
        configDb.update(
          { type: 'firebase-oauth-tokens' },
          { 
            type: 'firebase-oauth-tokens',
            tokens: result.tokens,
            updatedAt: new Date()
          },
          { upsert: true },
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });
      
      // Show success notification
      if (Notification.isSupported()) {
        new Notification({
          title: 'Firebase Authentication',
          body: 'Successfully authenticated with Firebase!',
          icon: path.join(__dirname, '../fb.png')
        }).show();
      }
    }
    
    return result;
  } catch (error) {
    // If OAuth2 fails, try using firebase CLI as fallback
    console.log('OAuth2 failed, trying firebase CLI fallback...', error.message);
    
    // Check if we're in development or production
    const isProduction = process.env.NODE_ENV === 'production' || !process.env.ELECTRON_IS_DEV;
    
    try {
      // Check if firebase CLI is installed
      try {
        execSync('firebase --version', { stdio: 'ignore', timeout: 5000 });
      } catch (e) {
        const errorMsg = isProduction
          ? 'OAuth authentication is not available in production builds. Please use Firebase CLI: run "firebase login" in Terminal.'
          : 'Firebase CLI not found. Please install Firebase CLI or use OAuth2 authentication.';
        throw new Error(errorMsg);
      }
      
      // Run firebase login
      return new Promise((resolve, reject) => {
        const firebaseProcess = spawn('firebase', ['login', '--reauth'], {
          stdio: 'inherit',
          shell: true
        });
        
        firebaseProcess.on('close', (code) => {
          if (code === 0 || code === null) {
            if (Notification.isSupported()) {
              new Notification({
                title: 'Firebase Authentication',
                body: 'Successfully authenticated with Firebase via CLI!',
                icon: path.join(__dirname, '../fb.png')
              }).show();
            }
            resolve({ success: true, method: 'firebase-cli' });
          } else {
            reject(new Error(`Firebase authentication failed with code ${code}`));
          }
        });
        
        firebaseProcess.on('error', (err) => {
          reject(new Error(`Failed to run firebase: ${err.message}`));
        });
      });
    } catch (fallbackError) {
      // Return the original OAuth2 error with fallback info
      return { 
        success: false, 
        error: error.message,
        fallbackError: fallbackError.message,
        suggestion: isProduction
          ? 'In production builds, use CLI authentication: Open Terminal and run "firebase login"'
          : 'Please run ./auth.sh in the terminal to set up authentication, or configure OAuth2 credentials.'
      };
    }
  }
});

// Expose databases to renderer via IPC
ipcMain.handle('get-stored-config', async () => {
  return store.store;
});

ipcMain.handle('set-stored-config', async (event, key, value) => {
  store.set(key, value);
  return { success: true };
});

// Export/Import Configuration
ipcMain.handle('export-config', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Configuration',
    defaultPath: 'firebase-backup-config.json',
    filters: [
      { name: 'JSON Files', extensions: ['json'] }
    ]
  });
  
  if (result.canceled) {
    return { success: false, canceled: true };
  }
  
  try {
    // Get all config data
    const config = await new Promise((resolve, reject) => {
      configDb.findOne({ type: 'firebase-config' }, (err, doc) => {
        if (err) reject(err);
        else resolve(doc || {});
      });
    });
    
    const exportData = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      config: {
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        backupDirectory: config.backupDirectory
      },
      // Don't export tokens for security
      note: 'OAuth tokens are not exported for security reasons'
    };
    
    await fs.writeJson(result.filePath, exportData, { spaces: 2 });
    
    if (Notification.isSupported()) {
      new Notification({
        title: 'Configuration Exported',
        body: `Configuration exported to: ${path.basename(result.filePath)}`,
        icon: path.join(__dirname, '../fb.png')
      }).show();
    }
    
    return { success: true, filePath: result.filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('import-config', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Configuration',
    filters: [
      { name: 'JSON Files', extensions: ['json'] }
    ],
    properties: ['openFile']
  });
  
  if (result.canceled) {
    return { success: false, canceled: true };
  }
  
  try {
    const importData = await fs.readJson(result.filePaths[0]);
    
    if (importData.config) {
      await new Promise((resolve, reject) => {
        configDb.update(
          { type: 'firebase-config' },
          {
            ...importData.config,
            type: 'firebase-config',
            updatedAt: new Date(),
            importedAt: new Date()
          },
          { upsert: true },
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });
      
      if (Notification.isSupported()) {
        new Notification({
          title: 'Configuration Imported',
          body: 'Configuration imported successfully! Reloading settings...',
          icon: path.join(__dirname, '../fb.png')
        }).show();
      }
      
      return { success: true, config: importData.config };
    } else {
      throw new Error('Invalid configuration file format');
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Scheduled Backups
ipcMain.handle('create-schedule', async (event, schedule) => {
  return new Promise((resolve, reject) => {
    // Use projectId from schedule if provided, otherwise use current project
    const projectId = schedule.projectId || store.get('currentProjectId');
    
    schedulesDb.insert({
      ...schedule,
      projectId: projectId, // Store reference to project
      createdAt: new Date(),
      enabled: schedule.enabled !== false
    }, (err, newDoc) => {
      if (err) {
        reject(err);
      } else {
        if (schedule.enabled !== false) {
          startScheduledBackup(newDoc);
        }
        
        // Show notification
        if (Notification.isSupported()) {
          new Notification({
            title: 'Schedule Created',
            body: `Schedule "${schedule.name}" created successfully!`,
            icon: path.join(__dirname, '../fb.png')
          }).show();
        }
        
        resolve(newDoc);
      }
    });
  });
});

ipcMain.handle('get-schedules', async () => {
  return new Promise((resolve, reject) => {
    schedulesDb.find({}).sort({ createdAt: -1 }).exec((err, docs) => {
      if (err) reject(err);
      else resolve(docs);
    });
  });
});

ipcMain.handle('update-schedule', async (event, scheduleId, updates) => {
  return new Promise((resolve, reject) => {
    schedulesDb.update(
      { _id: scheduleId },
      { $set: { ...updates, updatedAt: new Date() } },
      {},
      (err, numReplaced) => {
        if (err) {
          reject(err);
        } else {
          // Reload schedule
          schedulesDb.findOne({ _id: scheduleId }, (err, doc) => {
            if (doc) {
              if (doc.enabled) {
                stopScheduledBackup(scheduleId);
                startScheduledBackup(doc);
              } else {
                stopScheduledBackup(scheduleId);
              }
              
              // Show notification
              if (Notification.isSupported()) {
                new Notification({
                  title: 'Schedule Updated',
                  body: `Schedule "${doc.name}" updated successfully!`,
                  icon: path.join(__dirname, '../fb.png')
                }).show();
              }
            }
            resolve({ success: true, numReplaced });
          });
        }
      }
    );
  });
});

ipcMain.handle('delete-schedule', async (event, scheduleId) => {
  // Get schedule name before deleting
  const schedule = await new Promise((resolve, reject) => {
    schedulesDb.findOne({ _id: scheduleId }, (err, doc) => {
      if (err) reject(err);
      else resolve(doc);
    });
  });
  
  stopScheduledBackup(scheduleId);
  
  return new Promise((resolve, reject) => {
    schedulesDb.remove({ _id: scheduleId }, {}, (err, numRemoved) => {
      if (err) {
        reject(err);
      } else {
        // Show notification
        if (Notification.isSupported() && schedule) {
          new Notification({
            title: 'Schedule Deleted',
            body: `Schedule "${schedule.name}" deleted successfully!`,
            icon: path.join(__dirname, '../fb.png')
          }).show();
        }
        resolve({ success: true, numRemoved });
      }
    });
  });
});

function startScheduledBackup(schedule) {
  if (scheduledJobs.has(schedule._id)) {
    stopScheduledBackup(schedule._id);
  }
  
  try {
    const job = cron.schedule(schedule.cronExpression, async () => {
      console.log(`Running scheduled backup: ${schedule.name}`);
      
      // Show notification
      if (Notification.isSupported()) {
        new Notification({
          title: 'Scheduled Backup Started',
          body: `Starting automated backup: ${schedule.name}`,
          icon: path.join(__dirname, '../fb.png')
        }).show();
      }
      
      // Run backup
      const FirebaseBackup = require('../src/services/FirebaseBackup');
      const BackupManager = require('../src/utils/BackupManager');
      
      const backupDir = schedule.backupDirectory || store.get('backupDirectory');
      const backupManager = new BackupManager(backupDir);
      const firebaseBackup = new FirebaseBackup();
      
      try {
        const backupId = backupManager.generateBackupId();
        const backupPath = path.join(backupDir, backupId);
        
        await fs.ensureDir(backupPath);
        
        // Set environment variables
        let project = null;
        let config = null;
        
        // Get project from schedule or use current
        if (schedule.projectId) {
          project = await new Promise((resolve, reject) => {
            projectsDb.findOne({ _id: schedule.projectId }, (err, doc) => {
              if (err) reject(err);
              else resolve(doc);
            });
          });
        } else {
          const currentId = store.get('currentProjectId');
          if (currentId) {
            project = await new Promise((resolve, reject) => {
              projectsDb.findOne({ _id: currentId }, (err, doc) => {
                if (err) reject(err);
                else resolve(doc);
              });
            });
          }
        }
        
        if (project) {
          process.env.FIREBASE_PROJECT_ID = project.projectId;
          process.env.FIREBASE_STORAGE_BUCKET = project.storageBucket || `${project.projectId}.appspot.com`;
        } else {
          // Fallback to old config
          config = await new Promise((resolve, reject) => {
            configDb.findOne({ type: 'firebase-config' }, (err, doc) => {
              if (err) reject(err);
              else resolve(doc || {});
            });
          });
          
          if (config && config.projectId) {
            process.env.FIREBASE_PROJECT_ID = config.projectId;
          }
          if (config && config.storageBucket) {
            process.env.FIREBASE_STORAGE_BUCKET = config.storageBucket;
          }
        }
        
        // Run backup based on schedule options
        if (schedule.options.includes('firestore')) {
          await firebaseBackup.backupFirestore(backupPath, { downloadData: !schedule.metadataOnly });
        }
        if (schedule.options.includes('storage')) {
          await firebaseBackup.backupStorage(backupPath, { downloadData: !schedule.metadataOnly });
        }
        if (schedule.options.includes('auth')) {
          await firebaseBackup.backupAuth(backupPath, { downloadData: !schedule.metadataOnly });
        }
        if (schedule.options.includes('metadata')) {
          await firebaseBackup.backupProjectMetadata(backupPath);
        }
        if (schedule.options.includes('infrastructure')) {
          await firebaseBackup.backupInfrastructure(backupPath);
        }
        
        // Save metadata
        const metadata = {
          backupId,
          timestamp: new Date().toISOString(),
          projectId: project?.projectId || config?.projectId,
          projectName: project?.name,
          projectDbId: project?._id || schedule.projectId,
          path: backupPath,
          scheduled: true,
          scheduleId: schedule._id,
          scheduleName: schedule.name,
          options: {
            firestore: schedule.options.includes('firestore'),
            storage: schedule.options.includes('storage'),
            auth: schedule.options.includes('auth'),
            metadata: schedule.options.includes('metadata'),
            infrastructure: schedule.options.includes('infrastructure')
          }
        };
        
        await new Promise((resolve, reject) => {
          backupsDb.insert(metadata, (err, doc) => {
            if (err) reject(err);
            else resolve(doc);
          });
        });
        
        // Update last run time
        schedulesDb.update(
          { _id: schedule._id },
          { $set: { lastRunAt: new Date() } },
          {}
        );
        
        // Show completion notification
        if (Notification.isSupported()) {
          new Notification({
            title: 'Scheduled Backup Completed',
            body: `${schedule.name}: Backup ${backupId} completed successfully!`,
            icon: path.join(__dirname, '../fb.png')
          }).show();
        }
        
        // Send update to UI if window is open
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('scheduled-backup-complete', { scheduleId: schedule._id, backupId });
        }
      } catch (error) {
        console.error('Scheduled backup error:', error);
        
        if (Notification.isSupported()) {
          new Notification({
            title: 'Scheduled Backup Failed',
            body: `${schedule.name}: ${error.message}`,
            icon: path.join(__dirname, '../fb.png')
          }).show();
        }
      }
    }, {
      scheduled: true,
      timezone: schedule.timezone || 'America/New_York'
    });
    
    scheduledJobs.set(schedule._id, job);
  } catch (error) {
    console.error('Error creating scheduled backup:', error);
  }
}

function stopScheduledBackup(scheduleId) {
  const job = scheduledJobs.get(scheduleId);
  if (job) {
    job.stop();
    scheduledJobs.delete(scheduleId);
  }
}


