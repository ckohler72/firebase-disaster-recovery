const { BrowserWindow } = require('electron');
const http = require('http');
const url = require('url');
const crypto = require('crypto');

class OAuth2Service {
  constructor() {
    this.authWindow = null;
    this.server = null;
  }

  async authenticateGoogle(options = {}) {
    const port = options.port || 9999;
    const clientId = options.clientId || '764086051850-6qr4p6gpi6hn506pt8ejuq83di341hur.apps.googleusercontent.com';
    const redirectUri = `http://localhost:${port}`;
    const scope = 'openid email https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/firebase';
    
    // Generate state and code verifier for PKCE
    const state = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${clientId}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=code&` +
      `scope=${encodeURIComponent(scope)}&` +
      `state=${state}&` +
      `code_challenge=${codeChallenge}&` +
      `code_challenge_method=S256&` +
      `access_type=offline&` +
      `prompt=consent`;

    return new Promise((resolve, reject) => {
      // Create auth window
      this.authWindow = new BrowserWindow({
        width: 600,
        height: 700,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });

      // Create local server to receive callback
      this.server = http.createServer((req, res) => {
        const parsedUrl = url.parse(req.url, true);
        
        if (parsedUrl.pathname === '/') {
          const code = parsedUrl.query.code;
          const receivedState = parsedUrl.query.state;
          
          if (code && receivedState === state) {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(`
              <html>
                <head><title>Authentication Successful</title></head>
                <body>
                  <h1>Authentication Successful!</h1>
                  <p>You can close this window.</p>
                  <script>setTimeout(() => window.close(), 2000);</script>
                </body>
              </html>
            `);
            
            // Exchange code for tokens
            this.exchangeCodeForTokens(code, codeVerifier, redirectUri, clientId)
              .then(tokens => {
                this.closeAuthWindow();
                if (this.server) {
                  this.server.close();
                  this.server = null;
                }
                resolve({ success: true, tokens });
              })
              .catch(err => {
                this.closeAuthWindow();
                if (this.server) {
                  this.server.close();
                  this.server = null;
                }
                reject(err);
              });
          } else {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication failed</h1>');
            this.closeAuthWindow();
            if (this.server) {
              this.server.close();
              this.server = null;
            }
            reject(new Error('Invalid state or missing code'));
          }
        }
      });

      // Try to bind to port, with error handling
      this.server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          // Port is in use, try alternative port
          const altPort = port === 9999 ? 9997 : port + 1;
          console.log(`Port ${port} in use, trying ${altPort}...`);
          // Close window and server before retrying
          this.closeAuthWindow();
          if (this.server) {
            this.server.close();
            this.server = null;
          }
          // Small delay before retry
          setTimeout(() => {
            this.authenticateGoogle({ ...options, port: altPort })
              .then(resolve)
              .catch(reject);
          }, 100);
          return;
        }
        // Other error - close and reject
        this.closeAuthWindow();
        if (this.server) {
          this.server.close();
          this.server = null;
        }
        reject(new Error(`Failed to start OAuth server: ${err.message}. Please use CLI authentication instead.`));
      });

      this.server.listen(port, 'localhost', () => {
        this.authWindow.loadURL(authUrl);
        this.authWindow.show();
      });

      this.authWindow.on('closed', () => {
        if (this.server) {
          this.server.close();
          this.server = null;
        }
        reject(new Error('Authentication window closed'));
      });
    });
  }

  async exchangeCodeForTokens(code, codeVerifier, redirectUri, clientId) {
    const fetch = require('node-fetch');
    
    const tokenUrl = 'https://oauth2.googleapis.com/token';
    
    try {
      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier
        })
      });

      const responseText = await response.text();
      let errorData;
      
      try {
        errorData = JSON.parse(responseText);
      } catch (e) {
        errorData = { error: responseText };
      }

      if (!response.ok) {
        const errorMessage = errorData.error_description || errorData.error || response.statusText;
        const errorDetails = errorData.error ? ` (${errorData.error})` : '';
        throw new Error(`Token exchange failed: ${errorMessage}${errorDetails}`);
      }

      const tokens = JSON.parse(responseText);
      return tokens;
    } catch (error) {
      // If it's already our formatted error, re-throw it
      if (error.message && error.message.includes('Token exchange failed')) {
        throw error;
      }
      // Otherwise wrap it
      throw new Error(`Token exchange error: ${error.message}`);
    }
  }

  async authenticateFirebase(options = {}) {
    // Firebase uses Google OAuth, so we can reuse the same flow
    // but with Firebase-specific scopes
    const port = options.port || 9998;
    const clientId = options.clientId || '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
    const redirectUri = `http://localhost:${port}`;
    const scope = 'email openid https://www.googleapis.com/auth/cloudplatformprojects.readonly https://www.googleapis.com/auth/firebase https://www.googleapis.com/auth/cloud-platform';
    
    const state = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${clientId}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=code&` +
      `scope=${encodeURIComponent(scope)}&` +
      `state=${state}&` +
      `code_challenge=${codeChallenge}&` +
      `code_challenge_method=S256&` +
      `access_type=offline&` +
      `prompt=consent`;

    return new Promise((resolve, reject) => {
      this.authWindow = new BrowserWindow({
        width: 600,
        height: 700,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });

      this.server = http.createServer((req, res) => {
        const parsedUrl = url.parse(req.url, true);
        
        if (parsedUrl.pathname === '/') {
          const code = parsedUrl.query.code;
          const receivedState = parsedUrl.query.state;
          
          if (code && receivedState === state) {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(`
              <html>
                <head><title>Firebase Authentication Successful</title></head>
                <body>
                  <h1>Firebase Authentication Successful!</h1>
                  <p>You can close this window.</p>
                  <script>setTimeout(() => window.close(), 2000);</script>
                </body>
              </html>
            `);
            
            this.exchangeCodeForTokens(code, codeVerifier, redirectUri, clientId)
              .then(tokens => {
                this.closeAuthWindow();
                if (this.server) {
                  this.server.close();
                  this.server = null;
                }
                resolve({ success: true, tokens });
              })
              .catch(err => {
                this.closeAuthWindow();
                if (this.server) {
                  this.server.close();
                  this.server = null;
                }
                reject(err);
              });
          } else {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication failed</h1>');
            this.closeAuthWindow();
            if (this.server) {
              this.server.close();
              this.server = null;
            }
            reject(new Error('Invalid state or missing code'));
          }
        }
      });

      // Try to bind to port, with error handling
      this.server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          // Port is in use, try alternative port
          const altPort = port === 9998 ? 9996 : port + 1;
          console.log(`Port ${port} in use, trying ${altPort}...`);
          // Close window and server before retrying
          this.closeAuthWindow();
          if (this.server) {
            this.server.close();
            this.server = null;
          }
          // Small delay before retry
          setTimeout(() => {
            this.authenticateFirebase({ ...options, port: altPort })
              .then(resolve)
              .catch(reject);
          }, 100);
          return;
        }
        // Other error - close and reject
        this.closeAuthWindow();
        if (this.server) {
          this.server.close();
          this.server = null;
        }
        reject(new Error(`Failed to start OAuth server: ${err.message}. Please use CLI authentication instead.`));
      });

      this.server.listen(port, 'localhost', () => {
        this.authWindow.loadURL(authUrl);
        this.authWindow.show();
      });

      this.authWindow.on('closed', () => {
        if (this.server) {
          this.server.close();
          this.server = null;
        }
        reject(new Error('Authentication window closed'));
      });
    });
  }

  closeAuthWindow() {
    if (this.authWindow) {
      this.authWindow.close();
      this.authWindow = null;
    }
  }

  async refreshToken(refreshToken, clientId) {
    const fetch = require('node-fetch');
    
    const tokenUrl = 'https://oauth2.googleapis.com/token';
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: clientId,
        grant_type: 'refresh_token'
      })
    });

    if (!response.ok) {
      throw new Error(`Token refresh failed: ${response.statusText}`);
    }

    return await response.json();
  }
}

module.exports = OAuth2Service;

