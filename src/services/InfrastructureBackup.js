const fs = require('fs-extra');
const path = require('path');
const { execSync } = require('child_process');

class InfrastructureBackup {
  constructor() {
    this.infrastructureData = {};
  }

  // Helper method to execute gcloud commands with error handling
  async executeGcloudCommand(command, description = '') {
    try {
      return execSync(command, { encoding: 'utf8' });
    } catch (error) {
      console.log(`   ⚠️  ${description}: ${error.message}`);
      throw error;
    }
  }

  async backupInfrastructure(backupPath) {
    const infraPath = path.join(backupPath, 'infrastructure');
    await fs.ensureDir(infraPath);

    console.log('🏗️  Starting comprehensive infrastructure backup...');

    // Backup secrets and environment variables
    await this.backupSecrets(infraPath);
    
    // Backup CDN configuration
    await this.backupCDNConfiguration(infraPath);
    
    // Backup load balancer configuration
    await this.backupLoadBalancerConfiguration(infraPath);
    
    // Backup DNS and domain configuration
    await this.backupDNSConfiguration(infraPath);
    
    // Backup SSL/TLS certificates
    await this.backupSSLConfiguration(infraPath);
    
    // Backup cloud provider configuration
    await this.backupCloudProviderConfiguration(infraPath);
    
    // Create infrastructure as code templates
    await this.createInfrastructureTemplates(infraPath);
    
    // Create comprehensive infrastructure documentation
    await this.createInfrastructureDocumentation(infraPath);

    console.log('✅ Infrastructure backup completed');
  }

  async backupSecrets(infraPath) {
    const secretsPath = path.join(infraPath, 'secrets');
    await fs.ensureDir(secretsPath);

    console.log('   📋 Collecting Secrets configuration from environment...');
    
    // Collect actual secrets from Google Cloud Secret Manager
    const secretsConfig = {
      timestamp: new Date().toISOString(),
      projectId: process.env.FIREBASE_PROJECT_ID,
      secrets: [],
      secretVersions: [],
      iamPolicies: []
    };

    try {
      // Get Secret Manager secrets
      try {
        const secretsOutput = await this.executeGcloudCommand('gcloud secrets list --format="json"', 'Secret Manager');
        const secrets = JSON.parse(secretsOutput);
        secretsConfig.secrets = secrets.map(secret => ({
          name: secret.name,
          createTime: secret.createTime,
          labels: secret.labels || {},
          replication: secret.replication || {},
          topics: secret.topics || []
        }));
      } catch (error) {
        secretsConfig.secrets = "Unable to retrieve secrets - Secret Manager API may not be enabled";
      }

      // Get secret versions for each secret (metadata only, not actual values)
      try {
        if (Array.isArray(secretsConfig.secrets) && secretsConfig.secrets.length > 0) {
          const allVersions = [];
          for (const secret of secretsConfig.secrets.slice(0, 5)) { // Limit to first 5 secrets to avoid timeout
            try {
              const secretName = secret.name.split('/').pop(); // Extract secret name from full path
              const versionsOutput = await this.executeGcloudCommand(`gcloud secrets versions list ${secretName} --format="json"`, `Secret versions for ${secretName}`);
              const versions = JSON.parse(versionsOutput);
              allVersions.push(...versions.map(version => ({
                secretName: secretName,
                name: version.name,
                state: version.state,
                createTime: version.createTime,
                destroyTime: version.destroyTime
              })));
            } catch (versionError) {
              // Skip individual secret version errors
            }
          }
          secretsConfig.secretVersions = allVersions;
        } else {
          secretsConfig.secretVersions = "No secrets found to get versions for";
        }
      } catch (error) {
        secretsConfig.secretVersions = "Unable to retrieve secret versions";
      }

      // Get IAM policies for secrets (sample from first secret)
      try {
        if (Array.isArray(secretsConfig.secrets) && secretsConfig.secrets.length > 0) {
          const firstSecret = secretsConfig.secrets[0];
          const secretName = firstSecret.name.split('/').pop();
          const iamOutput = await this.executeGcloudCommand(`gcloud secrets get-iam-policy ${secretName} --format="json"`, `IAM policy for ${secretName}`);
          const iamPolicy = JSON.parse(iamOutput);
          secretsConfig.iamPolicies = iamPolicy.bindings || [];
        } else {
          secretsConfig.iamPolicies = "No secrets found to get IAM policies for";
        }
      } catch (error) {
        secretsConfig.iamPolicies = "Unable to retrieve secret IAM policies";
      }

    } catch (error) {
      console.log(`   ⚠️  Error collecting Secrets config: ${error.message}`);
      secretsConfig.error = error.message;
    }

    await fs.writeFile(
      path.join(secretsPath, 'secrets-config.txt'),
      `# Secrets Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Secret Manager Secrets (${Array.isArray(secretsConfig.secrets) ? secretsConfig.secrets.length : 'N/A'})
${Array.isArray(secretsConfig.secrets) ? 
  secretsConfig.secrets.map(secret => 
    `- ${secret.name} - Created: ${secret.createTime} - Labels: ${Object.keys(secret.labels).join(', ') || 'None'}`
  ).join('\n') : secretsConfig.secrets}

## Secret Versions (${Array.isArray(secretsConfig.secretVersions) ? secretsConfig.secretVersions.length : 'N/A'})
${Array.isArray(secretsConfig.secretVersions) ? 
  secretsConfig.secretVersions.map(version => 
    `- ${version.name} - State: ${version.state} - Created: ${version.createTime}`
  ).join('\n') : secretsConfig.secretVersions}

## Secret IAM Policies (${Array.isArray(secretsConfig.iamPolicies) ? secretsConfig.iamPolicies.length : 'N/A'})
${Array.isArray(secretsConfig.iamPolicies) ? 
  secretsConfig.iamPolicies.map(binding => 
    `- Role: ${binding.role} - Members: ${binding.members?.join(', ') || 'None'}`
  ).join('\n') : secretsConfig.iamPolicies}

## ⚠️ IMPORTANT SECURITY NOTES
- **Secret values are NOT included** in this backup for security reasons
- **You must manually document actual secret values** in a secure location
- **Use Google Cloud Secret Manager** to store and rotate secrets
- **Never commit secret values** to version control
- **Implement proper access controls** for secret management

## 🔐 Manual Secret Documentation Required
You must manually document the actual values for these secrets in a secure location:

${Array.isArray(secretsConfig.secrets) ? 
  secretsConfig.secrets.map(secret => 
    `- ${secret.name}: [DOCUMENT ACTUAL VALUE SECURELY]`
  ).join('\n') : 'No secrets found'}

## 📋 Secrets Checklist Template

### Database Credentials
- [ ] Primary database connection string
- [ ] Read replica connection strings
- [ ] Database backup credentials
- [ ] Database admin credentials

### Authentication & Security
- [ ] JWT secret keys
- [ ] Session secrets
- [ ] Encryption keys
- [ ] API rate limiting keys

### Third-Party Services
- [ ] Payment processor keys (Stripe, PayPal)
- [ ] Email service keys (SendGrid, AWS SES)
- [ ] SMS service keys (Twilio, AWS SNS)
- [ ] Analytics keys (Google Analytics, Mixpanel)
- [ ] Monitoring keys (DataDog, New Relic, Sentry)

### Cloud Services
- [ ] AWS access keys and secrets
- [ ] Google Cloud service account keys
- [ ] Azure service principal credentials
- [ ] Cloudflare API tokens

### External APIs
- [ ] Social media API keys (Facebook, Twitter, LinkedIn)
- [ ] Maps API keys (Google Maps, Mapbox)
- [ ] Weather API keys
- [ ] News API keys

## 🔒 Security Best Practices
- Use environment-specific secret management
- Implement secret rotation policies
- Use least-privilege access principles
- Monitor secret usage and access
- Never commit secrets to version control
- Use encrypted storage for secret backups
`
    );

    await fs.writeJson(path.join(secretsPath, 'secrets-config.json'), secretsConfig, { spaces: 2 });
    console.log('   🔐 Secrets configuration collected');

    // Create environment template with common variables
    await fs.writeFile(
      path.join(secretsPath, 'env-template.txt'),
      `# Environment Variables Template
# Copy this template and fill in your actual values
# Never commit the filled version to version control

# Application Configuration
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
CORS_ORIGIN=https://yourdomain.com

# Database Configuration
DATABASE_URL=postgresql://username:password@host:port/database
DATABASE_HOST=your-db-host.com
DATABASE_PORT=5432
DATABASE_NAME=your_database
DATABASE_USER=your_user
DATABASE_PASSWORD=your_password
DATABASE_SSL=true

# Redis Configuration
REDIS_URL=redis://username:password@host:port
REDIS_HOST=your-redis-host.com
REDIS_PORT=6379
REDIS_PASSWORD=your_redis_password

# Authentication & Security
JWT_SECRET=your-super-secret-jwt-key-here
JWT_EXPIRES_IN=7d
SESSION_SECRET=your-session-secret-key
ENCRYPTION_KEY=your-encryption-key

# External APIs
STRIPE_SECRET_KEY=sk_live_your_stripe_secret_key
STRIPE_PUBLISHABLE_KEY=pk_live_your_stripe_publishable_key
SENDGRID_API_KEY=SG.your_sendgrid_api_key
GOOGLE_MAPS_API_KEY=AIza_your_google_maps_key
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token

# Cloud Services
AWS_ACCESS_KEY_ID=your_aws_access_key
AWS_SECRET_ACCESS_KEY=your_aws_secret_key
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-s3-bucket-name
GOOGLE_CLOUD_PROJECT_ID=your-gcp-project-id
GOOGLE_CLOUD_KEY_FILE=path/to/service-account.json

# Monitoring & Analytics
SENTRY_DSN=https://your-sentry-dsn@sentry.io/project-id
NEW_RELIC_LICENSE_KEY=your_new_relic_license_key
GOOGLE_ANALYTICS_ID=GA-XXXXXXXXX
MIXPANEL_TOKEN=your_mixpanel_token

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=info
LOG_FORMAT=json
`
    );

    console.log('   🔐 Secrets and environment variables templates created');
  }

