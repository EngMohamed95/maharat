import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? "postgresql://maharat:local_development_only@127.0.0.1:5432/maharat",
});

await client.connect();
const encoding = await client.query("SHOW server_encoding");
const counts = await client.query(`
  SELECT
    (SELECT count(*)::int FROM "User") AS users,
    (SELECT count(*)::int FROM "Booking") AS bookings,
    (SELECT count(*)::int FROM "Payment" WHERE status = 'CAPTURED') AS captured_payments
`);
console.log(JSON.stringify({ encoding: encoding.rows[0].server_encoding, ...counts.rows[0] }, null, 2));
await client.end();
