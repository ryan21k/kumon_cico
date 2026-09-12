# Kumon Center Check-In / Check-Out System

Web-based attendance management system for a Kumon learning center.

---

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the migration file:
   ```
   supabase/migrations/001_initial_schema.sql
   ```
3. From **Project Settings → API**, copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`

4. Create the admin user in **Authentication → Users → Add user**, then run:
   ```sql
   INSERT INTO users (auth_id, email, role)
   VALUES ('<auth-user-id>', 'admin@example.com', 'admin');
   ```

### 2. Environment variables

Copy `.env.local.example` to `.env.local` and fill in your values:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SMS_PROVIDER=mock          # set to 'twilio' for production
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
CRON_SECRET=               # random string to secure /api/overtime/check
```

### 3. Run

```bash
npm run dev     # development
npm run build   # production build
npm start       # production server
```

---

## Architecture

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React 19, Tailwind CSS 4 |
| Backend | Next.js API Routes (server-side only) |
| Database | PostgreSQL via Supabase |
| Auth | Supabase Auth |
| Authorization | PostgreSQL Row Level Security + server-side checks |
| SMS | Twilio (mock mode in development) |

---

## Key URLs

| URL | Description |
|---|---|
| `/kiosk` | Barcode scanning kiosk (public, no login) |
| `/login` | Staff and admin login |
| `/admin` | Administrator dashboard |
| `/admin/students` | Student management |
| `/admin/staff` | Staff management + permissions |
| `/admin/attendance` | Attendance records + manual correction |
| `/admin/reports` | Filtered attendance reports + CSV export |
| `/admin/notifications` | SMS notification history |
| `/admin/settings` | System settings + audit log |
| `/staff` | Staff dashboard |
| `/staff/attendance` | Staff's own attendance history |

---

## Overtime monitoring

The `/api/overtime/check` endpoint checks all open sessions and fires alerts.  
Call it every minute via a cron job (Vercel Cron, GitHub Actions, etc.):

```
POST /api/overtime/check
Header: x-cron-secret: <CRON_SECRET>
```

The admin dashboard also polls this automatically when open.

---

## SMS

Set `SMS_PROVIDER=mock` in development — messages are logged to the console.  
Set `SMS_PROVIDER=twilio` and fill in Twilio credentials for production.

---

## Creating staff accounts

Only the admin can create staff. Use the **Staff** page in the admin area.  
Staff accounts are created in both the `staff` table and Supabase Auth.

---

## Notes

- Timestamps are always server-generated (never from the kiosk clock)
- Deactivating students/staff preserves all historical records
- SMS failures never invalidate attendance records
- All admin actions are logged in the audit log (`/admin/settings`)
