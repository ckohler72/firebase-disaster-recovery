const { Command } = require('commander');
const chalk = require('chalk');
const ora = require('ora');
const inquirer = require('inquirer');
const path = require('path');
const fs = require('fs-extra');
require('dotenv').config();

const FirebaseBackup = require('./services/FirebaseBackup');
const FirebaseRestore = require('./services/FirebaseRestore');
const BackupManager = require('./utils/BackupManager');

// Helper functions for rebuild package
async function createComprehensiveRebuildDocs(packagePath) {
  const docsPath = path.join(packagePath, 'documentation');
  await fs.ensureDir(docsPath);

  const comprehensiveGuide = `# Complete Firebase Project Rebuild Guide

## Overview
This package contains everything needed to completely rebuild your Firebase project from scratch, including all data, configuration, and deployment instructions.

## Package Contents
- \`backup/\`: Complete Firebase backup (Firestore, Storage, Auth)
- \`backup/infrastructure/\`: Complete infrastructure configuration
- \`documentation/\`: Detailed rebuild guides and documentation
- \`scripts/\`: Automated deployment scripts
- \`env.example\`: Environment configuration template
- \`metadata.json\`: Package metadata and information

## Quick Start
1. **Review this guide** - Read through all sections before starting
2. **Set up new Firebase project** - Create a new project in Firebase Console
3. **Configure environment** - Copy and customize \`env.example\`
4. **Run deployment scripts** - Use provided scripts for automated setup
5. **Verify functionality** - Test all features after deployment

## Detailed Rebuild Process

### Phase 1: Project Setup
1. **Create Firebase Project**
   - Go to [Firebase Console](https://console.firebase.google.com/)
   - Click "Create a project"
   - Enter project name: \`${process.env.FIREBASE_PROJECT_ID}\`
   - Enable Google Analytics (optional)

2. **Enable Services**
   - Firestore Database (start in test mode)
   - Firebase Storage
   - Authentication
   - Cloud Functions (if applicable)

### Phase 2: Infrastructure Setup
1. **Cloud Infrastructure**
   - Set up VPCs, subnets, and security groups
   - Configure load balancers and health checks
   - Set up CDN and edge services
   - Configure DNS and domain management
   - Set up SSL/TLS certificates
   - See: \`backup/infrastructure/\`

2. **Secrets and Environment**
   - Set up secrets management
   - Configure environment variables
   - Set up API keys and credentials
   - See: \`backup/infrastructure/secrets/\`

### Phase 3: Firebase Configuration
1. **Authentication Setup**
   - Enable required sign-in providers
   - Configure OAuth settings
   - Set up custom email templates
   - See: \`backup/project-metadata/auth-config/\`

2. **Firestore Configuration**
   - Import data from \`backup/firestore/collections.json\`
   - Set up security rules
   - Create composite indexes
   - See: \`backup/project-metadata/firestore-config/\`

3. **Storage Configuration**
   - Upload files from \`backup/storage/files/\`
   - Configure security rules
   - Set up CORS if needed
   - See: \`backup/project-metadata/storage-config/\`

### Phase 4: Data Restoration
1. **Use provided restore scripts**
   - \`scripts/restore-firestore.js\`
   - \`scripts/restore-storage.js\`
   - \`scripts/restore-auth.js\`

2. **Or use the disaster recovery tool**
   \`\`\`bash
   npm run restore -- --file ./backup
   \`\`\`

### Phase 5: Application Updates
1. **Update Firebase configuration**
   - Download new service account key
   - Update environment variables
   - Test connections

2. **Deploy Functions (if applicable)**
   - Copy functions source code
   - Update project references
   - Deploy with Firebase CLI

## Important Considerations

### Security
- **Never commit service account keys** to version control
- **Update all hardcoded project IDs** in your application
- **Review and update security rules** for your environment
- **Test authentication flows** thoroughly

### Data Integrity
- **Verify all collections** were restored correctly
- **Check file uploads** in Storage
- **Test user authentication** flows
- **Validate all indexes** are created

### Performance
- **Monitor Firestore usage** during restoration
- **Check Storage quotas** and limits
- **Test with production-like data volumes**

## Troubleshooting

### Common Issues
1. **Permission errors**: Ensure service account has proper roles
2. **Quota exceeded**: Check Firebase quotas and limits
3. **Index errors**: Manually create missing indexes
4. **Auth provider errors**: Reconfigure OAuth settings

### Getting Help
- [Firebase Documentation](https://firebase.google.com/docs)
- [Firebase Support](https://firebase.google.com/support)
- [Stack Overflow](https://stackoverflow.com/questions/tagged/firebase)

## Package Information
- **Created**: ${new Date().toISOString()}
- **Project**: ${process.env.FIREBASE_PROJECT_ID}
- **Storage Bucket**: ${process.env.FIREBASE_STORAGE_BUCKET}
- **Package Version**: 1.0.0

---
*This rebuild package was created by Firebase Disaster Recovery Tool*
`;

  await fs.writeFile(path.join(docsPath, 'COMPLETE_REBUILD_GUIDE.md'), comprehensiveGuide);

  // Create technical documentation
  const technicalDocs = `# Technical Documentation

## Backup Structure
\`\`\`
backup/
├── firestore/
│   └── collections.json          # All Firestore data
├── storage/
│   ├── files/                    # All storage files
│   └── files-metadata.json       # File metadata
├── auth/
│   └── users.json                 # User accounts
└── project-metadata/
    ├── firebase-config/           # Project configuration
    ├── firestore-config/          # Firestore rules & indexes
    ├── storage-config/            # Storage rules
    ├── auth-config/               # Auth providers & settings
    └── functions-config/          # Functions configuration
\`\`\`

## Data Formats

### Firestore Data
- **Format**: JSON
- **Structure**: Collections → Documents → Subcollections
- **Includes**: Data, timestamps, metadata

### Storage Files
- **Format**: Original file formats preserved
- **Metadata**: Content type, size, timestamps, MD5 hash
- **Structure**: Maintains original directory structure

### Authentication Users
- **Format**: JSON
- **Includes**: UID, email, providers, custom claims, metadata

## API References
- [Firebase Admin SDK](https://firebase.google.com/docs/admin)
- [Firestore REST API](https://firebase.google.com/docs/firestore/reference/rest)
- [Storage REST API](https://cloud.google.com/storage/docs/json_api)
- [Auth REST API](https://firebase.google.com/docs/reference/rest/auth)

## Security Considerations
- Service account keys provide full project access
- Security rules must be manually configured
- Authentication providers need OAuth setup
- CORS policies may need adjustment
`;

  await fs.writeFile(path.join(docsPath, 'TECHNICAL_DOCUMENTATION.md'), technicalDocs);
}

