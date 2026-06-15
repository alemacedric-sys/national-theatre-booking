# National Theatre Booking — Live Seat Map Inventory System

A full-stack MVC web application for the **National Theatre, Kampala**, allowing customers to browse productions, select seats on a live interactive seat map, and book/pay (simulated) for shows — with an admin/manager dashboard for event management and analytics.

Built for Coursework 2 — *81213 FST: Advanced Application Design & Development*, Victoria University.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js + Express |
| ORM | Sequelize |
| Database | SQLite (file-based, `database.sqlite`) |
| Visualization | Chart.js |
| Auth | JWT (httpOnly cookies) + bcrypt |
| Security | helmet, express-rate-limit, express-validator |

---

## Project Structure

```
national-theatre-booking/
├── package.json
├── .env.example
├── database.sqlite          (created after seeding)
└── src/
    ├── server.js             # Express app entry point
    ├── config/
    │   ├── database.js        # Sequelize connection
    │   └── seed.js            # Seed data script
    ├── models/                # Sequelize models + associations
    │   ├── User.js
    │   ├── Seat.js
    │   ├── Event.js
    │   ├── Show.js
    │   ├── Reservation.js
    │   ├── ReservationSeat.js  # Junction table (concurrency-safe)
    │   ├── Payment.js
    │   └── index.js
    ├── controllers/
    │   ├── authController.js
    │   ├── eventController.js
    │   ├── bookingController.js
    │   ├── analyticsController.js
    │   └── userController.js
    ├── middleware/
    │   └── auth.js             # JWT auth + RBAC
    ├── routes/
    │   ├── authRoutes.js
    │   ├── eventRoutes.js
    │   ├── bookingRoutes.js
    │   ├── analyticsRoutes.js
    │   └── userRoutes.js
    └── public/                  # Frontend (static)
        ├── index.html           # Browse events
        ├── login.html
        ├── register.html
        ├── seatmap.html         # Seat map + checkout
        ├── my-bookings.html
        ├── dashboard.html       # Admin/Manager analytics
        ├── manage-events.html   # Admin/Manager event/show CRUD
        ├── manage-users.html    # Admin user management
        ├── css/style.css
        └── js/common.js          # Shared API helper + navbar
```

---

## Setup & Running Locally

### 1. Install dependencies
```bash
cd national-theatre-booking
npm install
```

> **Note:** `sqlite3` requires a native build step. If `npm install` fails on `sqlite3`, ensure you have Python 3 and build tools installed (Windows: `npm install --global windows-build-tools` or install Visual Studio Build Tools; macOS: Xcode Command Line Tools). On most systems it installs automatically using prebuilt binaries — no action needed.

### 2. Configure environment
```bash
cp .env.example .env
```
Edit `.env` and set a strong `JWT_SECRET`.

### 3. Seed the database
```bash
npm run seed
```
This creates `database.sqlite`, a 120-seat theatre layout (10 rows A–J, VIP/Regular/Balcony), sample events/shows, and demo users:

| Role | Email | Password |
|---|---|---|
| Admin | admin@nationaltheatre.ug | Password123! |
| Manager | manager@nationaltheatre.ug | Password123! |
| Customer | customer1@example.com | Password123! |
| Customer | customer2@example.com | Password123! |

### 4. Run the server
```bash
npm start
```
Visit **http://localhost:3000**

For development with auto-restart:
```bash
npm install -g nodemon   # if not already installed
npm run dev
```

---

## Core Features

### Customer
- Browse upcoming shows (homepage)
- Interactive seat map (color-coded by category: VIP / Regular / Balcony)
- Select seats → hold for 10 minutes → simulated payment (Mobile Money / Card / Cash)
- View and cancel own bookings

### Manager
- All customer features
- Create/edit events and schedule shows
- View analytics dashboard

### Admin
- All manager features
- Manage user accounts and roles
- Delete events (if no shows attached)

---

## Security & RBAC

- **Password hashing**: bcrypt (10 rounds)
- **Authentication**: JWT stored in httpOnly, sameSite=strict cookies
- **RBAC**: middleware-enforced role checks (`admin`, `manager`, `customer`) on every protected route
- **Input validation**: `express-validator` on all write endpoints
- **Rate limiting**: stricter limits on `/api/auth/*` to mitigate brute-force
- **Security headers**: `helmet` with a restrictive Content-Security-Policy
- **SQL injection protection**: Sequelize parameterized queries throughout (no raw SQL)

---

## Concurrency-Safe Booking Design

Double-booking is prevented at two levels:

1. **Database constraint**: `reservation_seats` has a **unique index on `(seat_id, show_id)`** — only one active reservation row can exist per seat per show.
2. **Transaction**: seat holds are created inside a `SERIALIZABLE` transaction. If two users race for the same seat, the second insert throws `SequelizeUniqueConstraintError`, which the API catches and returns as `409 Conflict`, prompting the user to reselect.

Held (unpaid) seats expire after **10 minutes** (`hold_expires_at`); expired holds are released lazily whenever the seat map or booking endpoints are accessed, freeing the seat for others.

---

## Analytics / Aggregation Queries

All in `analyticsController.js`, exposed under `/api/analytics/*` (manager/admin only):

- `revenue-by-event` — SUM(total_amount) grouped by event
- `occupancy` — booked/held seats vs. total seats per show
- `bookings-over-time` — daily booking counts/revenue for the last 30 days
- `seat-category-popularity` — bookings and revenue by seat category
- `summary` — KPI totals for dashboard header cards

---

## Deployment Notes (Render / Vercel)

This app uses a file-based SQLite database, which is **not persistent on most serverless/ephemeral hosts** (e.g., Vercel's filesystem is read-only/ephemeral). Recommended approach for cloud deployment:

1. **Render (Web Service, recommended)**:
   - Add a **persistent disk** mounted at e.g. `/data`, set `DB_STORAGE=/data/database.sqlite` in environment variables.
   - Build command: `npm install`
   - Start command: `npm start`
   - Run `npm run seed` once via Render's shell after first deploy.

2. **Alternative**: switch `dialect` in `src/config/database.js` to `postgres` and point at a managed Postgres instance (Render Postgres, Supabase, etc.) — Sequelize makes this a one-line config change since no raw SQL is used.

3. **Vercel**: only suitable if migrating to Postgres (e.g. Vercel Postgres / Neon), since serverless functions have ephemeral, read-only filesystems.

---

## License

MIT — for academic submission purposes (Victoria University, Kampala).
