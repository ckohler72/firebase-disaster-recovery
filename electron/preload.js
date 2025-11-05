const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Config operations
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  completeSetup: () => ipcRenderer.invoke('complete-setup'),
  
  // Project Management
  createProject: (project) => ipcRenderer.invoke('create-project', project),
  getProjects: () => ipcRenderer.invoke('get-projects'),
  getProject: (projectId) => ipcRenderer.invoke('get-project', projectId),
  updateProject: (projectId, updates) => ipcRenderer.invoke('update-project', projectId, updates),
  deleteProject: (projectId) => ipcRenderer.invoke('delete-project', projectId),
  setCurrentProject: (projectId) => ipcRenderer.invoke('set-current-project', projectId),
  getCurrentProject: () => ipcRenderer.invoke('get-current-project'),
  fetchFirebaseProjects: () => ipcRenderer.invoke('fetch-firebase-projects'),
  
  // Backup operations
  getBackups: () => ipcRenderer.invoke('get-backups'),
  saveBackupMetadata: (metadata) => ipcRenderer.invoke('save-backup-metadata', metadata),
  runBackup: (options) => ipcRenderer.invoke('run-backup', options),
  runRestore: (options) => ipcRenderer.invoke('run-restore', options),
  
  // Directory selection
  selectBackupDirectory: () => ipcRenderer.invoke('select-backup-directory'),
  getBackupDirectory: () => ipcRenderer.invoke('get-backup-directory'),
  
  // Authentication
  authenticateGoogle: () => ipcRenderer.invoke('authenticate-google'),
  authenticateFirebase: () => ipcRenderer.invoke('authenticate-firebase'),
  getCurrentUser: () => ipcRenderer.invoke('get-current-user'),
  reauthGoogle: () => ipcRenderer.invoke('reauth-google'),
  reauthFirebase: () => ipcRenderer.invoke('reauth-firebase'),
  
  // Export/Import
  exportConfig: () => ipcRenderer.invoke('export-config'),
  importConfig: () => ipcRenderer.invoke('import-config'),
  
  // Scheduled Backups
  createSchedule: (schedule) => ipcRenderer.invoke('create-schedule', schedule),
  getSchedules: () => ipcRenderer.invoke('get-schedules'),
  updateSchedule: (scheduleId, updates) => ipcRenderer.invoke('update-schedule', scheduleId, updates),
  deleteSchedule: (scheduleId) => ipcRenderer.invoke('delete-schedule', scheduleId),
  
  // Store operations
  getStoredConfig: () => ipcRenderer.invoke('get-stored-config'),
  setStoredConfig: (key, value) => ipcRenderer.invoke('set-stored-config', key, value),
  
  // System checks
  checkRequiredTools: () => ipcRenderer.invoke('check-required-tools'),
  
  // Listen for events
  on: (channel, callback) => {
    const validChannels = ['backup-progress', 'backup-complete', 'backup-error', 'restore-progress', 'restore-complete', 'restore-error', 'scheduled-backup-complete'];
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, (event, ...args) => callback(event, ...args));
    }
  },
  
  // Remove event listener
  removeListener: (channel, callback) => {
    ipcRenderer.removeListener(channel, callback);
  }
});