async function createDeploymentScripts(packagePath) {
  const scriptsPath = path.join(packagePath, 'scripts');
  await fs.ensureDir(scriptsPath);

  // Create restore script
  const restoreScript = `#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const FirebaseRestore = require('./FirebaseRestore');
const path = require('path');

const program = new Command();

program
  .name('restore-from-backup')
  .description('Restore Firebase project from backup')
  .version('1.0.0');

program
  .command('all')
  .description('Restore all Firebase services')
  .option('--dry-run', 'Preview restore without executing')
  .action(async (options) => {
    try {
      console.log(chalk.blue.bold('🔥 Restoring Firebase Project'));
      console.log(chalk.gray('===============================\\n'));

      const backupPath = path.join(__dirname, '..', 'backup');
      const firebaseRestore = new FirebaseRestore();

      if (!await firebaseRestore.validateConfiguration()) {
        console.log(chalk.red('❌ Firebase configuration is invalid.'));
        process.exit(1);
      }

      console.log(chalk.green(\`📁 Restoring from: \${backupPath}\`));
      
      if (options.dryRun) {
        console.log(chalk.yellow('🔍 Dry run mode - no changes will be made\\n'));
      }

      // Restore all services
      await firebaseRestore.restoreFirestore(backupPath, options.dryRun);
      await firebaseRestore.restoreStorage(backupPath, options.dryRun);
      await firebaseRestore.restoreAuth(backupPath, options.dryRun);

      if (options.dryRun) {
        console.log(chalk.green('\\n✅ Dry run completed successfully!'));
      } else {
        console.log(chalk.green('\\n✅ Restore completed successfully!'));
      }

    } catch (error) {
      console.error(chalk.red(\`❌ Error: \${error.message}\`));
      process.exit(1);
    }
  });

program.parse();
`;

  await fs.writeFile(path.join(scriptsPath, 'restore-all.js'), restoreScript);

  // Create setup script
  const setupScript = `#!/usr/bin/env node

const chalk = require('chalk');
const fs = require('fs-extra');
const path = require('path');

async function setupProject() {
  console.log(chalk.blue.bold('🔥 Firebase Project Setup'));
  console.log(chalk.gray('========================\\n'));

  try {
    // Check for .env file
    const envPath = path.join(__dirname, '..', '.env');
    const envExamplePath = path.join(__dirname, '..', 'env.example');

    if (!await fs.pathExists(envPath)) {
      if (await fs.pathExists(envExamplePath)) {
        await fs.copy(envExamplePath, envPath);
        console.log(chalk.green('✅ Created .env file from template'));
        console.log(chalk.yellow('⚠️  Please update .env with your Firebase project details'));
      } else {
        console.log(chalk.red('❌ env.example file not found'));
      }
    } else {
      console.log(chalk.green('✅ .env file already exists'));
    }

    // Check for service account key
    const serviceAccountPath = path.join(__dirname, '..', 'serviceAccountKey.json');
    if (!await fs.pathExists(serviceAccountPath)) {
      console.log(chalk.yellow('⚠️  serviceAccountKey.json not found'));
      console.log(chalk.gray('   Please download from Firebase Console > Project Settings > Service Accounts'));
    } else {
      console.log(chalk.green('✅ Service account key found'));
    }

    console.log(chalk.cyan('\\n📖 Next steps:'));
    console.log(chalk.gray('   1. Update .env with your project details'));
    console.log(chalk.gray('   2. Add serviceAccountKey.json'));
    console.log(chalk.gray('   3. Run: node scripts/restore-all.js all'));

  } catch (error) {
    console.error(chalk.red(\`❌ Setup error: \${error.message}\`));
    process.exit(1);
  }
}

setupProject();
`;

  await fs.writeFile(path.join(scriptsPath, 'setup.js'), setupScript);

  // Create package.json for scripts
  const scriptsPackageJson = {
    "name": "firebase-restore-scripts",
    "version": "1.0.0",
    "description": "Scripts for restoring Firebase project from backup",
    "main": "restore-all.js",
    "scripts": {
      "setup": "node setup.js",
      "restore": "node restore-all.js all",
      "restore-dry": "node restore-all.js all --dry-run"
    },
    "dependencies": {
      "commander": "^11.1.0",
      "chalk": "^4.1.2",
      "fs-extra": "^11.2.0",
      "firebase-admin": "^12.0.0"
    }
  };

  await fs.writeJson(path.join(scriptsPath, 'package.json'), scriptsPackageJson, { spaces: 2 });

  // Copy FirebaseRestore service
  await fs.copy(
    path.join(__dirname, 'services', 'FirebaseRestore.js'),
    path.join(scriptsPath, 'FirebaseRestore.js')
  );
}

