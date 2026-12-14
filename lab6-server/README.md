# ЛР6 — Node.js-сервер для сайту-резюме

Варіант 23: фреймворк **Koa**, додаткове обов'язкове поле **topic** (одне з трьох значень `<select>`).

## Запуск

```bash
npm install
npm start
```

Сервер слухає `0.0.0.0:3000`:

- `http://localhost:3000` — на цьому комп'ютері;
- `http://<IPv4-адреса>:3000` — з іншого пристрою в тій самій локальній мережі (адреси виводяться в консоль під час запуску).

Зупинка — `Ctrl+C`.

## Структура

| Шлях | Призначення |
|------|-------------|
| `server.js` | Koa-застосунок: роздача `public/`, `POST /api/contact`, валідація, запис у файл |
| `public/` | Статичний сайт (HTML, CSS, JS, favicon, локальна копія відгуків) |
| `data/feedback.jsonl` | Звернення у форматі JSON Lines (не потрапляє в git) |

## API

`POST /api/contact`, `Content-Type: application/json`, тіло до 10 КБ:

```json
{ "name": "Test User", "email": "test@example.com", "subject": "Lab 6",
  "topic": "cv-question", "message": "Local persistence test" }
```

`topic`: `cooperation` | `cv-question` | `site-feedback`.

| Код | Коли |
|-----|------|
| 201 | Звернення збережено, у відповіді `id` |
| 400 | Некоректний JSON або дані не пройшли валідацію |
| 405 | Інший метод замість POST |
| 413 | Тіло запиту більше 10 КБ |
| 500 | Помилка запису у файл (деталі лише в журналі сервера) |
