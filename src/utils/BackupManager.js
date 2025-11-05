const fs = require('fs-extra');
const path = require('path');
const archiver = require('archiver');
const unzipper = require('unzipper');

class BackupManager {
  constructor(backupDirectory) {
    this.backupDirectory = backupDirectory;
  }

  generateBackupId() {
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    return `firebase-backup-${timestamp}`;
  }

  async createMetadata(backupPath, metadata) {
    const metadataFile = path.join(backupPath, 'metadata.json');
    await fs.writeJson(metadataFile, metadata, { spaces: 2 });
  }

  async compressBackup(backupPath) {
    const archivePath = `${backupPath}.zip`;
    
    return new Promise((resolve, reject) => {
      const output = fs.createWriteStream(archivePath);
      const archive = archiver('zip', {
        zlib: { level: 9 } // Maximum compression
      });

      output.on('close', () => {
        console.log(`📦 Archive created: ${archive.pointer()} bytes`);
        resolve(archivePath);
      });

      archive.on('error', (err) => {
        reject(err);
      });

      archive.pipe(output);
      archive.directory(backupPath, false);
      archive.finalize();
    });
  }

  async extractBackup(archivePath, extractPath) {
    return new Promise((resolve, reject) => {
      fs.createReadStream(archivePath)
        .pipe(unzipper.Extract({ path: extractPath }))
        .on('close', () => resolve(extractPath))
        .on('error', reject);
    });
  }

  async listBackups() {
    if (!await fs.pathExists(this.backupDirectory)) {
      return [];
    }

    const items = await fs.readdir(this.backupDirectory);
    const backups = [];

    for (const item of items) {
      const itemPath = path.join(this.backupDirectory, item);
      const stats = await fs.stat(itemPath);
      
      if (stats.isDirectory() && item.startsWith('firebase-backup-')) {
        const metadataPath = path.join(itemPath, 'metadata.json');
        
        if (await fs.pathExists(metadataPath)) {
          try {
            const metadata = await fs.readJson(metadataPath);
            backups.push({
              id: item,
              path: itemPath,
              timestamp: metadata.timestamp,
              projectId: metadata.projectId,
              options: metadata.options,
              size: await this.getDirectorySize(itemPath)
            });
          } catch (error) {
            console.warn(`Failed to read metadata for ${item}: ${error.message}`);
          }
        }
      } else if (stats.isFile() && item.endsWith('.zip') && item.startsWith('firebase-backup-')) {
        backups.push({
          id: item.replace('.zip', ''),
          path: itemPath,
          timestamp: stats.mtime.toISOString(),
          projectId: 'Unknown',
          options: { compressed: true },
          size: stats.size
        });
      }
    }

    // Sort by timestamp (newest first)
    return backups.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }

  async getDirectorySize(dirPath) {
    let size = 0;
    
    const getSize = async (itemPath) => {
      const stats = await fs.stat(itemPath);
      
      if (stats.isDirectory()) {
        const items = await fs.readdir(itemPath);
        for (const item of items) {
          await getSize(path.join(itemPath, item));
        }
      } else {
        size += stats.size;
      }
    };

    await getSize(dirPath);
    return this.formatBytes(size);
  }

  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  async cleanupOldBackups(keepCount = 10) {
    const backups = await this.listBackups();
    
    if (backups.length <= keepCount) {
      return;
    }

    const toDelete = backups.slice(keepCount);
    
    for (const backup of toDelete) {
      try {
        await fs.remove(backup.path);
        console.log(`🗑️  Deleted old backup: ${backup.id}`);
      } catch (error) {
        console.warn(`Failed to delete backup ${backup.id}: ${error.message}`);
      }
    }
  }

  async validateBackup(backupPath) {
    const requiredFiles = [
      'metadata.json',
      'firestore/collections.json',
      'storage/files-metadata.json',
      'auth/users.json'
    ];

    const missingFiles = [];

    for (const file of requiredFiles) {
      const filePath = path.join(backupPath, file);
      if (!await fs.pathExists(filePath)) {
        missingFiles.push(file);
      }
    }

    if (missingFiles.length > 0) {
      throw new Error(`Backup validation failed. Missing files: ${missingFiles.join(', ')}`);
    }

    return true;
  }
}

module.exports = BackupManager;