  async backupCDNConfiguration(infraPath) {
    const cdnPath = path.join(infraPath, 'cdn');
    await fs.ensureDir(cdnPath);

    console.log('   📋 Collecting CDN configuration from environment...');
    
    // Collect actual CDN configuration
    const cdnConfig = {
      timestamp: new Date().toISOString(),
      projectId: process.env.FIREBASE_PROJECT_ID,
      cloudFrontDistributions: [],
      cloudflareZones: [],
      otherCDNs: []
    };

    try {
      // Check for Google Cloud CDN (Cloud Load Balancing)
      const { execSync } = require('child_process');
      
      try {
        // Get Cloud Load Balancing backends
        const backendsOutput = execSync('gcloud compute backend-services list --format="json"', { encoding: 'utf8' });
        const backends = JSON.parse(backendsOutput);
        
        cdnConfig.googleCloudCDN = {
          backendServices: backends.map(backend => ({
            name: backend.name,
            description: backend.description,
            protocol: backend.protocol,
            port: backend.port,
            healthChecks: backend.healthChecks || []
          }))
        };
      } catch (error) {
        cdnConfig.googleCloudCDN = "Unable to retrieve - check gcloud authentication";
      }

      // Check for CloudFront distributions (if AWS CLI is available)
      try {
        const cloudfrontOutput = execSync('aws cloudfront list-distributions --query "DistributionList.Items[*].{Id:Id,DomainName:DomainName,Status:Status,Origins:Origins}" --output json', { encoding: 'utf8' });
        const distributions = JSON.parse(cloudfrontOutput);
        
        cdnConfig.cloudFrontDistributions = distributions.map(dist => ({
          id: dist.Id,
          domainName: dist.DomainName,
          status: dist.Status,
          origins: dist.Origins?.map(origin => ({
            domainName: origin.DomainName,
            originPath: origin.OriginPath
          })) || []
        }));
      } catch (error) {
        cdnConfig.cloudFrontDistributions = "AWS CLI not available or not authenticated";
      }

      // Check for Cloudflare zones (if Cloudflare API is available)
      try {
        const cfOutput = execSync('curl -s -X GET "https://api.cloudflare.com/client/v4/zones" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"', { encoding: 'utf8' });
        const cfData = JSON.parse(cfOutput);
        
        if (cfData.success) {
          cdnConfig.cloudflareZones = cfData.result.map(zone => ({
            id: zone.id,
            name: zone.name,
            status: zone.status,
            plan: zone.plan?.name
          }));
        }
      } catch (error) {
        cdnConfig.cloudflareZones = "Cloudflare API token not available";
      }

    } catch (error) {
      console.log(`   ⚠️  Error collecting CDN config: ${error.message}`);
      cdnConfig.error = error.message;
    }

    await fs.writeFile(
      path.join(cdnPath, 'cdn-config.txt'),
      `# CDN Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Google Cloud CDN
${typeof cdnConfig.googleCloudCDN === 'string' ? cdnConfig.googleCloudCDN : 
  `Backend Services: ${cdnConfig.googleCloudCDN.backendServices.length}
${cdnConfig.googleCloudCDN.backendServices.map(backend => 
  `- ${backend.name} (${backend.protocol}:${backend.port}) - ${backend.description || 'No description'}`
).join('\n')}`}

## AWS CloudFront Distributions
${typeof cdnConfig.cloudFrontDistributions === 'string' ? cdnConfig.cloudFrontDistributions : 
  cdnConfig.cloudFrontDistributions.length > 0 ? 
  cdnConfig.cloudFrontDistributions.map(dist => 
    `- ${dist.id} (${dist.domainName}) - Status: ${dist.status}`
  ).join('\n') : 'No CloudFront distributions found'}

## Cloudflare Zones
${typeof cdnConfig.cloudflareZones === 'string' ? cdnConfig.cloudflareZones : 
  cdnConfig.cloudflareZones.length > 0 ? 
  cdnConfig.cloudflareZones.map(zone => 
    `- ${zone.name} (${zone.id}) - Status: ${zone.status} - Plan: ${zone.plan}`
  ).join('\n') : 'No Cloudflare zones found'}

## Notes
- This configuration was collected from the live environment
- Some CDN services may require additional authentication
- Check individual service consoles for detailed configuration
`
    );

    await fs.writeJson(path.join(cdnPath, 'cdn-config.json'), cdnConfig, { spaces: 2 });
    console.log('   🌐 CDN configuration collected');
  }

