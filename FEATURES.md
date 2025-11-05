# New Features Documentation

## ✅ Completed Features

### 1. OAuth2 Authentication Flow

**What Changed:**
- Replaced simple browser opening with full OAuth2 PKCE flow
- Created dedicated `OAuth2Service` class for handling authentication
- Implements secure code exchange with Google Cloud and Firebase
- Stores tokens securely in NeDB database

**How It Works:**
1. User clicks "Authenticate" button
2. Electron opens a BrowserWindow with OAuth URL
3. Local HTTP server listens for callback on localhost
4. User completes authentication in popup window
5. Code is exchanged for access/refresh tokens
6. Tokens are stored securely in database
7. Success notification is shown

**Features:**
- PKCE (Proof Key for Code Exchange) for security
- State parameter to prevent CSRF attacks
- Automatic token refresh capability
- Secure token storage in NeDB
- Desktop notifications on success

**Files Modified:**
- `electron/services/OAuth2Service.js` (new)
- `electron/main.js` (updated IPC handlers)
- `electron/preload.js` (exposed methods)
- `renderer/setup.html` (updated UI)

---

### 2. Enhanced Notifications

**What Changed:**
- Added comprehensive notifications for all operations
- Notifications include icons and detailed messages
- Success and error notifications for all actions

**Notifications Added:**
- ✅ Backup Started/Completed/Failed
- ✅ Restore Started/Completed/Failed
- ✅ Authentication Success (Google Cloud & Firebase)
- ✅ Configuration Exported/Imported
- ✅ Schedule Created/Updated/Deleted
- ✅ Scheduled Backup Started/Completed/Failed

**Features:**
- Desktop notifications using Electron's Notification API
- Clear, actionable messages
- Icon support (when assets are available)
- Non-intrusive, system-level notifications

**Files Modified:**
- `electron/main.js` (all IPC handlers)

---

### 3. Export/Import Configuration

**What Changed:**
- Added export functionality to save configuration as JSON
- Added import functionality to restore configuration from JSON
- Configuration can be shared between installations

**Export Features:**
- Saves Project ID, Storage Bucket, Backup Directory
- Excludes OAuth tokens for security
- Includes metadata (version, export date)
- User-friendly file picker dialog

**Import Features:**
- Validates JSON format
- Updates configuration in database
- Shows success notification
- Auto-fills settings form after import

**Security Notes:**
- OAuth tokens are NEVER exported (security risk)
- Users must re-authenticate after importing config
- Configuration file is plain JSON (can be edited manually)

**Files Modified:**
- `electron/main.js` (export/import IPC handlers)
- `electron/preload.js` (exposed methods)
- `renderer/index.html` (UI buttons and handlers)

---

### 4. Scheduled Backups

**What Changed:**
- Complete scheduling system using node-cron
- Create, edit, enable/disable, and delete schedules
- Automatic backup execution based on cron expressions
- Tracks last run time and status

**Features:**
- **Cron Expression Support**: Full cron syntax support
  - Examples:
    - `0 2 * * *` - Daily at 2 AM
    - `0 0 * * 0` - Weekly on Sunday
    - `0 0 1 * *` - Monthly on 1st
    - `*/30 * * * *` - Every 30 minutes
  
- **Schedule Management:**
  - Create new schedules with custom names
  - Edit existing schedules
  - Enable/disable schedules without deleting
  - Delete schedules with confirmation
  
- **Backup Options:**
  - Select which services to backup (Firestore, Storage, Auth, Metadata, Infrastructure)
  - Choose metadata-only mode
  - Set custom backup directory per schedule
  
- **Automatic Execution:**
  - Schedules load on app start
  - Runs backups automatically in background
  - Updates last run time after completion
  - Shows notifications for each scheduled backup
  
- **Status Tracking:**
  - Shows enabled/disabled status
  - Displays last run time
  - Shows cron expression
  - Lists backup options

**Files Modified:**
- `electron/main.js` (scheduling logic, IPC handlers)
- `electron/preload.js` (exposed methods)
- `renderer/index.html` (new Scheduled Backups page)

**Database:**
- New `schedules.db` database for storing schedules
- Stores: name, cron expression, options, enabled status, last run time

---

## 📦 Dependencies Added

```json
{
  "node-fetch": "^2.7.0",
  "express": "^4.18.2",
  "node-cron": "^3.0.3"
}
```

## 🚀 Usage Examples

### OAuth2 Authentication
```javascript
// In renderer process
const result = await window.electronAPI.authenticateGoogle();
if (result.success) {
  console.log('Authenticated!', result.tokens);
}
```

### Export Configuration
```javascript
const result = await window.electronAPI.exportConfig();
// User selects file location via dialog
// Configuration saved to JSON file
```

### Import Configuration
```javascript
const result = await window.electronAPI.importConfig();
// User selects JSON file via dialog
// Configuration loaded and applied
```

### Create Scheduled Backup
```javascript
const schedule = {
  name: 'Daily Backup',
  cronExpression: '0 2 * * *', // Daily at 2 AM
  options: ['firestore', 'storage', 'auth'],
  metadataOnly: false,
  enabled: true
};

await window.electronAPI.createSchedule(schedule);
```

### Get All Schedules
```javascript
const schedules = await window.electronAPI.getSchedules();
schedules.forEach(schedule => {
  console.log(`${schedule.name}: ${schedule.cronExpression}`);
});
```

## 🔒 Security Considerations

1. **OAuth Tokens**: Never exported in configuration files
2. **PKCE**: Used for OAuth flow to prevent code interception
3. **State Parameter**: Prevents CSRF attacks
4. **Local Storage**: Tokens stored securely in NeDB, not in plain text
5. **Secure IPC**: Only whitelisted channels can communicate between processes

## 📝 Notes

- Scheduled backups run even when app is minimized
- Notifications work on all platforms (macOS, Windows, Linux)
- Cron expressions use standard Unix cron format
- Timezone defaults to 'America/New_York' but can be customized per schedule
- Schedules persist across app restarts

## 🐛 Known Limitations

1. OAuth tokens expire and need refresh (handled automatically)
2. Scheduled backups require app to be running (no background service)
3. Export/import doesn't include backup history (only configuration)
4. Cron timezone support requires timezone database

## 🔮 Future Enhancements

- Background service for scheduled backups (system daemon)
- Token refresh automation
- Schedule templates (common patterns)
- Backup retention policies
- Email notifications for scheduled backups
- Cloud sync for configuration across devices

