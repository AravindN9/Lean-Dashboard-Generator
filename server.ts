import express from "express";
import { createServer as createViteServer } from "vite";
import { google } from "googleapis";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { BigQuery } from "@google-cloud/bigquery";
import nodemailer from "nodemailer";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '50mb' }));
app.use(cookieParser());

// Logo Generation Endpoint
app.post("/api/brand/generate-logo", async (req, res) => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            text: "A minimalist, modern logo for a web application called 'Lean Dashboard Generator'. The logo should feature a geometric icon representing data visualization or speed (like a stylized bar chart or a lightning bolt merged with a grid). Use a professional color palette of deep charcoal and emerald green. White background. High resolution, vector style, centered.",
          },
        ],
      },
    });

    let base64Image = "";
    if (response.candidates && response.candidates[0].content.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          base64Image = part.inlineData.data;
          break;
        }
      }
    }

    if (!base64Image) throw new Error("No image generated");

    res.json({ imageUrl: `data:image/png;base64,${base64Image}` });
  } catch (error: any) {
    console.error("Logo generation error:", error);
    res.status(500).json({ error: error.message || "Failed to generate logo" });
  }
});

const bigquery = new BigQuery();
const DATASET_ID = "lean_dashboard_generator";

// Initialize BigQuery Dataset and Tables
async function initBigQuery() {
  try {
    const [datasets] = await bigquery.getDatasets();
    if (!datasets.find(d => d.id === DATASET_ID)) {
      await bigquery.createDataset(DATASET_ID);
      console.log(`Dataset ${DATASET_ID} created.`);
    }

    const dataset = bigquery.dataset(DATASET_ID);

    // Dashboards table
    const [dashboardsTables] = await dataset.getTables();
    if (!dashboardsTables.find(t => t.id === "dashboards")) {
      await dataset.createTable("dashboards", {
        schema: [
          { name: "user_email", type: "STRING" },
          { name: "dashboard_name", type: "STRING" },
          { name: "magic_link", type: "STRING" },
          { name: "created_at", type: "TIMESTAMP" },
        ]
      });
      console.log("Table dashboards created.");
    }

    // Feedback table
    if (!dashboardsTables.find(t => t.id === "feedback")) {
      await dataset.createTable("feedback", {
        schema: [
          { name: "user_email", type: "STRING" },
          { name: "user_name", type: "STRING" },
          { name: "score", type: "INTEGER" },
          { name: "comment", type: "STRING" },
          { name: "type", type: "STRING" },
          { name: "created_at", type: "TIMESTAMP" },
        ]
      });
      console.log("Table feedback created.");
    }
  } catch (err: any) {
    if (err.message?.includes("BigQuery API has not been used")) {
      console.error("\n🚀 ACTION REQUIRED: BigQuery API is disabled.");
      console.error("Please enable it here: https://console.developers.google.com/apis/api/bigquery.googleapis.com/overview?project=232163253996\n");
    } else {
      console.error("BigQuery init error:", err);
    }
  }
}

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  `${process.env.APP_URL}/api/auth/callback`
);

const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

// Auth Endpoints
app.get("/api/auth/url", (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
  });
  res.json({ url });
});

app.get("/api/auth/callback", async (req, res) => {
  const { code } = req.query;
  try {
    const { tokens } = await oauth2Client.getToken(code as string);
    oauth2Client.setCredentials(tokens);
    
    const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
    const userInfo = await oauth2.userinfo.get();
    const userEmail = userInfo.data.email?.toLowerCase();

    // Whitelist check
    const whitelist = process.env.ALLOWED_USERS ? process.env.ALLOWED_USERS.split(',').map(e => e.trim().toLowerCase()) : [];
    if (whitelist.length > 0 && userEmail && !whitelist.includes(userEmail)) {
      return res.status(403).send(`
        <html>
          <body style="font-family: sans-serif; padding: 40px; text-align: center;">
            <h1 style="color: #ef4444;">Access Restricted</h1>
            <p>Sorry, the Lean Dashboard Generator is currently in a limited alpha phase.</p>
            <p>Your email (<strong>${userEmail}</strong>) is not on the invited list.</p>
            <a href="/" style="color: #1a1a1a; text-decoration: underline;">Back to Home</a>
          </body>
        </html>
      `);
    }
    
    // Store tokens in a secure cookie
    res.cookie("google_tokens", JSON.stringify(tokens), {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    });

    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. This window should close automatically.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("Auth error:", error);
    res.status(500).send("Authentication failed");
  }
});

