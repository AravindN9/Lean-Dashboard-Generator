# Engineering Documentation: Lean Dashboard Generator

## 1. System Architecture (HLD)

The application follows a modern full-stack architecture leveraging Google Cloud Platform (GCP) services for scalability and security.

### 1.1 Tech Stack
- **Frontend**: React 18, Tailwind CSS, Framer Motion, Lucide Icons.
- **Backend**: Node.js (Express), TypeScript.
- **Database**: Google BigQuery (Serverless Data Warehouse).
- **Storage/Compute**: Google Sheets API, Google Drive API.
- **Visualization**: Looker Studio (via Magic Link API).
- **Auth**: Google OAuth 2.0.

### 1.2 High-Level Diagram
```mermaid
graph TD
    User[User Browser] <--> App[Express/React App]
    App <--> OAuth[Google OAuth 2.0]
    App <--> Sheets[Google Sheets API]
    App <--> Drive[Google Drive API]
    App <--> BQ[Google BigQuery]
    App -- Magic Link --> Looker[Looker Studio]
```

## 2. Data Flow

### 2.1 Dashboard Generation Flow
1. **Upload**: User uploads CSV via Frontend.
2. **Parse**: Frontend parses CSV to JSON and sends to `/api/generate`.
3. **Storage**: Backend creates a new Google Sheet via Sheets API and populates it.
4. **Permissions**: Backend sets Sheet permissions to "Anyone with link" via Drive API.
5. **Logic**: Backend constructs a Looker Studio "Create" URL (Magic Link) with:
    - `reportId`: Template reference.
    - `spreadsheetId`: The newly created data source.
    - `calculatedFields`: Injected business logic (e.g., Sales = Qty * Price).
6. **Persistence**: Metadata (Name, Link, Timestamp) is saved to BigQuery.
7. **Redirect**: Frontend receives the link and opens it in a new tab.

## 3. User Flows

### 3.1 Authentication Flow
- User clicks "Login with Google".
- Redirect to Google Consent Screen (Scopes: Email, Profile, Sheets, Drive).
- Callback receives Auth Code.
- Backend exchanges Code for Tokens and stores them in a secure `httpOnly` cookie.

### 3.2 Feedback Flow
- User submits NPS or Comment.
- Backend saves feedback to BigQuery `feedback` table.
- Backend triggers HTML email via Nodemailer with a styled testimonial card.
- Frontend refreshes the public testimonials section.

## 4. Low-Level Design (LLD)

### 4.1 Database Schema (BigQuery)
- **Table: `dashboards`**
    - `user_email` (STRING): Primary identifier.
    - `dashboard_name` (STRING): User-provided file name.
    - `magic_link` (STRING): The generated Looker Studio URL.
    - `created_at` (TIMESTAMP): Generation time.
- **Table: `feedback`**
    - `user_name` (STRING): Display name.
    - `user_email` (STRING): For internal tracking.
    - `score` (INTEGER): NPS 0-10.
    - `comment` (STRING): Qualitative feedback.
    - `type` (STRING): 'NPS' or 'Detailed'.

### 4.2 Security Considerations
- **Token Storage**: Tokens are never exposed to client-side JS.
- **Data Isolation**: BigQuery queries are strictly filtered by `user_email` from the verified OAuth session.
- **API Limits**: Rate limiting implemented on the generation endpoint to prevent abuse.