const program = new Command();

program
  .name('firebase-disaster-recovery')
  .description('Firebase disaster recovery backup and restore tool')
  .version('1.0.0');

program
  .command('backup')
  .description('Create a backup of Firebase project')
  .option('-d, --directory <path>', 'Backup directory', process.env.BACKUP_DIRECTORY || './backups')
  .option('-c, --compress', 'Compress backup into archive', true)
  .option('--firestore-only', 'Backup only Firestore data')
  .option('--storage-only', 'Backup only Storage files')
  .option('--auth-only', 'Backup only Authentication users')
  .option('--metadata-only', 'Create configuration documentation only (no data download)', false)
  .action(async (options) => {
    try {
      console.log(chalk.blue.bold('🔥 Firebase Disaster Recovery - Backup'));
      console.log(chalk.gray('=====================================\n'));

      const backupManager = new BackupManager(options.directory);
      const firebaseBackup = new FirebaseBackup();

      // Validate Firebase configuration
      if (!await firebaseBackup.validateConfiguration()) {
        console.log(chalk.red('❌ Firebase configuration is invalid. Please check your .env file and service account key.'));
        process.exit(1);
      }

      const backupId = backupManager.generateBackupId();
      const backupPath = path.join(options.directory, backupId);

      console.log(chalk.green(`📁 Backup will be saved to: ${backupPath}`));
      console.log(chalk.green(`🆔 Backup ID: ${backupId}\n`));

      const spinner = ora('Starting backup process...').start();

      try {
        await fs.ensureDir(backupPath);

        // Backup Firestore
        if (!options.storageOnly && !options.authOnly) {
          spinner.text = 'Backing up Firestore data...';
          await firebaseBackup.backupFirestore(backupPath, { downloadData: !options.metadataOnly });
        }

        // Backup Storage
        if (!options.firestoreOnly && !options.authOnly) {
          spinner.text = 'Backing up Storage files...';
          await firebaseBackup.backupStorage(backupPath, { downloadData: !options.metadataOnly });
        }

        // Backup Auth
        if (!options.firestoreOnly && !options.storageOnly) {
          spinner.text = 'Backing up Authentication users...';
          await firebaseBackup.backupAuth(backupPath, { downloadData: !options.metadataOnly });
        }

        // Backup comprehensive project metadata
        spinner.text = 'Backing up project metadata and configuration...';
        await firebaseBackup.backupProjectMetadata(backupPath);

        // Backup infrastructure configuration
        spinner.text = 'Backing up infrastructure configuration...';
        await firebaseBackup.backupInfrastructure(backupPath);

        // Create metadata
        spinner.text = 'Creating backup metadata...';
        await backupManager.createMetadata(backupPath, {
          backupId,
          timestamp: new Date().toISOString(),
          projectId: process.env.FIREBASE_PROJECT_ID,
          options: {
            firestore: !options.storageOnly && !options.authOnly,
            storage: !options.firestoreOnly && !options.authOnly,
            auth: !options.firestoreOnly && !options.storageOnly,
            metadata: true,
            infrastructure: true
          }
        });

        // Compress if requested
        if (options.compress) {
          spinner.text = 'Compressing backup...';
          const archivePath = await backupManager.compressBackup(backupPath);
          console.log(chalk.green(`\n✅ Backup completed successfully!`));
          console.log(chalk.green(`📦 Archive created: ${archivePath}`));
        } else {
          console.log(chalk.green(`\n✅ Backup completed successfully!`));
          console.log(chalk.green(`📁 Backup directory: ${backupPath}`));
        }

      } catch (error) {
        spinner.fail('Backup failed');
        console.error(chalk.red(`❌ Error during backup: ${error.message}`));
        process.exit(1);
      } finally {
        spinner.stop();
      }

    } catch (error) {
      console.error(chalk.red(`❌ Unexpected error: ${error.message}`));
      process.exit(1);
    }
  });

