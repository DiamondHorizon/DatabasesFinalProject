import mysql from 'mysql2/promise';

// check for missing environment variables
const missingConfiguration = ['DB_USER', 'DB_PASSWORD']
  .filter((name) => !process.env[name]);

if (missingConfiguration.length > 0) {
  throw new Error(
    `Missing database configuration: ${missingConfiguration.join(', ')}. ` +
    'Copy .env.example to .env and provide your classdb credentials.'
  );
}

// create and export reusable database connection
let pool;
try {
  pool = mysql.createPool({
    host: 'classdb.it.mtu.edu',
    database: process.env.DB_USER,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionLimit: 3,
    waitForConnections: true,
  });
} catch (err) {
  console.error('Unable to connect to the database.');
  console.error('Check DB_USER and DB_PASSWORD in .env, then try again.\n');
  console.error(`Database error: ${err.message}`);
  process.exitCode = 1;
  throw new Error('Database startup failed.');
}

pool.on('error', (err) => {
  console.error('Database pool error:', err);
});

pool.on('connection', (conn) => {
  conn.on('error', (err) => {
    console.error('Database connection error:', err);
  });
});

export default pool;