app.get("/api/auth/me", async (req, res) => {
  const tokens = req.cookies.google_tokens;
  if (!tokens) return res.status(401).json({ error: "Not authenticated" });
  
  try {
    const parsedTokens = JSON.parse(tokens);
    const auth = new google.auth.OAuth2();
    auth.setCredentials(parsedTokens);
    
    const oauth2 = google.oauth2({ version: "v2", auth });
    const userInfo = await oauth2.userinfo.get();
    
    res.json({ 
      authenticated: true,
      user: {
        email: userInfo.data.email,
        name: userInfo.data.name,
        picture: userInfo.data.picture
      }
    });
  } catch (e) {
    res.status(401).json({ error: "Invalid session" });
  }
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("google_tokens", {
    secure: true,
    sameSite: "none",
  });
  res.json({ success: true });
});

// Dashboard Generation Endpoint
app.post("/api/generate", async (req, res) => {
  const tokens = req.cookies.google_tokens;
  if (!tokens) return res.status(401).json({ error: "Not authenticated" });

  const { fileName, data } = req.body;
  if (!fileName || !data || !Array.isArray(data)) {
    return res.status(400).json({ error: "Missing required data" });
  }

  try {
    const auth = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET
    );
    auth.setCredentials(JSON.parse(tokens));

    const sheets = google.sheets({ version: "v4", auth });
    const drive = google.drive({ version: "v3", auth });
    const oauth2 = google.oauth2({ version: "v2", auth });
    const userInfo = await oauth2.userinfo.get();

    // 1. Create Spreadsheet
    const spreadsheet = await sheets.spreadsheets.create({
      requestBody: {
        properties: {
          title: `Dashboard Data - ${fileName}`,
        },
      },
    });

    const spreadsheetId = spreadsheet.data.spreadsheetId;

    // 2. Upload Data
    await sheets.spreadsheets.values.update({
      spreadsheetId: spreadsheetId!,
      range: "Sheet1!A1",
      valueInputOption: "RAW",
      requestBody: {
        values: data,
      },
    });

    // 3. Set Permissions (Anyone with link can read)
    await drive.permissions.create({
      fileId: spreadsheetId!,
      requestBody: {
        role: "reader",
        type: "anyone",
      },
    });

    // 4. Generate Magic Link with Calculated Fields
    const templateId = "657a2be4-726e-437f-8885-a7a379abe2d9";
    const calculatedFields = [
      { name: "Sales", formula: "Quantity * UnitPrice", type: "NUMBER" },
      { name: "Is Return", formula: "Quantity < 0", type: "BOOLEAN" }
    ];

    let magicLink = `https://lookerstudio.google.com/reporting/create?c.reportId=${templateId}&ds.ds0.connector=googleSheets&ds.ds0.spreadsheetId=${spreadsheetId}&ds.ds0.worksheetId=0`;
    
    calculatedFields.forEach((cf, index) => {
      magicLink += `&ds.ds0.calculatedField.${index}.name=${encodeURIComponent(cf.name)}`;
      magicLink += `&ds.ds0.calculatedField.${index}.formula=${encodeURIComponent(cf.formula)}`;
      magicLink += `&ds.ds0.calculatedField.${index}.type=${cf.type}`;
    });

    // 5. Save to BigQuery
    let savedToHistory = false;
    try {
      await bigquery.dataset(DATASET_ID).table("dashboards").insert([
        {
          user_email: userInfo.data.email.toLowerCase(),
          dashboard_name: fileName,
          magic_link: magicLink,
          created_at: new Date().toISOString(),
        }
      ]);
      console.log(`Successfully saved dashboard to BigQuery for ${userInfo.data.email.toLowerCase()}`);
      savedToHistory = true;
    } catch (bqErr: any) {
      console.error("BigQuery insert error:", bqErr);
      // We don't fail the whole request if BQ fails, but we log it
    }

    res.json({ 
      magicLink, 
      savedToHistory 
    });
  } catch (error: any) {
    console.error("Dashboard generation error:", error);
    res.status(500).json({ error: error.message || "Failed to generate dashboard" });
  }
});

// Fetch User Dashboards
app.get("/api/dashboards", async (req, res) => {
  const tokens = req.cookies.google_tokens;
  if (!tokens) return res.status(401).json({ error: "Not authenticated" });

  try {
    const auth = new google.auth.OAuth2();
    auth.setCredentials(JSON.parse(tokens));
    const oauth2 = google.oauth2({ version: "v2", auth });
    const userInfo = await oauth2.userinfo.get();

    const query = `SELECT * FROM \`${DATASET_ID}.dashboards\` WHERE user_email = @email ORDER BY created_at DESC`;
    const options = {
      query: query,
      params: { email: userInfo.data.email.toLowerCase() },
    };

    const [rows] = await bigquery.query(options);
    console.log(`Fetched ${rows.length} dashboards for ${userInfo.data.email}`);
    res.json(rows);
  } catch (error: any) {
    if (error.message?.includes("BigQuery API has not been used")) {
      console.error("BigQuery API is disabled. Returning empty dashboard list.");
      res.json([]); // Return empty list gracefully
    } else {
      console.error("Fetch dashboards error:", error);
      res.status(500).json({ error: "Failed to fetch dashboards" });
    }
  }
});