  async backupLoadBalancerConfiguration(infraPath) {
    const lbPath = path.join(infraPath, 'load-balancer');
    await fs.ensureDir(lbPath);

    console.log('   📋 Collecting Load Balancer configuration from environment...');
    
    // Collect actual Load Balancer configuration using gcloud
    const lbConfig = {
      timestamp: new Date().toISOString(),
      projectId: process.env.FIREBASE_PROJECT_ID,
      backendServices: [],
      urlMaps: [],
      targetPools: [],
      forwardingRules: [],
      healthChecks: []
    };

    try {
      const { execSync } = require('child_process');
      
      // Get Backend Services
      try {
        const backendsOutput = execSync('gcloud compute backend-services list --format="json"', { encoding: 'utf8' });
        const backends = JSON.parse(backendsOutput);
        lbConfig.backendServices = backends.map(backend => ({
          name: backend.name,
          description: backend.description,
          protocol: backend.protocol,
          port: backend.port,
          portName: backend.portName,
          timeoutSec: backend.timeoutSec,
          healthChecks: backend.healthChecks || [],
          backends: backend.backends || []
        }));
      } catch (error) {
        lbConfig.backendServices = "Unable to retrieve backend services";
      }

      // Get URL Maps (Load Balancer configurations)
      try {
        const urlMapsOutput = execSync('gcloud compute url-maps list --format="json"', { encoding: 'utf8' });
        const urlMaps = JSON.parse(urlMapsOutput);
        lbConfig.urlMaps = urlMaps.map(urlMap => ({
          name: urlMap.name,
          description: urlMap.description,
          defaultService: urlMap.defaultService,
          hostRules: urlMap.hostRules || [],
          pathMatchers: urlMap.pathMatchers || []
        }));
      } catch (error) {
        lbConfig.urlMaps = "Unable to retrieve URL maps";
      }

      // Get Target Pools
      try {
        const targetPoolsOutput = execSync('gcloud compute target-pools list --format="json"', { encoding: 'utf8' });
        const targetPools = JSON.parse(targetPoolsOutput);
        lbConfig.targetPools = targetPools.map(pool => ({
          name: pool.name,
          description: pool.description,
          region: pool.region,
          instances: pool.instances || [],
          healthChecks: pool.healthChecks || []
        }));
      } catch (error) {
        lbConfig.targetPools = "Unable to retrieve target pools";
      }

      // Get Forwarding Rules
      try {
        const forwardingRulesOutput = execSync('gcloud compute forwarding-rules list --format="json"', { encoding: 'utf8' });
        const forwardingRules = JSON.parse(forwardingRulesOutput);
        lbConfig.forwardingRules = forwardingRules.map(rule => ({
          name: rule.name,
          description: rule.description,
          region: rule.region,
          IPAddress: rule.IPAddress,
          IPProtocol: rule.IPProtocol,
          portRange: rule.portRange,
          target: rule.target,
          loadBalancingScheme: rule.loadBalancingScheme
        }));
      } catch (error) {
        lbConfig.forwardingRules = "Unable to retrieve forwarding rules";
      }

      // Get Health Checks
      try {
        const healthChecksOutput = execSync('gcloud compute health-checks list --format="json"', { encoding: 'utf8' });
        const healthChecks = JSON.parse(healthChecksOutput);
        lbConfig.healthChecks = healthChecks.map(check => ({
          name: check.name,
          description: check.description,
          type: check.type,
          checkIntervalSec: check.checkIntervalSec,
          timeoutSec: check.timeoutSec,
          healthyThreshold: check.healthyThreshold,
          unhealthyThreshold: check.unhealthyThreshold
        }));
      } catch (error) {
        lbConfig.healthChecks = "Unable to retrieve health checks";
      }

    } catch (error) {
      console.log(`   ⚠️  Error collecting Load Balancer config: ${error.message}`);
      lbConfig.error = error.message;
    }

    await fs.writeFile(
      path.join(lbPath, 'load-balancer-config.txt'),
      `# Load Balancer Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Backend Services (${Array.isArray(lbConfig.backendServices) ? lbConfig.backendServices.length : 'N/A'})
${Array.isArray(lbConfig.backendServices) ? 
  lbConfig.backendServices.map(backend => 
    `- ${backend.name} (${backend.protocol}:${backend.port}) - ${backend.description || 'No description'}`
  ).join('\n') : lbConfig.backendServices}

## URL Maps (${Array.isArray(lbConfig.urlMaps) ? lbConfig.urlMaps.length : 'N/A'})
${Array.isArray(lbConfig.urlMaps) ? 
  lbConfig.urlMaps.map(urlMap => 
    `- ${urlMap.name} - Default: ${urlMap.defaultService} - ${urlMap.description || 'No description'}`
  ).join('\n') : lbConfig.urlMaps}

## Target Pools (${Array.isArray(lbConfig.targetPools) ? lbConfig.targetPools.length : 'N/A'})
${Array.isArray(lbConfig.targetPools) ? 
  lbConfig.targetPools.map(pool => 
    `- ${pool.name} (${pool.region}) - ${pool.description || 'No description'}`
  ).join('\n') : lbConfig.targetPools}

## Forwarding Rules (${Array.isArray(lbConfig.forwardingRules) ? lbConfig.forwardingRules.length : 'N/A'})
${Array.isArray(lbConfig.forwardingRules) ? 
  lbConfig.forwardingRules.map(rule => 
    `- ${rule.name} (${rule.region}) - ${rule.IPAddress}:${rule.portRange} - ${rule.description || 'No description'}`
  ).join('\n') : lbConfig.forwardingRules}

## Health Checks (${Array.isArray(lbConfig.healthChecks) ? lbConfig.healthChecks.length : 'N/A'})
${Array.isArray(lbConfig.healthChecks) ? 
  lbConfig.healthChecks.map(check => 
    `- ${check.name} (${check.type}) - ${check.description || 'No description'}`
  ).join('\n') : lbConfig.healthChecks}

## Notes
- This configuration was collected from the live Google Cloud project
- All load balancer components are interconnected
- Check Google Cloud Console for detailed configuration
`
    );

    await fs.writeJson(path.join(lbPath, 'load-balancer-config.json'), lbConfig, { spaces: 2 });
    console.log('   ⚖️  Load balancer configuration collected');
  }

