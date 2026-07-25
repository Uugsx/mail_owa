# Changelog

## 1.0.1 (2026-07-25)

### Security Fixes
- **Пароли через IPC**: аккаунты (`accounts:get`/`add`/`update`/`remove`) больше не возвращают поле `password` в рендерер-процесс. Добавлен точечный IPC-канал `accounts:get-password` для безопасной выдачи пароля конкретному webview.
- **Инъекция пароля**: удалена прямая инъекция пароля через `executeJavaScript` + `JSON.stringify` в WebviewPane; вместо этого креды передаются через IPC `password-fill-enhanced` в preload-скрипт.
- **Замена exec на execFile**: в `app:play-system-sound` вызов `exec("afplay ...")` заменён на `execFile('afplay', [soundPath])`.

### Bug Fixes
- **Ложные уведомления при старте**: при первом обнаружении писем (previousCount = 0) больше не выводится уведомление о «новых письмах».
- **Dock на macOS**: `app.on('activate')` теперь показывает скрытое окно при клике на иконку в Dock.
- **Парсинг заголовка**: регулярное выражение `\((\d+)\)` заменено на `\((\d{1,3})\)` — числа в скобках с годами (например «(2024)») больше не воспринимаются как непрочитанные письма.
- **Дублирование unread-count**: убрана тройная отправка (send + sendToHost + postMessage) из webview-preload, оставлен только прямой `ipcRenderer.send`.

### Code Cleanup
- Удалены неиспользуемые файлы `src/main/main-simple.ts` и `src/main/main-complex.ts`.
- Удалена неиспользуемая функция `detectUnreadCount` в `WebviewPane.tsx`.
