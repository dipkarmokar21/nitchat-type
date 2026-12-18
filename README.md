# NitChat Type (PERN Stack)

Standalone lyrics typing game extracted for separate development using the **PERN** stack:

- **PostgreSQL** (`server/prisma/schema.prisma`, `server/prisma/lyrics-typing.sql`, local cluster manager `server/scripts/local-db.cjs`)
- **Express** (`server/src/index.js`, `server/src/routes/`)
- **React** (`client/src/`, Vite)
- **Node.js** + **Socket.IO** (`server/src/sockets/raceHandler.js`)

## Setup & Run

1. Install dependencies (if not already installed):
   ```powershell
   npm run install:all
   npm --prefix server run prisma:generate
   ```

2. Run in development (two terminals):
   - Terminal 1 (starts local PostgreSQL automatically + creates `server/.env` if missing + runs Express server):
     ```powershell
     npm --prefix "G:\nit type" run dev:server
     ```
   - Terminal 2 (runs React + Vite dev server):
     ```powershell
     npm --prefix "G:\nit type" run dev:client
     ```
   - Client: http://localhost:5173
   - Server: http://localhost:5050

3. Stop local PostgreSQL when done:
   ```powershell
   npm --prefix "G:\nit type\server" run db:stop
   ```