program
  .command('restore')
  .description('Restore Firebase project from backup')
  .option('-f, --file <path>', 'Path to backup file or directory')
  .option('--firestore-only', 'Restore only Firestore data')
  .option('--storage-only', 'Restore only Storage files')
  .option('--auth-only', 'Restore only Authentication users')
  .option('--dry-run', 'Preview restore without executing', false)
  .action(async (options) => {
    try {
      console.log(chalk.blue.bold('🔥 Firebase Disaster Recovery - Restore'));
      console.log(chalk.gray('======================================\n'));

      if (!options.file) {
        const { filePath } = await inquirer.prompt([
          {
            type: 'input',
            name: 'filePath',
            message: 'Enter path to backup file or directory:',
            validate: (input) => {
              if (!input.trim()) return 'Please enter a valid path';
              return true;
            }
          }
        ]);
        options.file = filePath;
      }

      const firebaseRestore = new FirebaseRestore();
      
      // Validate Firebase configuration
      if (!await firebaseRestore.validateConfiguration()) {
        console.log(chalk.red('❌ Firebase configuration is invalid. Please check your .env file and service account key.'));
        process.exit(1);
      }

      const spinner = ora('Preparing restore...').start();

      try {
        // Extract backup if it's compressed
        const backupPath = await firebaseRestore.prepareBackup(options.file);

        // Load metadata
        const metadata = await firebaseRestore.loadMetadata(backupPath);
        console.log(chalk.green(`📋 Backup Info:`));
        console.log(chalk.gray(`   Project: ${metadata.projectId}`));
        console.log(chalk.gray(`   Date: ${metadata.timestamp}`));
        console.log(chalk.gray(`   Components: ${Object.keys(metadata.options).filter(k => metadata.options[k]).join(', ')}\n`));

        if (options.dryRun) {
          console.log(chalk.yellow('🔍 Dry run mode - no changes will be made\n'));
        }

        // Confirm restore
        if (!options.dryRun) {
          const { confirm } = await inquirer.prompt([
            {
              type: 'confirm',
              name: 'confirm',
              message: 'Are you sure you want to restore this backup? This will overwrite existing data.',
              default: false
            }
          ]);

          if (!confirm) {
            console.log(chalk.yellow('Restore cancelled.'));
            process.exit(0);
          }
        }

        // Restore Firestore
        if (!options.storageOnly && !options.authOnly && metadata.options.firestore) {
          spinner.text = 'Restoring Firestore data...';
          await firebaseRestore.restoreFirestore(backupPath, options.dryRun);
        }

        // Restore Storage
        if (!options.firestoreOnly && !options.authOnly && metadata.options.storage) {
          spinner.text = 'Restoring Storage files...';
          await firebaseRestore.restoreStorage(backupPath, options.dryRun);
        }

        // Restore Auth
        if (!options.firestoreOnly && !options.storageOnly && metadata.options.auth) {
          spinner.text = 'Restoring Authentication users...';
          await firebaseRestore.restoreAuth(backupPath, options.dryRun);
        }

        if (options.dryRun) {
          console.log(chalk.green(`\n✅ Dry run completed successfully!`));
          console.log(chalk.yellow(`💡 Run without --dry-run to execute the restore.`));
        } else {
          console.log(chalk.green(`\n✅ Restore completed successfully!`));
        }

      } catch (error) {
        spinner.fail('Restore failed');
        console.error(chalk.red(`❌ Error during restore: ${error.message}`));
        process.exit(1);
      } finally {
        spinner.stop();
      }

    } catch (error) {
      console.error(chalk.red(`❌ Unexpected error: ${error.message}`));
      process.exit(1);
    }
  });

