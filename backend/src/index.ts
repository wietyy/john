import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { getData, initializeDatabase, setData } from './db';
import rateLimit from 'express-rate-limit';
import compression from 'compression';

const JSON_BODY_LIMIT = '10mb';
const MAX_PASSWORD_LENGTH = 1024;
const DEFAULT_PORT = 3000;

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes in milliseconds
    limit: 100,
    message: { error: 'Too many requests. Please try again later.' },
});

const app = express();

app.use(compression());
app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use(express.static('frontend/dist'));
app.use('/api', limiter);

function readStringField(body: unknown, field: string): string | null {
    const isObject = typeof body === 'object';
    const isNotNull = body !== null;

    if (!isObject || !isNotNull) {
        return null;
    }

    const candidate = body as Record<string, unknown>;
    const value = candidate[field];

    if (typeof value !== 'string') {
        return null;
    }

    return value;
}

function validatePassword(password: string): string | null {
    if (password.length === 0) {
        return 'The "password" field cannot be empty.';
    }

    if (password.length > MAX_PASSWORD_LENGTH) {
        return `The "password" field must be ${MAX_PASSWORD_LENGTH} characters or fewer.`;
    }

    return null;
}

function isErrorWithType(error: unknown, expectedType: string): boolean {
    const isObject = typeof error === 'object';
    const isNotNull = error !== null;

    if (!isObject || !isNotNull) {
        return false;
    }

    const candidate = error as { type?: unknown };
    return candidate.type === expectedType;
}

app.get('/app', (req, res, next) => {
    const sendOptions = { root: 'frontend/dist' };

    res.sendFile('index.html', sendOptions, (error) => {
        if (error) {
            next(error);
        }
    });
});

app.post('/api/getCloudData', async (req, res) => {
    const password = readStringField(req.body, 'password');

    if (password === null) {
        const responseBody = { data: '', error: 'A string "password" field is required.' };
        res.status(400).json(responseBody);
        return;
    }

    const passwordError = validatePassword(password);

    if (passwordError !== null) {
        const responseBody = { data: '', error: passwordError };
        res.status(400).json(responseBody);
        return;
    }

    try {
        const data = await getData(password);
        const responseBody = { data };
        res.json(responseBody);
    } catch (error) {
        console.error('Failed to load cloud data:', error);
        const responseBody = { data: '', error: 'Failed to load cloud data.' };
        res.status(500).json(responseBody);
    }
});

app.post('/api/setCloudData', async (req, res) => {
    const password = readStringField(req.body, 'password');
    const data = readStringField(req.body, 'data');

    if (password === null || data === null) {
        const responseBody = {
            result: 'error',
            error: 'String "password" and "data" fields are required.',
        };
        res.status(400).json(responseBody);
        return;
    }

    const passwordError = validatePassword(password);

    if (passwordError !== null) {
        const responseBody = { result: 'error', error: passwordError };
        res.status(400).json(responseBody);
        return;
    }

    try {
        const result = await setData(password, data);

        if (result !== 'success') {
            const responseBody = { result, error: 'Failed to save cloud data.' };
            res.status(500).json(responseBody);
            return;
        }

        const responseBody = { result };
        res.json(responseBody);
    } catch (error) {
        console.error('Failed to save cloud data:', error);
        const responseBody = { result: 'error', error: 'Failed to save cloud data.' };
        res.status(500).json(responseBody);
    }
});

app.use('/api', (req, res) => {
    const responseBody = { error: 'Not found.' };
    res.status(404).json(responseBody);
});

app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    const isBodyTooLarge = isErrorWithType(error, 'entity.too.large');

    if (isBodyTooLarge) {
        const responseBody = { error: 'Request body is too large.' };
        res.status(413).json(responseBody);
        return;
    }

    const isInvalidJson = isErrorWithType(error, 'entity.parse.failed');

    if (isInvalidJson) {
        const responseBody = { error: 'Request body is not valid JSON.' };
        res.status(400).json(responseBody);
        return;
    }

    console.error('Unhandled request error:', error);
    const responseBody = { error: 'Internal server error.' };
    res.status(500).json(responseBody);
});

const envPort = Bun.env.PORT;
const parsedPort = Number(envPort);
const hasEnvPort = envPort !== undefined && envPort !== '';
const isValidPort = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535;

if (hasEnvPort && !isValidPort) {
    console.error(`Invalid PORT value "${envPort}". Falling back to ${DEFAULT_PORT}.`);
}

const portNumber = hasEnvPort && isValidPort ? parsedPort : DEFAULT_PORT;

app.listen(portNumber, () => {
    const message = `
    JOHN is running on port ${portNumber}.
    To access, navigate to http://localhost:${portNumber}.
    `;
    console.log(message);
});

initializeDatabase().catch((error) => {
    const message = 'Database unavailable at startup. Requests will retry automatically.';
    console.error(message, error);
});