  async backupDNSConfiguration(infraPath) {
    const dnsPath = path.join(infraPath, 'dns');
    await fs.ensureDir(dnsPath);

    console.log('   📋 Collecting DNS configuration from environment...');
    
    // Collect actual DNS configuration
    const dnsConfig = {
      timestamp: new Date().toISOString(),
      projectId: process.env.FIREBASE_PROJECT_ID,
      googleCloudDNS: [],
      cloudflareDNS: [],
      otherDNS: []
    };

    try {
      const { execSync } = require('child_process');
      
      // Check for Google Cloud DNS
      try {
        const dnsZonesOutput = execSync('gcloud dns managed-zones list --format="json"', { encoding: 'utf8' });
        const dnsZones = JSON.parse(dnsZonesOutput);
        
        dnsConfig.googleCloudDNS = dnsZones.map(zone => ({
          name: zone.name,
          dnsName: zone.dnsName,
          description: zone.description,
          nameServers: zone.nameServers || [],
          visibility: zone.visibility
        }));

        // Get DNS records for each zone
        for (const zone of dnsConfig.googleCloudDNS) {
          try {
            const recordsOutput = execSync(`gcloud dns record-sets list --zone=${zone.name} --format="json"`, { encoding: 'utf8' });
            const records = JSON.parse(recordsOutput);
            zone.records = records.map(record => ({
              name: record.name,
              type: record.type,
              ttl: record.ttl,
              rrdatas: record.rrdatas
            }));
          } catch (error) {
            zone.records = "Unable to retrieve records";
          }
        }
      } catch (error) {
        dnsConfig.googleCloudDNS = "Unable to retrieve - check gcloud authentication";
      }

      // Check for Cloudflare DNS (if API token is available)
      try {
        const cfZonesOutput = execSync('curl -s -X GET "https://api.cloudflare.com/client/v4/zones" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"', { encoding: 'utf8' });
        const cfZones = JSON.parse(cfZonesOutput);
        
        if (cfZones.success) {
          dnsConfig.cloudflareDNS = cfZones.result.map(zone => ({
            id: zone.id,
            name: zone.name,
            status: zone.status,
            nameServers: zone.name_servers || []
          }));

          // Get DNS records for each Cloudflare zone
          for (const zone of dnsConfig.cloudflareDNS) {
            try {
              const recordsOutput = execSync(`curl -s -X GET "https://api.cloudflare.com/client/v4/zones/${zone.id}/dns_records" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"`, { encoding: 'utf8' });
              const records = JSON.parse(recordsOutput);
              
              if (records.success) {
                zone.records = records.result.map(record => ({
                  id: record.id,
                  name: record.name,
                  type: record.type,
                  content: record.content,
                  ttl: record.ttl,
                  proxied: record.proxied
                }));
              }
            } catch (error) {
              zone.records = "Unable to retrieve records";
            }
          }
        }
      } catch (error) {
        dnsConfig.cloudflareDNS = "Cloudflare API token not available";
      }

      // Check for AWS Route 53 (if AWS CLI is available)
      try {
        const route53Output = execSync('aws route53 list-hosted-zones --query "HostedZones[*].{Id:Id,Name:Name,ResourceRecordSetCount:ResourceRecordSetCount}" --output json', { encoding: 'utf8' });
        const hostedZones = JSON.parse(route53Output);
        
        dnsConfig.awsRoute53 = hostedZones.map(zone => ({
          id: zone.Id,
          name: zone.Name,
          recordCount: zone.ResourceRecordSetCount
        }));
      } catch (error) {
        dnsConfig.awsRoute53 = "AWS CLI not available or not authenticated";
      }

    } catch (error) {
      console.log(`   ⚠️  Error collecting DNS config: ${error.message}`);
      dnsConfig.error = error.message;
    }

    await fs.writeFile(
      path.join(dnsPath, 'dns-config.txt'),
      `# DNS Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Google Cloud DNS
${typeof dnsConfig.googleCloudDNS === 'string' ? dnsConfig.googleCloudDNS : 
  dnsConfig.googleCloudDNS.length > 0 ? 
  dnsConfig.googleCloudDNS.map(zone => 
    `Zone: ${zone.name} (${zone.dnsName})
  Description: ${zone.description || 'No description'}
  Name Servers: ${zone.nameServers.join(', ')}
  Records: ${Array.isArray(zone.records) ? zone.records.length : 'Unable to retrieve'}
${Array.isArray(zone.records) ? zone.records.slice(0, 5).map(record => 
  `  - ${record.name} ${record.type} ${record.rrdatas.join(', ')}`
).join('\n') : ''}`
  ).join('\n\n') : 'No Google Cloud DNS zones found'}

## Cloudflare DNS
${typeof dnsConfig.cloudflareDNS === 'string' ? dnsConfig.cloudflareDNS : 
  dnsConfig.cloudflareDNS.length > 0 ? 
  dnsConfig.cloudflareDNS.map(zone => 
    `Zone: ${zone.name} (${zone.id})
  Status: ${zone.status}
  Name Servers: ${zone.nameServers.join(', ')}
  Records: ${Array.isArray(zone.records) ? zone.records.length : 'Unable to retrieve'}
${Array.isArray(zone.records) ? zone.records.slice(0, 5).map(record => 
  `  - ${record.name} ${record.type} ${record.content} (TTL: ${record.ttl})`
).join('\n') : ''}`
  ).join('\n\n') : 'No Cloudflare zones found'}

## AWS Route 53
${typeof dnsConfig.awsRoute53 === 'string' ? dnsConfig.awsRoute53 : 
  dnsConfig.awsRoute53.length > 0 ? 
  dnsConfig.awsRoute53.map(zone => 
    `Zone: ${zone.name} (${zone.id}) - ${zone.recordCount} records`
  ).join('\n') : 'No Route 53 hosted zones found'}

## Notes
- This configuration was collected from the live environment
- Some DNS services may require additional authentication
- Check individual service consoles for detailed configuration
`
    );

    await fs.writeJson(path.join(dnsPath, 'dns-config.json'), dnsConfig, { spaces: 2 });
    console.log('   🌍 DNS configuration collected');
  }

  async backupSSLConfiguration(infraPath) {
    const sslPath = path.join(infraPath, 'ssl');
    await fs.ensureDir(sslPath);

    console.log('   📋 Collecting SSL/TLS configuration from environment...');
    
    // Collect actual SSL/TLS configuration using gcloud
    const sslConfig = {
      timestamp: new Date().toISOString(),
      projectId: process.env.FIREBASE_PROJECT_ID,
      sslCertificates: [],
      managedCertificates: [],
      sslPolicies: [],
      targetHttpsProxies: []
    };

    try {
      const { execSync } = require('child_process');
      
      // Get SSL Certificates
      try {
        const sslCertsOutput = execSync('gcloud compute ssl-certificates list --format="json"', { encoding: 'utf8' });
        const sslCerts = JSON.parse(sslCertsOutput);
        sslConfig.sslCertificates = sslCerts.map(cert => ({
          name: cert.name,
          description: cert.description,
          creationTimestamp: cert.creationTimestamp,
          expireTime: cert.expireTime,
          managed: cert.managed,
          selfManaged: cert.selfManaged,
          type: cert.type,
          status: cert.status
        }));
      } catch (error) {
        sslConfig.sslCertificates = "Unable to retrieve SSL certificates";
      }

      // Get Managed Certificates
      try {
        const managedCertsOutput = execSync('gcloud compute ssl-certificates list --filter="managed:*" --format="json"', { encoding: 'utf8' });
        const managedCerts = JSON.parse(managedCertsOutput);
        sslConfig.managedCertificates = managedCerts.map(cert => ({
          name: cert.name,
          description: cert.description,
          domains: cert.managed?.domains || [],
          status: cert.managed?.status,
          expireTime: cert.expireTime,
          creationTimestamp: cert.creationTimestamp
        }));
      } catch (error) {
        sslConfig.managedCertificates = "Unable to retrieve managed certificates";
      }

      // Get SSL Policies
      try {
        const sslPoliciesOutput = execSync('gcloud compute ssl-policies list --format="json"', { encoding: 'utf8' });
        const sslPolicies = JSON.parse(sslPoliciesOutput);
        sslConfig.sslPolicies = sslPolicies.map(policy => ({
          name: policy.name,
          description: policy.description,
          profile: policy.profile,
          minTlsVersion: policy.minTlsVersion,
          customFeatures: policy.customFeatures || []
        }));
      } catch (error) {
        sslConfig.sslPolicies = "Unable to retrieve SSL policies";
      }

      // Get Target HTTPS Proxies
      try {
        const httpsProxiesOutput = execSync('gcloud compute target-https-proxies list --format="json"', { encoding: 'utf8' });
        const httpsProxies = JSON.parse(httpsProxiesOutput);
        sslConfig.targetHttpsProxies = httpsProxies.map(proxy => ({
          name: proxy.name,
          description: proxy.description,
          urlMap: proxy.urlMap,
          sslCertificates: proxy.sslCertificates || [],
          sslPolicy: proxy.sslPolicy
        }));
      } catch (error) {
        sslConfig.targetHttpsProxies = "Unable to retrieve HTTPS proxies";
      }

    } catch (error) {
      console.log(`   ⚠️  Error collecting SSL config: ${error.message}`);
      sslConfig.error = error.message;
    }

    await fs.writeFile(
      path.join(sslPath, 'ssl-config.txt'),
      `# SSL/TLS Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## SSL Certificates (${Array.isArray(sslConfig.sslCertificates) ? sslConfig.sslCertificates.length : 'N/A'})
${Array.isArray(sslConfig.sslCertificates) ? 
  sslConfig.sslCertificates.map(cert => 
    `- ${cert.name} (${cert.type}) - Status: ${cert.status} - Expires: ${cert.expireTime || 'Unknown'}`
  ).join('\n') : sslConfig.sslCertificates}

## Managed Certificates (${Array.isArray(sslConfig.managedCertificates) ? sslConfig.managedCertificates.length : 'N/A'})
${Array.isArray(sslConfig.managedCertificates) ? 
  sslConfig.managedCertificates.map(cert => 
    `- ${cert.name} - Domains: ${cert.domains.join(', ')} - Status: ${cert.status}`
  ).join('\n') : sslConfig.managedCertificates}

## SSL Policies (${Array.isArray(sslConfig.sslPolicies) ? sslConfig.sslPolicies.length : 'N/A'})
${Array.isArray(sslConfig.sslPolicies) ? 
  sslConfig.sslPolicies.map(policy => 
    `- ${policy.name} (${policy.profile}) - Min TLS: ${policy.minTlsVersion}`
  ).join('\n') : sslConfig.sslPolicies}

## Target HTTPS Proxies (${Array.isArray(sslConfig.targetHttpsProxies) ? sslConfig.targetHttpsProxies.length : 'N/A'})
${Array.isArray(sslConfig.targetHttpsProxies) ? 
  sslConfig.targetHttpsProxies.map(proxy => 
    `- ${proxy.name} - URL Map: ${proxy.urlMap} - SSL Policy: ${proxy.sslPolicy || 'None'}`
  ).join('\n') : sslConfig.targetHttpsProxies}

## Notes
- This configuration was collected from the live Google Cloud project
- Check certificate expiration dates regularly
- SSL policies define TLS configuration and cipher suites
- HTTPS proxies connect SSL certificates to load balancers
`
    );

    await fs.writeJson(path.join(sslPath, 'ssl-config.json'), sslConfig, { spaces: 2 });
    console.log('   🔒 SSL/TLS configuration collected');
  }

