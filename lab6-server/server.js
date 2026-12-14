// ЛР6: бекенд для сайту-резюме на Node.js + Koa (варіант 23, додаткове поле topic)
import Koa from 'koa';
import Router from '@koa/router';
import serve from 'koa-static';
import { bodyParser } from '@koa/bodyparser';
import { randomUUID } from 'node:crypto';
import { mkdir, appendFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { STATUS_CODES } from 'node:http';

/* Налаштування ---------------------------------------------------------------- */

const HOST = '0.0.0.0';   // приймати з'єднання з усіх мережевих інтерфейсів
const PORT = 3000;

// Абсолютні шляхи від каталогу проєкту (не залежать від того, звідки запущено node)
const PROJECT_DIR = import.meta.dirname;
const PUBLIC_DIR = path.join(PROJECT_DIR, 'public');
const DATA_DIR = path.join(PROJECT_DIR, 'data');            // поза public/
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.jsonl');

// Варіант 23: обов'язкове поле topic — лише значення з <select> у формі
const TOPICS = ['cooperation', 'cv-question', 'site-feedback'];

const MIN_LENGTH = { name: 2 };
const MAX_LENGTH = { name: 100, email: 254, subject: 150, message: 2000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* Валідація ------------------------------------------------------------------- */

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Повертає { error } або { data } з уже обрізаними значеннями
function validateFeedback(body) {
    if (!isPlainObject(body)) {
        return { error: 'Тіло запиту має бути JSON-об\'єктом.' };
    }

    const fields = ['name', 'email', 'subject', 'message', 'topic'];
    const data = {};

    for (const field of fields) {
        if (typeof body[field] !== 'string') {
            return { error: `Поле «${field}» є обов'язковим і має бути рядком.` };
        }
        data[field] = body[field].trim();
        if (data[field] === '') {
            return { error: `Поле «${field}» не може бути порожнім.` };
        }
        if (MIN_LENGTH[field] && data[field].length < MIN_LENGTH[field]) {
            return { error: `Поле «${field}» закоротке (мінімум ${MIN_LENGTH[field]} символи).` };
        }
        if (MAX_LENGTH[field] && data[field].length > MAX_LENGTH[field]) {
            return { error: `Поле «${field}» задовге (максимум ${MAX_LENGTH[field]} символів).` };
        }
    }

    if (!EMAIL_RE.test(data.email)) {
        return { error: 'Вкажіть коректну email-адресу.' };
    }
    if (!TOPICS.includes(data.topic)) {
        return { error: 'Оберіть тему звернення зі списку.' };
    }

    return { data };
}

/* Застосунок ------------------------------------------------------------------ */

const app = new Koa();
const router = new Router();

// Журнал запитів: час, IP клієнта, метод, шлях, код відповіді
app.use(async (ctx, next) => {
    const started = Date.now();
    await next();
    console.log(`${new Date().toISOString()}  ${ctx.ip.padEnd(15)}  ${ctx.method} ${ctx.url} -> ${ctx.status} (${Date.now() - started} ms)`);
});

// Обробка помилок: клієнт отримує JSON без шляхів до файлів і стеку викликів
app.use(async (ctx, next) => {
    try {
        await next();
    } catch (err) {
        const status = err.status ?? err.statusCode ?? 500;
        if (status >= 500) {
            console.error('[server] unexpected error:', err);
            ctx.status = 500;
            ctx.body = { ok: false, error: 'Внутрішня помилка сервера.' };
        } else if (status === 413) {
            ctx.status = 413;
            ctx.body = { ok: false, error: 'Запит завеликий (максимум 10 КБ).' };
        } else if (ctx.path.startsWith('/api/')) {
            ctx.status = 400;   // помилка розбору тіла запиту (невалідний JSON)
            ctx.body = { ok: false, error: 'Некоректний JSON у тілі запиту.' };
        } else {
            ctx.status = status;   // напр. спроба вийти за межі public/ у шляху
            ctx.body = { ok: false, error: STATUS_CODES[status] };
        }
    }
});

// Тіло запиту читається лише як JSON і не більше 10 КБ
app.use(bodyParser({ enableTypes: ['json'], jsonLimit: '10kb' }));

router.post('/api/contact', async (ctx) => {
    const { error, data } = validateFeedback(ctx.request.body);
    if (error) {
        ctx.status = 400;
        ctx.body = { ok: false, error };
        return;
    }

    // id та createdAt формує сервер; однойменні поля від клієнта ігноруються
    const record = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        name: data.name,
        email: data.email,
        subject: data.subject,
        topic: data.topic,
        message: data.message,
    };

    try {
        await mkdir(DATA_DIR, { recursive: true });
        await appendFile(FEEDBACK_FILE, JSON.stringify(record) + '\n', 'utf8');
    } catch (err) {
        console.error('[feedback] failed to save record:', err);
        ctx.status = 500;
        ctx.body = { ok: false, error: 'Не вдалося зберегти звернення. Спробуйте пізніше.' };
        return;
    }

    ctx.status = 201;
    ctx.body = { ok: true, message: 'Звернення збережено локально.', id: record.id };
});

app.use(router.routes());
app.use(router.allowedMethods());   // GET /api/contact -> 405 Method Not Allowed

// Статичні файли сайту — засобами koa-static, лише з каталогу public/
app.use(serve(PUBLIC_DIR));

/* Запуск ---------------------------------------------------------------------- */

const server = app.listen(PORT, HOST, () => {
    console.log(`Server is running on http://${HOST}:${PORT}`);
    console.log(`  local:   http://localhost:${PORT}`);
    for (const addresses of Object.values(networkInterfaces())) {
        for (const a of addresses ?? []) {
            if (a.family === 'IPv4' && !a.internal) console.log(`  network: http://${a.address}:${PORT}`);
        }
    }
});

process.on('SIGINT', () => {
    console.log('\nStopping server...');
    server.close(() => process.exit(0));
});