program
  .command('rebuild-package')
  .description('Create a comprehensive rebuild package with all project information')
  .option('-d, --directory <path>', 'Backup directory', process.env.BACKUP_DIRECTORY || './backups')
  .option('-o, --output <path>', 'Output directory for rebuild package', './rebuild-package')
  .option('--metadata-only', 'Create configuration documentation only (no data download)', false)
  .action(async (options) => {
    try {
      console.log(chalk.blue.bold('🔥 Firebase Disaster Recovery - Rebuild Package'));
      console.log(chalk.gray('===============================================\n'));

      const backupManager = new BackupManager(options.directory);
      const firebaseBackup = new FirebaseBackup();

      // Validate Firebase configuration
      if (!await firebaseBackup.validateConfiguration()) {
        console.log(chalk.red('❌ Firebase configuration is invalid. Please check your .env file and service account key.'));
        process.exit(1);
      }

      const packageId = `rebuild-package-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}`;
      const packagePath = path.join(options.output, packageId);

      console.log(chalk.green(`📦 Rebuild package will be created at: ${packagePath}`));
      console.log(chalk.green(`🆔 Package ID: ${packageId}\n`));

      const spinner = ora('Creating comprehensive rebuild package...').start();

      try {
        await fs.ensureDir(packagePath);

        // Create full backup
        spinner.text = 'Creating complete Firebase backup...';
        await fs.ensureDir(path.join(packagePath, 'backup'));
        
        const backupPath = path.join(packagePath, 'backup');
        await firebaseBackup.backupFirestore(backupPath, { downloadData: !options.metadataOnly });
        await firebaseBackup.backupStorage(backupPath, { downloadData: !options.metadataOnly });
        await firebaseBackup.backupAuth(backupPath, { downloadData: !options.metadataOnly });
        await firebaseBackup.backupProjectMetadata(backupPath);
        await firebaseBackup.backupInfrastructure(backupPath);

        // Create comprehensive documentation
        spinner.text = 'Creating rebuild documentation...';
        await createComprehensiveRebuildDocs(packagePath);

        // Copy environment template
        spinner.text = 'Creating environment templates...';
        await fs.copy('./env.example', path.join(packagePath, 'env.example'));

        // Create deployment scripts
        spinner.text = 'Creating deployment scripts...';
        await createDeploymentScripts(packagePath);

        // Create package metadata
        await backupManager.createMetadata(packagePath, {
          packageId,
          timestamp: new Date().toISOString(),
          projectId: process.env.FIREBASE_PROJECT_ID,
          type: 'rebuild-package',
          components: {
            firestore: true,
            storage: true,
            auth: true,
            metadata: true,
            documentation: true,
            scripts: true
          }
        });

        console.log(chalk.green(`\n✅ Rebuild package created successfully!`));
        console.log(chalk.green(`📁 Package directory: ${packagePath}`));
        console.log(chalk.cyan(`\n📖 Next steps:`));
        console.log(chalk.gray(`   1. Review the REBUILD_GUIDE.md in the package`));
        console.log(chalk.gray(`   2. Follow the step-by-step instructions`));
        console.log(chalk.gray(`   3. Use the provided scripts to automate deployment`));

      } catch (error) {
        spinner.fail('Package creation failed');
        console.error(chalk.red(`❌ Error creating package: ${error.message}`));
        process.exit(1);
      } finally {
        spinner.stop();
      }

    } catch (error) {
      console.error(chalk.red(`❌ Unexpected error: ${error.message}`));
      process.exit(1);
    }
  });