  async backupCloudProviderConfiguration(infraPath) {
    const cloudPath = path.join(infraPath, 'cloud-provider');
    await fs.ensureDir(cloudPath);

    console.log('   📋 Collecting Cloud Provider configuration from environment...');
    
    // Collect comprehensive Google Cloud project configuration
    const cloudConfig = {
      timestamp: new Date().toISOString(),
      projectId: process.env.FIREBASE_PROJECT_ID,
      projectInfo: {},
      computeInstances: [],
      disks: [],
      snapshots: [],
      networks: [],
      subnets: [],
      firewallRules: [],
      serviceAccounts: [],
      iamPolicies: [],
      apis: [],
      quotas: [],
      cloudStorage: [],
      cloudSQL: [],
      cloudFunctions: [],
      cloudRun: [],
      pubsub: [],
      appEngine: [],
      kubernetes: []
    };

    try {
      const { execSync } = require('child_process');
      
      // Get Project Information
      try {
        const projectOutput = execSync(`gcloud projects describe ${process.env.FIREBASE_PROJECT_ID} --format="json"`, { encoding: 'utf8' });
        const project = JSON.parse(projectOutput);
        cloudConfig.projectInfo = {
          projectId: project.projectId,
          name: project.name,
          projectNumber: project.projectNumber,
          lifecycleState: project.lifecycleState,
          createTime: project.createTime,
          labels: project.labels || {}
        };
      } catch (error) {
        cloudConfig.projectInfo = "Unable to retrieve project information";
      }

      // Get Compute Instances
      try {
        const instancesOutput = execSync('gcloud compute instances list --format="json"', { encoding: 'utf8' });
        const instances = JSON.parse(instancesOutput);
        cloudConfig.computeInstances = instances.map(instance => ({
          name: instance.name,
          zone: instance.zone,
          machineType: instance.machineType,
          status: instance.status,
          creationTimestamp: instance.creationTimestamp,
          labels: instance.labels || {},
          tags: instance.tags?.items || []
        }));
      } catch (error) {
        cloudConfig.computeInstances = "Unable to retrieve compute instances";
      }

      // Get Networks
      try {
        const networksOutput = execSync('gcloud compute networks list --format="json"', { encoding: 'utf8' });
        const networks = JSON.parse(networksOutput);
        cloudConfig.networks = networks.map(network => ({
          name: network.name,
          description: network.description,
          IPv4Range: network.IPv4Range,
          gatewayIPv4: network.gatewayIPv4,
          selfLink: network.selfLink,
          subnetworks: network.subnetworks || []
        }));
      } catch (error) {
        cloudConfig.networks = "Unable to retrieve networks";
      }

      // Get Subnets
      try {
        const subnetsOutput = execSync('gcloud compute networks subnets list --format="json"', { encoding: 'utf8' });
        const subnets = JSON.parse(subnetsOutput);
        cloudConfig.subnets = subnets.map(subnet => ({
          name: subnet.name,
          network: subnet.network,
          region: subnet.region,
          ipCidrRange: subnet.ipCidrRange,
          gatewayAddress: subnet.gatewayAddress,
          description: subnet.description
        }));
      } catch (error) {
        cloudConfig.subnets = "Unable to retrieve subnets";
      }

      // Get Firewall Rules
      try {
        const firewallOutput = execSync('gcloud compute firewall-rules list --format="json"', { encoding: 'utf8' });
        const firewallRules = JSON.parse(firewallOutput);
        cloudConfig.firewallRules = firewallRules.map(rule => ({
          name: rule.name,
          description: rule.description,
          direction: rule.direction,
          priority: rule.priority,
          sourceRanges: rule.sourceRanges || [],
          destinationRanges: rule.destinationRanges || [],
          allowed: rule.allowed || [],
          denied: rule.denied || [],
          targetTags: rule.targetTags || [],
          sourceTags: rule.sourceTags || []
        }));
      } catch (error) {
        cloudConfig.firewallRules = "Unable to retrieve firewall rules";
      }

      // Get Service Accounts
      try {
        const serviceAccountsOutput = execSync('gcloud iam service-accounts list --format="json"', { encoding: 'utf8' });
        const serviceAccounts = JSON.parse(serviceAccountsOutput);
        cloudConfig.serviceAccounts = serviceAccounts.map(sa => ({
          name: sa.name,
          email: sa.email,
          displayName: sa.displayName,
          description: sa.description,
          disabled: sa.disabled
        }));
      } catch (error) {
        cloudConfig.serviceAccounts = "Unable to retrieve service accounts";
      }

      // Get IAM Policies
      try {
        const iamOutput = execSync(`gcloud projects get-iam-policy ${process.env.FIREBASE_PROJECT_ID} --format="json"`, { encoding: 'utf8' });
        const iamPolicy = JSON.parse(iamOutput);
        cloudConfig.iamPolicies = iamPolicy.bindings || [];
      } catch (error) {
        cloudConfig.iamPolicies = "Unable to retrieve IAM policies";
      }

      // Get Enabled APIs
      try {
        const apisOutput = execSync('gcloud services list --enabled --format="json"', { encoding: 'utf8' });
        const apis = JSON.parse(apisOutput);
        cloudConfig.apis = apis.map(api => ({
          name: api.name,
          title: api.title,
          description: api.description
        }));
      } catch (error) {
        cloudConfig.apis = "Unable to retrieve enabled APIs";
      }

      // Get Quotas
      try {
        const quotasOutput = execSync('gcloud compute project-info describe --format="json"', { encoding: 'utf8' });
        const quotas = JSON.parse(quotasOutput);
        cloudConfig.quotas = quotas.quotas || [];
      } catch (error) {
        cloudConfig.quotas = "Unable to retrieve quotas";
      }

      // Get Disks
      try {
        const disksOutput = execSync('gcloud compute disks list --format="json"', { encoding: 'utf8' });
        const disks = JSON.parse(disksOutput);
        cloudConfig.disks = disks.map(disk => ({
          name: disk.name,
          zone: disk.zone,
          size: disk.sizeGb,
          type: disk.type,
          status: disk.status,
          sourceImage: disk.sourceImage,
          sourceSnapshot: disk.sourceSnapshot
        }));
      } catch (error) {
        cloudConfig.disks = "Unable to retrieve disks";
      }

      // Get Snapshots
      try {
        const snapshotsOutput = execSync('gcloud compute snapshots list --format="json"', { encoding: 'utf8' });
        const snapshots = JSON.parse(snapshotsOutput);
        cloudConfig.snapshots = snapshots.map(snapshot => ({
          name: snapshot.name,
          sourceDisk: snapshot.sourceDisk,
          status: snapshot.status,
          creationTimestamp: snapshot.creationTimestamp,
          diskSizeGb: snapshot.diskSizeGb
        }));
      } catch (error) {
        cloudConfig.snapshots = "Unable to retrieve snapshots";
      }

      // Get Cloud Storage Buckets
      try {
        const storageOutput = execSync('gcloud storage buckets list --format="json"', { encoding: 'utf8' });
        const buckets = JSON.parse(storageOutput);
        cloudConfig.cloudStorage = buckets.map(bucket => ({
          name: bucket.name,
          location: bucket.location,
          storageClass: bucket.storageClass,
          timeCreated: bucket.timeCreated,
          updated: bucket.updated,
          lifecycle: bucket.lifecycle || {}
        }));
      } catch (error) {
        cloudConfig.cloudStorage = "Unable to retrieve storage buckets";
      }

      // Get Cloud SQL Instances
      try {
        const sqlOutput = execSync('gcloud sql instances list --format="json"', { encoding: 'utf8' });
        const sqlInstances = JSON.parse(sqlOutput);
        cloudConfig.cloudSQL = sqlInstances.map(instance => ({
          name: instance.name,
          databaseVersion: instance.databaseVersion,
          region: instance.region,
          state: instance.state,
          settings: {
            tier: instance.settings?.tier,
            dataDiskSizeGb: instance.settings?.dataDiskSizeGb,
            dataDiskType: instance.settings?.dataDiskType,
            backupConfiguration: instance.settings?.backupConfiguration || {}
          }
        }));
      } catch (error) {
        cloudConfig.cloudSQL = "Unable to retrieve Cloud SQL instances";
      }

      // Get Cloud Functions
      try {
        const functionsOutput = execSync('gcloud functions list --format="json"', { encoding: 'utf8' });
        const functions = JSON.parse(functionsOutput);
        cloudConfig.cloudFunctions = functions.map(func => ({
          name: func.name,
          status: func.status,
          trigger: func.trigger?.eventType || 'HTTP',
          runtime: func.runtime,
          entryPoint: func.entryPoint,
          sourceArchiveUrl: func.sourceArchiveUrl,
          httpsTrigger: func.httpsTrigger?.url
        }));
      } catch (error) {
        cloudConfig.cloudFunctions = "Unable to retrieve Cloud Functions";
      }

      // Get Cloud Run Services
      try {
        const runOutput = execSync('gcloud run services list --format="json"', { encoding: 'utf8' });
        const runServices = JSON.parse(runOutput);
        cloudConfig.cloudRun = runServices.map(service => ({
          name: service.metadata?.name,
          region: service.metadata?.region,
          status: service.status?.conditions?.[0]?.status,
          url: service.status?.url,
          image: service.spec?.template?.spec?.containers?.[0]?.image,
          cpu: service.spec?.template?.spec?.containers?.[0]?.resources?.limits?.cpu,
          memory: service.spec?.template?.spec?.containers?.[0]?.resources?.limits?.memory
        }));
      } catch (error) {
        cloudConfig.cloudRun = "Unable to retrieve Cloud Run services";
      }

      // Get Pub/Sub Topics and Subscriptions
      try {
        const topicsOutput = execSync('gcloud pubsub topics list --format="json"', { encoding: 'utf8' });
        const topics = JSON.parse(topicsOutput);
        
        const subscriptionsOutput = execSync('gcloud pubsub subscriptions list --format="json"', { encoding: 'utf8' });
        const subscriptions = JSON.parse(subscriptionsOutput);
        
        cloudConfig.pubsub = {
          topics: topics.map(topic => ({
            name: topic.name,
            messageRetentionDuration: topic.messageRetentionDuration
          })),
          subscriptions: subscriptions.map(sub => ({
            name: sub.name,
            topic: sub.topic,
            ackDeadlineSeconds: sub.ackDeadlineSeconds,
            messageRetentionDuration: sub.messageRetentionDuration
          }))
        };
      } catch (error) {
        cloudConfig.pubsub = "Unable to retrieve Pub/Sub configuration";
      }

      // Get App Engine Services
      try {
        const appServicesOutput = execSync('gcloud app services list --format="json"', { encoding: 'utf8' });
        const appServices = JSON.parse(appServicesOutput);
        
        const appVersionsOutput = execSync('gcloud app versions list --format="json"', { encoding: 'utf8' });
        const appVersions = JSON.parse(appVersionsOutput);
        
        cloudConfig.appEngine = {
          services: appServices.map(service => ({
            id: service.id,
            name: service.name
          })),
          versions: appVersions.map(version => ({
            id: version.id,
            service: version.service,
            runtime: version.runtime,
            servingStatus: version.servingStatus,
            createdBy: version.createdBy
          }))
        };
      } catch (error) {
        cloudConfig.appEngine = "Unable to retrieve App Engine configuration";
      }

      // Get Kubernetes Clusters
      try {
        const clustersOutput = execSync('gcloud container clusters list --format="json"', { encoding: 'utf8' });
        const clusters = JSON.parse(clustersOutput);
        cloudConfig.kubernetes = clusters.map(cluster => ({
          name: cluster.name,
          location: cluster.location,
          status: cluster.status,
          nodeCount: cluster.currentNodeCount,
          version: cluster.currentMasterVersion,
          nodeVersion: cluster.currentNodeVersion,
          nodePools: cluster.nodePools?.map(pool => ({
            name: pool.name,
            nodeCount: pool.initialNodeCount,
            machineType: pool.config?.machineType,
            diskSizeGb: pool.config?.diskSizeGb
          })) || []
        }));
      } catch (error) {
        cloudConfig.kubernetes = "Unable to retrieve Kubernetes clusters";
      }

    } catch (error) {
      console.log(`   ⚠️  Error collecting Cloud Provider config: ${error.message}`);
      cloudConfig.error = error.message;
    }

    await fs.writeFile(
      path.join(cloudPath, 'cloud-provider-config.txt'),
      `# Cloud Provider Configuration - ${process.env.FIREBASE_PROJECT_ID}
Generated: ${new Date().toISOString()}

## Project Information
${typeof cloudConfig.projectInfo === 'string' ? cloudConfig.projectInfo : 
  `- Project ID: ${cloudConfig.projectInfo.projectId}
- Project Name: ${cloudConfig.projectInfo.name}
- Project Number: ${cloudConfig.projectInfo.projectNumber}
- State: ${cloudConfig.projectInfo.lifecycleState}
- Created: ${cloudConfig.projectInfo.createTime}`}

## Compute Instances (${Array.isArray(cloudConfig.computeInstances) ? cloudConfig.computeInstances.length : 'N/A'})
${Array.isArray(cloudConfig.computeInstances) ? 
  cloudConfig.computeInstances.map(instance => 
    `- ${instance.name} (${instance.zone}) - ${instance.machineType} - Status: ${instance.status}`
  ).join('\n') : cloudConfig.computeInstances}

## Networks (${Array.isArray(cloudConfig.networks) ? cloudConfig.networks.length : 'N/A'})
${Array.isArray(cloudConfig.networks) ? 
  cloudConfig.networks.map(network => 
    `- ${network.name} - ${network.IPv4Range} - Gateway: ${network.gatewayIPv4}`
  ).join('\n') : cloudConfig.networks}

## Subnets (${Array.isArray(cloudConfig.subnets) ? cloudConfig.subnets.length : 'N/A'})
${Array.isArray(cloudConfig.subnets) ? 
  cloudConfig.subnets.map(subnet => 
    `- ${subnet.name} (${subnet.region}) - ${subnet.ipCidrRange} - Gateway: ${subnet.gatewayAddress}`
  ).join('\n') : cloudConfig.subnets}

## Firewall Rules (${Array.isArray(cloudConfig.firewallRules) ? cloudConfig.firewallRules.length : 'N/A'})
${Array.isArray(cloudConfig.firewallRules) ? 
  cloudConfig.firewallRules.map(rule => 
    `- ${rule.name} (${rule.direction}) - Priority: ${rule.priority} - ${rule.description || 'No description'}`
  ).join('\n') : cloudConfig.firewallRules}

## Service Accounts (${Array.isArray(cloudConfig.serviceAccounts) ? cloudConfig.serviceAccounts.length : 'N/A'})
${Array.isArray(cloudConfig.serviceAccounts) ? 
  cloudConfig.serviceAccounts.map(sa => 
    `- ${sa.name} (${sa.email}) - ${sa.displayName || 'No display name'}`
  ).join('\n') : cloudConfig.serviceAccounts}

## Disks (${Array.isArray(cloudConfig.disks) ? cloudConfig.disks.length : 'N/A'})
${Array.isArray(cloudConfig.disks) ? 
  cloudConfig.disks.map(disk => 
    `- ${disk.name} (${disk.zone}) - ${disk.size}GB ${disk.type} - Status: ${disk.status}`
  ).join('\n') : cloudConfig.disks}

## Snapshots (${Array.isArray(cloudConfig.snapshots) ? cloudConfig.snapshots.length : 'N/A'})
${Array.isArray(cloudConfig.snapshots) ? 
  cloudConfig.snapshots.map(snapshot => 
    `- ${snapshot.name} - ${snapshot.diskSizeGb}GB - Status: ${snapshot.status}`
  ).join('\n') : cloudConfig.snapshots}

## Cloud Storage Buckets (${Array.isArray(cloudConfig.cloudStorage) ? cloudConfig.cloudStorage.length : 'N/A'})
${Array.isArray(cloudConfig.cloudStorage) ? 
  cloudConfig.cloudStorage.map(bucket => 
    `- ${bucket.name} (${bucket.location}) - ${bucket.storageClass} - Created: ${bucket.timeCreated}`
  ).join('\n') : cloudConfig.cloudStorage}

## Cloud SQL Instances (${Array.isArray(cloudConfig.cloudSQL) ? cloudConfig.cloudSQL.length : 'N/A'})
${Array.isArray(cloudConfig.cloudSQL) ? 
  cloudConfig.cloudSQL.map(instance => 
    `- ${instance.name} (${instance.region}) - ${instance.databaseVersion} - ${instance.settings.tier} - Status: ${instance.state}`
  ).join('\n') : cloudConfig.cloudSQL}

## Cloud Functions (${Array.isArray(cloudConfig.cloudFunctions) ? cloudConfig.cloudFunctions.length : 'N/A'})
${Array.isArray(cloudConfig.cloudFunctions) ? 
  cloudConfig.cloudFunctions.map(func => 
    `- ${func.name} (${func.runtime}) - ${func.trigger} - Status: ${func.status}`
  ).join('\n') : cloudConfig.cloudFunctions}

## Cloud Run Services (${Array.isArray(cloudConfig.cloudRun) ? cloudConfig.cloudRun.length : 'N/A'})
${Array.isArray(cloudConfig.cloudRun) ? 
  cloudConfig.cloudRun.map(service => 
    `- ${service.name} (${service.region}) - ${service.image} - Status: ${service.status}`
  ).join('\n') : cloudConfig.cloudRun}

## Pub/Sub Configuration
${typeof cloudConfig.pubsub === 'string' ? cloudConfig.pubsub : 
  `Topics: ${cloudConfig.pubsub.topics?.length || 0}
${cloudConfig.pubsub.topics?.map(topic => `- ${topic.name}`).join('\n') || 'No topics'}
Subscriptions: ${cloudConfig.pubsub.subscriptions?.length || 0}
${cloudConfig.pubsub.subscriptions?.map(sub => `- ${sub.name} → ${sub.topic}`).join('\n') || 'No subscriptions'}`}

## App Engine Configuration
${typeof cloudConfig.appEngine === 'string' ? cloudConfig.appEngine : 
  `Services: ${cloudConfig.appEngine.services?.length || 0}
${cloudConfig.appEngine.services?.map(service => `- ${service.name}`).join('\n') || 'No services'}
Versions: ${cloudConfig.appEngine.versions?.length || 0}
${cloudConfig.appEngine.versions?.map(version => `- ${version.id} (${version.service}) - ${version.runtime} - ${version.servingStatus}`).join('\n') || 'No versions'}`}

## Kubernetes Clusters (${Array.isArray(cloudConfig.kubernetes) ? cloudConfig.kubernetes.length : 'N/A'})
${Array.isArray(cloudConfig.kubernetes) ? 
  cloudConfig.kubernetes.map(cluster => 
    `- ${cluster.name} (${cluster.location}) - ${cluster.nodeCount} nodes - ${cluster.version} - Status: ${cluster.status}`
  ).join('\n') : cloudConfig.kubernetes}

## Enabled APIs (${Array.isArray(cloudConfig.apis) ? cloudConfig.apis.length : 'N/A'})
${Array.isArray(cloudConfig.apis) ? 
  cloudConfig.apis.slice(0, 10).map(api => 
    `- ${api.name} - ${api.title}`
  ).join('\n') + (cloudConfig.apis.length > 10 ? `\n... and ${cloudConfig.apis.length - 10} more APIs` : '') : cloudConfig.apis}

## Notes
- This configuration was collected from the live Google Cloud project
- All resources are interconnected and should be considered together
- Check Google Cloud Console for detailed configuration and monitoring
- This includes comprehensive coverage of all major Google Cloud services
`
    );

    await fs.writeJson(path.join(cloudPath, 'cloud-provider-config.json'), cloudConfig, { spaces: 2 });
    console.log('   ☁️  Cloud provider configuration collected');
  }

