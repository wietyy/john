import { Pool } from 'pg';
import bcrypt from 'bcrypt';

// 1. Use Bun's native env object
const databaseUrl = Bun.env.POSTGRES;

// 2. Add a quick sanity check to catch missing variables early
if (!databaseUrl) {
    throw new Error('POSTGRES environment variable is not defined!');
}

const pool = new Pool({
    connectionString: databaseUrl,
});

pool.on('error', (error) => {
    console.error('Unexpected database pool error:', error);
});

const createTableSql = `CREATE TABLE IF NOT EXISTS main (
    id SERIAL PRIMARY KEY,
    password_hash TEXT,
    userdata TEXT
)`;

let databaseInitialization: Promise<void> | null = null;

function startDatabaseInitialization(): Promise<void> {
    const initialization = pool.query(createTableSql).then(() => undefined);

    initialization.catch(() => {
        // Let the next call try again instead of caching a permanent failure.
        databaseInitialization = null;
    });

    return initialization;
}

export async function initializeDatabase(): Promise<void> {
    if (databaseInitialization === null) {
        databaseInitialization = startDatabaseInitialization();
    }

    await databaseInitialization;
}

async function matchesPassword(password: string, passwordHash: string): Promise<boolean> {
    try {
        const isMatch = await bcrypt.compare(password, passwordHash);
        return isMatch;
    } catch (error) {
        // A single corrupted hash should not lock every user out of the app.
        console.error('Skipping a stored password hash that could not be compared:', error);
        return false;
    }
}

export async function getData(password: string): Promise<string> {
    await initializeDatabase();

    const query = 'SELECT userdata, password_hash FROM main';
    const result = await pool.query(query);
    const rows = result.rows as Array<{
        userdata: string | null;
        password_hash: string | null;
    }>;

    for (const row of rows) {
        const passwordHash = row.password_hash;
        const userdata = row.userdata;

        if (typeof passwordHash !== 'string' || passwordHash.length === 0) {
            continue;
        }

        const isMatch = await matchesPassword(password, passwordHash);

        if (isMatch) {
            return typeof userdata === 'string' ? userdata : '';
        }
    }

    return '';
}

export async function setData(password: string, data: string): Promise<string> {
    try {
        await initializeDatabase();

        const selectQuery = 'SELECT id, password_hash FROM main';
        const selectResult = await pool.query(selectQuery);
        const rows = selectResult.rows as Array<{
            id: number;
            password_hash: string | null;
        }>;

        let existingId: number | null = null;

        for (const row of rows) {
            const rowPasswordHash = row.password_hash;

            if (typeof rowPasswordHash !== 'string' || rowPasswordHash.length === 0) {
                continue;
            }

            const isMatch = await matchesPassword(password, rowPasswordHash);

            if (isMatch) {
                existingId = row.id;
                break;
            }
        }

        const hasExistingId = existingId !== null;

        if (!hasExistingId) {
            const saltRounds = 12;
            const hash = await bcrypt.hash(password, saltRounds);
            const insertQuery = 'INSERT INTO main (password_hash, userdata) VALUES ($1, $2)';
            await pool.query(insertQuery, [hash, data]);
        } else {
            const updateQuery = 'UPDATE main SET userdata = $1 WHERE id = $2';
            await pool.query(updateQuery, [data, existingId]);
        }

        return 'success';
    } catch (error) {
        console.error('Error in setData:', error);
        return 'error';
    }
}
