import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { OAuth2Client } from "google-auth-library";
import cookieSession from "cookie-session";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Google OAuth2 Client Setup
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const APP_URL = process.env.APP_URL;

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !APP_URL) {
  console.error("CRITICAL: Missing required environment variables (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, or APP_URL)");
}

const oauth2Client = new OAuth2Client(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  `${APP_URL}/auth/callback`
);

// Session Middleware
app.use(
  cookieSession({
    name: "session",
    keys: [process.env.SESSION_SECRET || "kanban-secret-key"],
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    secure: true, // Required for SameSite=None
    sameSite: "none", // Required for iframe context
    httpOnly: true,
  })
);

app.use(express.json());

// Auth URL Endpoint
app.get("/api/auth/google", (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !APP_URL) {
    return res.status(500).json({ error: "Server configuration error: Missing Google OAuth credentials or APP_URL." });
  }
  const authorizeUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/tasks"],
    prompt: "consent",
  });
  res.json({ url: authorizeUrl });
});

// OAuth Callback Endpoint
app.get("/auth/callback", async (req, res) => {
  const { code } = req.query;

  if (!code) {
    return res.status(400).send("No code provided");
  }

  try {
    const { tokens } = await oauth2Client.getToken(code as string);
    
    // Return script to notify opener with tokens and close popup
    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ 
                type: 'OAUTH_SUCCESS', 
                tokens: ${JSON.stringify(tokens)} 
              }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. This window should close automatically.</p>
        </body>
      </html>
    `);
  } catch (error: any) {
    console.error("Error exchanging code for tokens:", error?.response?.data || error.message || error);
    res.status(500).send(`Authentication failed: ${error.message}`);
  }
});

// Helper to get tokens from Authorization header
const getTokensFromHeader = (req: express.Request) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  try {
    const tokenStr = authHeader.split(" ")[1];
    return JSON.parse(Buffer.from(tokenStr, 'base64').toString());
  } catch (e) {
    // If it's not a JSON string, it might just be the access token
    return { access_token: authHeader.split(" ")[1] };
  }
};

// Auth Status Check
app.get("/api/auth/status", (req, res) => {
  const tokens = getTokensFromHeader(req);
  res.json({ isAuthenticated: !!tokens });
});

// Fetch Tasks from Google Tasks API
app.get("/api/tasks", async (req, res) => {
  const tokens = getTokensFromHeader(req);
  if (!tokens) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  oauth2Client.setCredentials(tokens);

  try {
    const response = await oauth2Client.request({
      url: "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks",
    });
    res.json(response.data);
  } catch (error: any) {
    const errorData = error?.response?.data || error.message || error;
    console.error("Error fetching tasks:", errorData);
    
    if (error?.response?.status === 403) {
      return res.status(403).json({ 
        error: "Access forbidden. Please ensure the Google Tasks API is enabled in your Google Cloud Console.",
        details: errorData
      });
    }
    
    res.status(500).json({ error: "Failed to fetch tasks", details: errorData });
  }
});

// Update a Task in Google Tasks API
app.patch("/api/tasks/:id", async (req, res) => {
  const { id } = req.params;
  const { status, notes, title } = req.body;

  const tokens = getTokensFromHeader(req);
  console.log(`[PATCH] Updating task ${id}:`, { status, notes, title });

  if (!tokens) {
    console.warn(`[PATCH] Unauthorized attempt to update task ${id}`);
    return res.status(401).json({ error: "Unauthorized" });
  }

  oauth2Client.setCredentials(tokens);

  try {
    const response = await oauth2Client.request({
      url: `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${id}`,
      method: "PATCH",
      data: { status, notes, title },
    });
    console.log(`[PATCH] Task ${id} updated successfully`);
    res.json(response.data);
  } catch (error: any) {
    const errorData = error?.response?.data || error.message;
    console.error(`[PATCH] Error updating task ${id}:`, errorData);
    res.status(500).json({ error: "Failed to update task", details: errorData });
  }
});

// Create a Task in Google Tasks API
app.post("/api/tasks", async (req, res) => {
  const { title, notes, due } = req.body;

  const tokens = getTokensFromHeader(req);
  if (!tokens) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  oauth2Client.setCredentials(tokens);

  try {
    const response = await oauth2Client.request({
      url: "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks",
      method: "POST",
      data: { title, notes, due },
    });
    res.json(response.data);
  } catch (error: any) {
    console.error("Error creating task:", error?.response?.data || error.message);
    res.status(500).json({ error: "Failed to create task" });
  }
});

// Delete a Task in Google Tasks API
app.delete("/api/tasks/:id", async (req, res) => {
  const { id } = req.params;

  const tokens = getTokensFromHeader(req);
  if (!tokens) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  oauth2Client.setCredentials(tokens);

  try {
    await oauth2Client.request({
      url: `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${id}`,
      method: "DELETE",
    });
    res.status(204).send();
  } catch (error: any) {
    console.error("Error deleting task:", error?.response?.data || error.message);
    res.status(500).json({ error: "Failed to delete task" });
  }
});

// Logout
app.post("/api/auth/logout", (req, res) => {
  req.session = null;
  res.json({ success: true });
});

// Vite Middleware Integration
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

setupVite();