  async createInfrastructureTemplates(infraPath) {
    const templatesPath = path.join(infraPath, 'templates');
    await fs.ensureDir(templatesPath);

    // Docker Compose template
    const dockerComposeTemplate = `version: '3.8'

services:
  web:
    image: your-app:latest
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=\${DATABASE_URL}
      - REDIS_URL=\${REDIS_URL}
    depends_on:
      - database
      - redis
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  database:
    image: postgres:15
    environment:
      - POSTGRES_DB=\${POSTGRES_DB}
      - POSTGRES_USER=\${POSTGRES_USER}
      - POSTGRES_PASSWORD=\${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER} -d \${POSTGRES_DB}"]
      interval: 30s
      timeout: 10s
      retries: 3

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass \${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "redis-cli", "--raw", "incr", "ping"]
      interval: 30s
      timeout: 10s
      retries: 3

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - web
    restart: unless-stopped

volumes:
  postgres_data:
  redis_data:
`;

    await fs.writeFile(path.join(templatesPath, 'docker-compose.yml'), dockerComposeTemplate);

    // Kubernetes deployment template
    const k8sTemplate = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: your-app
  labels:
    app: your-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: your-app
  template:
    metadata:
      labels:
        app: your-app
    spec:
      containers:
      - name: your-app
        image: your-app:latest
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: database-url
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5

---
apiVersion: v1
kind: Service
metadata:
  name: your-app-service
spec:
  selector:
    app: your-app
  ports:
  - protocol: TCP
    port: 80
    targetPort: 3000
  type: LoadBalancer

---
apiVersion: v1
kind: Secret
metadata:
  name: app-secrets
type: Opaque
data:
  database-url: <base64-encoded-database-url>
  redis-url: <base64-encoded-redis-url>
`;

    await fs.writeFile(path.join(templatesPath, 'kubernetes-deployment.yaml'), k8sTemplate);

    // Terraform template
    const terraformTemplate = `# Terraform configuration for infrastructure
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# VPC
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "main-vpc"
    Environment = var.environment
  }
}

