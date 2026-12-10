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
cp .env.example .env        # then set a strong JWT_SECRET
npm install
npm test

# 3. Frontend
cd ../frontend
npm install
npm test
npm run dev                 # http://localhost:5173
```

## My AI Usage

To be completed. Full AI session exports are stored in [`prompts/`](prompts/).