// Feedback Endpoint
app.post("/api/feedback", async (req, res) => {
  const tokens = req.cookies.google_tokens;
  if (!tokens) return res.status(401).json({ error: "Not authenticated" });

  const { score, comment, type } = req.body;

  try {
    const auth = new google.auth.OAuth2();
    auth.setCredentials(JSON.parse(tokens));
    const oauth2 = google.oauth2({ version: "v2", auth });
    const userInfo = await oauth2.userinfo.get();

    const userName = userInfo.data.name || "Unknown User";
    const userEmail = userInfo.data.email;

    // 1. Save to BigQuery (Optional - don't fail if API disabled)
    try {
      await bigquery.dataset(DATASET_ID).table("feedback").insert([
        {
          user_email: userEmail,
          user_name: userName,
          score: score || null,
          comment: comment || "",
          type: type || "NPS",
          created_at: new Date().toISOString(),
        }
      ]);
    } catch (bqErr: any) {
      if (bqErr.message?.includes("BigQuery API has not been used")) {
        console.warn("BigQuery API disabled. Feedback not saved to DB, but will try email.");
      } else {
        console.error("BigQuery feedback insert error:", bqErr);
      }
    }

    // 2. Send Email
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: parseInt(process.env.SMTP_PORT || "587"),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body { font-family: 'Inter', -apple-system, sans-serif; background-color: #f5f5f0; padding: 40px; }
            .card { background: white; border-radius: 24px; padding: 40px; max-width: 500px; margin: 0 auto; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #e5e5e0; }
            .header { display: flex; align-items: center; margin-bottom: 24px; gap: 16px; }
            .avatar { width: 48px; height: 48px; background: #1a1a1a; color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 20px; flex-shrink: 0; }
            .user-info { flex: 1; min-width: 0; }
            .user-name { font-weight: 600; color: #1a1a1a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .user-email { font-size: 12px; color: #888; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .score-badge { background: #1a1a1a; color: white; padding: 6px 14px; border-radius: 99px; font-size: 13px; font-weight: bold; flex-shrink: 0; }
            .comment { font-size: 16px; line-height: 1.6; color: #444; font-style: italic; margin-top: 24px; border-left: 3px solid #1a1a1a; padding-left: 16px; }
            .footer { text-align: center; margin-top: 24px; font-size: 11px; color: #aaa; text-transform: uppercase; letter-spacing: 1px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="header">
              <div class="avatar">${userName.charAt(0)}</div>
              <div class="user-info">
                <p class="user-name">${userName}</p>
                <p class="user-email">${userEmail}</p>
              </div>
              ${score !== null ? `<div class="score-badge">${score}/10</div>` : ''}
            </div>
            <div class="comment">
              "${comment || "No comment provided."}"
            </div>
            <div class="footer">
              ${type} Feedback • Lean Dashboard Generator
            </div>
          </div>
        </body>
      </html>
    `;

    const mailOptions = {
      from: `"Lean Dashboard Feedback" <${process.env.SMTP_USER}>`,
      to: process.env.FEEDBACK_RECIPIENT || "aravindnallajerla036@gmail.com",
      subject: `${userName} | ${type} Feedback`,
      text: `User: ${userName} (${userEmail})\nType: ${type}\nScore: ${score || "N/A"}\nFeedback: ${comment}`,
      html: htmlContent,
    };

    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      await transporter.sendMail(mailOptions);
    } else {
      console.log("Email not sent: SMTP credentials missing.");
      console.log("Mail Content:", mailOptions);
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Feedback error:", error);
    res.status(500).json({ error: "Failed to submit feedback" });
  }
});

// Public Testimonials Endpoint
app.get("/api/testimonials", async (req, res) => {
  try {
    const query = `SELECT user_name, score, comment, type, created_at FROM \`${DATASET_ID}.feedback\` WHERE comment != "" ORDER BY created_at DESC LIMIT 6`;
    const [rows] = await bigquery.query({ query });
    res.json(rows);
  } catch (error: any) {
    console.error("Fetch testimonials error:", error);
    res.json([]); // Return empty list gracefully
  }
});

async function startServer() {
  await initBigQuery();

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