# Internet Gateway
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "main-igw"
    Environment = var.environment
  }
}

# Public Subnets
resource "aws_subnet" "public" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.\${count.index + 1}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  map_public_ip_on_launch = true

  tags = {
    Name = "public-subnet-\${count.index + 1}"
    Environment = var.environment
  }
}

# Private Subnets
resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.\${count.index + 10}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name = "private-subnet-\${count.index + 1}"
    Environment = var.environment
  }
}

# Application Load Balancer
resource "aws_lb" "main" {
  name               = "main-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id

  tags = {
    Name = "main-alb"
    Environment = var.environment
  }
}

# Security Groups
resource "aws_security_group" "alb" {
  name_prefix = "alb-"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "alb-sg"
    Environment = var.environment
  }
}

# Variables
variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

# Data sources
data "aws_availability_zones" "available" {
  state = "available"
}
`;

    await fs.writeFile(path.join(templatesPath, 'terraform-main.tf'), terraformTemplate);

    console.log('   📋 Infrastructure as Code templates created');
  }

  async createInfrastructureDocumentation(infraPath) {
    const docsPath = path.join(infraPath, 'documentation');
    await fs.ensureDir(docsPath);

    const infrastructureGuide = `# Complete Infrastructure Rebuild Guide

## 🎯 Overview
This guide provides step-by-step instructions to rebuild your entire infrastructure stack from scratch.

