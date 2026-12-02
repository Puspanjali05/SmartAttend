# SmartAttend – OUTR

**Multi-Factor Web-Based Attendance System for Preventing Proxy Attendance**  
Designed for **Odisha University of Technology and Research (OUTR), Bhubaneswar, Odisha, India**.

---

## Architecture & Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons, Recharts, `qrcode`, `jsqr`, `jspdf` + `jspdf-autotable`.
- **Backend**: Node.js, Express.js, RESTful APIs, Dual JWT + Firebase Auth Verification, Role-Based Access Control (`ADMIN`, `TEACHER`, `STUDENT`), `bcryptjs`, `express-rate-limit`.
- **Database**: Cloud SQL for PostgreSQL + Drizzle ORM (`src/db/schema.ts`, `src/db/drizzle.config.ts`).

---

## Multi-Factor Anti-Proxy Verification Engine

Every attendance check-in enforces **8 backend validation checks** across four independent factors before persisting to PostgreSQL:

1. **Dynamic Rotating QR Code (`/api/attendance/scan-qr`)**:
   - Cryptographically secure 256-bit tokens generated via `crypto.randomBytes`.
   - Short-lived expiration and automatic screen rotation (default 20s).
   - One-time claim nonce (`qr_token_claims`) bound per student/token to block screenshot sharing and replay attacks.
2. **Facial Biometric Recognition (`/api/attendance/verify-face`)**:
   - Browser extracts a 64-dimensional normalized spatial-spectral facial descriptor vector (`src/lib/faceVision.ts`) without transmitting or storing raw photographs.
   - Backend computes Cosine Similarity & Euclidean Distance against the student's enrolled descriptor (`face_enrollments`).
   - Requires explicit biometric consent and supports instant user-initiated deletion (`DELETE /api/student/face-enrollment`).
3. **Randomized Liveness Detection (`/api/attendance/verify-liveness`)**:
   - Server issues randomized challenges (`BLINK`, `TURN_LEFT`, `TURN_RIGHT`).
   - Client analyzes consecutive video frames for eye-band contrast dips, directional head yaw shifts, and inter-frame micro-motion variance to deter static photos.
   - **Prototype-Level Liveness Limitations**: Basic 2D webcam blink, yaw, and frame-motion checks deter static photographs and screenshots, but do not provide hardware-grade Presentation Attack Detection (PAD) against 3D depth IR spoofing or high-framerate deepfake/video replays.
4. **Classroom Geofencing via Haversine Formula (`/api/attendance/verify-location-and-commit`)**:
   - Captures WGS84 browser coordinates via `navigator.geolocation`.
   - Backend calculates exact great-circle distance (`haversineDistanceMeters`) against registered OUTR classroom coordinates and permitted radius (`classrooms.radiusMeters`).
   - Enforces database-level duplicate prevention (`attendance_session_student_uniq` on `(session_id, student_id)`).

---

## Seeded Development Accounts (Password: `Outr@2026`)

| Role | Email / Identifier | Notes |
| :--- | :--- | :--- |
| **Administrator** | `admin@outr.ac.in` | Full platform, classroom geofence, audit, and logo settings access |
| **Faculty** | `faculty.cse@outr.ac.in` | Assigned `PCS5J001`, `PCS5J004`; can start live QR sessions |
| **Faculty** | `faculty.sec@outr.ac.in` | Assigned `PCS5J002`, `PCS5J003` |
| **Student** | `2301105042@outr.ac.in` (or Reg No `2301105042`) | Enrolled in CSE Sem 5 Section A; enroll biometrics in Profile before QR scan |

---

## REST API Endpoints

### Public & Authentication
- `GET /api/health` — Service health check
- `GET /api/public/metadata` — Departments, programs, semesters, sections, and institutional logo config
- `POST /api/auth/login` — Credential login (email or registration number + password)
- `POST /api/auth/register` — Student registration with university roll/registration number
- `POST /api/auth/firebase-sync` — Google Workspace Sign-In synchronization
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` — Time-limited cryptographic password recovery
- `GET /api/auth/me` — Authenticated user profile & biometric enrollment status

### Student & Multi-Factor Verification
- `GET /api/student/dashboard` — KPIs, active sessions, subject breakdown, attendance trend
- `GET / POST / DELETE /api/student/face-enrollment` — Biometric descriptor status, consent-gated enrollment, and deletion
- `POST /api/attendance/scan-qr` — Factor 1: QR token validation & challenge issuance
- `POST /api/attendance/verify-face` — Factor 2: Server-side biometric vector similarity check
- `POST /api/attendance/verify-liveness` — Factor 3: Randomized liveness challenge & motion validation
- `POST /api/attendance/verify-location-and-commit` — Factor 4: Haversine geofence verification & atomic attendance commit

### Faculty
- `GET /api/teacher/dashboard`, `/classes`, `/students`, `/history`
- `POST /api/teacher/sessions/start` — Create active geofenced session & initial QR token
- `GET /api/teacher/sessions/:id/qr` — Auto-rotate QR token & live telemetry
- `POST /api/teacher/sessions/:id/stop` — Close session, revoke QR tokens, mark absentees
- `GET /api/teacher/sessions/:id/live` — Live student roster & security log monitor
- `POST /api/teacher/sessions/:id/manual-review` — Exceptional manual override with mandatory audit reason

### Administrator
- `GET /api/admin/dashboard`, `/reports`, `/sessions`, `/verification-logs`, `/audit-logs`
- `GET / POST / PATCH / DELETE /api/admin/students`, `/teachers`, `/classrooms`
- `GET / POST /api/admin/academics`, `/departments`, `/subjects`, `/teacher-subjects`, `/settings`

---

## Local Development Setup

```bash
npm install
# Configure DATABASE_URL (PostgreSQL connection string), or SQL_HOST, SQL_PORT, SQL_DB_NAME, SQL_USER, SQL_PASSWORD, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD, and JWT_SECRET
npx drizzle-kit push --config=src/db/drizzle.config.ts
npm run dev
```

The Express + Vite server runs on port `3000`.