program
  .command('list')
  .description('List available backups')
  .option('-d, --directory <path>', 'Backup directory', process.env.BACKUP_DIRECTORY || './backups')
  .action(async (options) => {
    try {
      console.log(chalk.blue.bold('🔥 Firebase Disaster Recovery - List Backups'));
      console.log(chalk.gray('==========================================\n'));

      const backupManager = new BackupManager(options.directory);
      const backups = await backupManager.listBackups();

      if (backups.length === 0) {
        console.log(chalk.yellow('No backups found.'));
        return;
      }

      console.log(chalk.green(`Found ${backups.length} backup(s):\n`));
      
      backups.forEach((backup, index) => {
        console.log(chalk.cyan(`${index + 1}. ${backup.id}`));
        console.log(chalk.gray(`   Date: ${backup.timestamp}`));
        console.log(chalk.gray(`   Project: ${backup.projectId}`));
        console.log(chalk.gray(`   Size: ${backup.size}`));
        console.log(chalk.gray(`   Components: ${Object.keys(backup.options).filter(k => backup.options[k]).join(', ')}`));
        console.log('');
      });

    } catch (error) {
      console.error(chalk.red(`❌ Error listing backups: ${error.message}`));
      process.exit(1);
    }
  });

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  console.error(chalk.red(`❌ Uncaught Exception: ${error.message}`));
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error(chalk.red(`❌ Unhandled Rejection at: ${promise}, reason: ${reason}`));
  process.exit(1);
});

program.parse();
