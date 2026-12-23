# Старая главная страница

Копия главной, какой она была до переноса нового дизайна 23.12.2026 (коммит 0bbd14a). Сайт эту папку не
собирает и не показывает: она лежит только на случай, если нужно вернуть старую страницу.

## Как вернуть старую главную

На Маке, в Терминале:

```bash
cd ~/Projects/deltalab && git pull --rebase && bash old-landing/restore.sh && git add frontend/index.html frontend/src frontend/tests && git commit -m "Restore the old landing page" && git pull --rebase && git push
```

Пуш сразу деплоит на прод. Тексты в `frontend/src/shared/locales` при откате не трогаются: старые ключи
`landing.*` не менялись, новые (`landing.x.*`) старой странице не мешают.

Не забудь после отката поправить CONTEXT.md (раздел 5 и журнал изменений).

## Что внутри

- `index.html` — это был `frontend/index.html`;
- `landing/` — это была папка `frontend/src/landing/`;
- `tests/lab.spec.ts` — это был `frontend/tests/e2e/lab.spec.ts`;
- `restore.sh` — кладёт всё это обратно.

Изменения на главной, сделанные уже после 23.12, при таком откате пропадут.