## 📋 Pre-Rebuild Checklist

### Documentation Review
- [ ] Review all configuration templates
- [ ] Verify infrastructure requirements
- [ ] Check resource quotas and limits
- [ ] Validate security requirements

### Access Preparation
- [ ] Set up cloud provider accounts
- [ ] Configure authentication credentials
- [ ] Prepare domain and DNS access
- [ ] Gather SSL certificates

## 🚀 Rebuild Process

### Phase 1: Cloud Infrastructure Setup
1. **Create Cloud Accounts**
   - Set up AWS/GCP/Azure accounts
   - Configure billing and alerts
   - Set up IAM/access control

2. **Network Configuration**
   - Create VPC/virtual networks
   - Set up subnets and routing
   - Configure security groups/firewalls
   - Set up load balancers

3. **Compute Resources**
   - Launch virtual machines
   - Configure auto-scaling groups
   - Set up container orchestration
   - Install monitoring agents

### Phase 2: Application Infrastructure
1. **Database Setup**
   - Create managed database instances
   - Configure read replicas
   - Set up backup policies
   - Configure connection pooling

2. **Caching Layer**
   - Set up Redis/ElastiCache
   - Configure cache policies
   - Set up cache invalidation
   - Monitor cache performance

3. **Storage Configuration**
   - Set up object storage buckets
   - Configure CDN distribution
   - Set up backup storage
   - Configure access policies

### Phase 3: Security & Monitoring
1. **SSL/TLS Setup**
   - Install SSL certificates
   - Configure certificate auto-renewal
   - Set up security headers
   - Enable HSTS

2. **Monitoring Configuration**
   - Set up application monitoring
   - Configure log aggregation
   - Set up alerting rules
   - Configure dashboards

3. **Security Hardening**
   - Configure firewall rules
   - Set up intrusion detection
   - Enable audit logging
   - Configure backup encryption

## 🔧 Automation Scripts

### Infrastructure as Code
- Use Terraform templates for cloud resources
- Use Docker Compose for local development
- Use Kubernetes manifests for container orchestration
- Use Ansible for configuration management

### Deployment Automation
- Set up CI/CD pipelines
- Configure automated testing
- Set up blue-green deployments
- Configure rollback procedures

## 📊 Post-Rebuild Validation

### Functionality Testing
- [ ] Test all application endpoints
- [ ] Verify database connectivity
- [ ] Test file upload/download
- [ ] Verify email delivery

### Performance Testing
- [ ] Load test critical endpoints
- [ ] Verify cache performance
- [ ] Test database performance
- [ ] Monitor resource utilization

### Security Testing
- [ ] Run security scans
- [ ] Test SSL configuration
- [ ] Verify access controls
- [ ] Test backup procedures

## 🆘 Troubleshooting Guide

### Common Issues
1. **DNS Resolution Problems**
   - Check DNS records
   - Verify nameserver configuration
   - Test DNS propagation

2. **SSL Certificate Issues**
   - Verify certificate installation
   - Check certificate chain
   - Test SSL configuration

3. **Database Connection Issues**
   - Check security groups
   - Verify connection strings
   - Test network connectivity

4. **Load Balancer Issues**
   - Check health checks
   - Verify target group configuration
   - Test failover scenarios

## 📞 Support Contacts

### Cloud Providers
- AWS Support: https://aws.amazon.com/support/
- Google Cloud Support: https://cloud.google.com/support/
- Azure Support: https://azure.microsoft.com/support/

### Third-Party Services
- Domain Registrar Support
- SSL Certificate Provider Support
- Monitoring Service Support
- CDN Provider Support

---
*This infrastructure guide was generated by Firebase Disaster Recovery Tool*
`;

    await fs.writeFile(path.join(docsPath, 'INFRASTRUCTURE_REBUILD_GUIDE.md'), infrastructureGuide);

    console.log('   📚 Infrastructure documentation created');
  }
}

module.exports = InfrastructureBackup;