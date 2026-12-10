# Event Ticket Booking System

Full-stack event ticket booking application built with Test-Driven Development.

> Work in progress. Full documentation (architecture, ER diagram, API reference,
> test report, screenshots and AI usage) will be completed in the documentation phase.

## Tech stack

- **Backend:** Node.js, TypeScript, Express 5, PostgreSQL 16, Prisma, Zod, JWT, bcrypt, Jest, Supertest
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, Axios, React Hook Form, Vitest, React Testing Library

## Quick start (development)

Prerequisites: Node.js >= 20.19, Docker Desktop.

```bash
# 1. Start PostgreSQL (dev database "ticketing" + test database "ticketing_test", host port 5434)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env        # then set JWT_SECRET and the ADMIN_* values
npm install                 # also generates the Prisma client
npm run db:deploy           # apply migrations to the dev database
npm run db:seed             # create the admin account from ADMIN_* (safe to re-run)
npm test                    # unit + integration (integration uses TEST_DATABASE_URL)

# 3. Frontend
cd ../frontend
npm install
npm test
npm run dev                 # http://localhost:5173
```

## My AI Usage

To be completed. Full AI session exports are stored in [`prompts/`](prompts/).
