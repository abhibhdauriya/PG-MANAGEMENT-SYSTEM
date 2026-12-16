import { createClient } from "@libsql/client";

const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

// Automatically creates tables if they don't exist yet
async function initTables() {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS pgs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        owner_phone TEXT NOT NULL,
        upi_id TEXT NOT NULL,
        city TEXT NOT NULL,
        plan TEXT DEFAULT 'Basic',
        status TEXT DEFAULT 'Active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        pg_id TEXT NOT NULL,
        room_no TEXT NOT NULL,
        floor TEXT DEFAULT 'Ground',
        total_beds INTEGER NOT NULL,
        rent_per_bed INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY,
        pg_id TEXT NOT NULL,
        room_no TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        emergency_phone TEXT,
        father_name TEXT,
        workplace TEXT,
        aadhaar_no TEXT NOT NULL,
        joining_date TEXT NOT NULL,
        rent_amount INTEGER NOT NULL,
        rent_status TEXT DEFAULT 'Due',
        photo_url TEXT,
        aadhaar_front_url TEXT,
        aadhaar_back_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS sa_payments (
        id TEXT PRIMARY KEY,
        pg_id TEXT NOT NULL,
        pg_name TEXT NOT NULL,
        type TEXT NOT NULL,
        amount INTEGER NOT NULL,
        mode TEXT DEFAULT 'UPI',
        note TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `INSERT OR IGNORE INTO pgs (id, name, owner_name, owner_phone, upi_id, city, plan, status)
       VALUES ('pg-1', 'Chaudhary Charan PG', 'Chaudhary Uncle', '9876543210', 'chaudharypg@upi', 'Bhiwadi, Rajasthan', 'Pro (₹1199/mo)', 'Active')`,
      `INSERT OR IGNORE INTO rooms (id, pg_id, room_no, floor, total_beds, rent_per_bed)
       VALUES ('r-101', 'pg-1', '101', 'Ground', 2, 5000)`
    ],
    "write"
  );
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    await initTables();

    if (req.method === "GET") {
      const [pgs, rooms, tenants, saPayments] = await Promise.all([
        client.execute("SELECT * FROM pgs ORDER BY created_at DESC"),
        client.execute("SELECT * FROM rooms ORDER BY room_no ASC"),
        client.execute("SELECT * FROM tenants ORDER BY created_at DESC"),
        client.execute("SELECT * FROM sa_payments ORDER BY created_at DESC"),
      ]);

      return res.status(200).json({
        pgs: pgs.rows,
        rooms: rooms.rows,
        tenants: tenants.rows,
        saPayments: saPayments.rows,
      });
    }

    if (req.method === "POST") {
      const { action, payload } = req.body;

      if (action === "ADD_PG") {
        await client.execute({
          sql: `INSERT INTO pgs (id, name, owner_name, owner_phone, upi_id, city, plan, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
          args: [
            "pg-" + Date.now(),
            payload.name,
            payload.ownerName,
            payload.ownerPhone,
            payload.upiId,
            payload.city,
            payload.plan || "Basic",
          ],
        });
      } else if (action === "TOGGLE_PG_STATUS") {
        await client.execute({
          sql: `UPDATE pgs SET status = CASE WHEN status = 'Active' THEN 'Paused' ELSE 'Active' END WHERE id = ?`,
          args: [payload.pgId],
        });
