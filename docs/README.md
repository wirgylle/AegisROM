# Техническая документация AegisROM

Для пользователей — [README.md](../README.md) (English) / [README.ru.md](../README.ru.md) (русский). Здесь — для разработчиков.

| Документ | О чём |
|---|---|
| [internal-spec/](internal-spec/README.md) | Внутренняя спецификация: как работает каждый раздел, кнопка и путь сейчас по коду, спорные места и вопросы |
| [development.md](development.md) | Требования, запуск в режиме разработки, проверки, локальная сборка `.exe` |
| [architecture.md](architecture.md) | Структура репозитория и компонентов |
| [hacks.md](hacks.md) · [EN](hacks.en.md) | Хаки, переводы и патчи: папки `hackroms/` и `patch/`, распознавание, патчер |
| [desktop-shell.md](desktop-shell.md) | Нативное окно (Wails), хранение настроек, план macOS |
| [quick-test.md](quick-test.md) | Запуск игры в окне: WASM-ядра, лицензии, сборка / Play in the window: WASM cores, licenses, build |
| [ROADMAP.md](ROADMAP.md) | Дорожная карта: что и в какой версии планируется |
| [storage-layout.md](storage-layout.md) | Режим хранения «Единая папка»: структура, что куда пишется, план миграции / Single-folder storage mode |
| [setup-wizard.md](setup-wizard.md) | Мастер первоначальной настройки и тур: шаги, фоновый конвейер, как добавить шаг тура |
| [build-export.md](build-export.md) | Выгрузка сборки: две линии (копирование и конвертация), таймауты, отмена, продолжение / Build export: two lanes, timeouts, stop, resume |
| [build-update.md](build-update.md) | Обновление записанной сборки из библиотеки: план до записи, только изменившееся / Updating a written build from the library: plan first, only what changed |
| [bios.md](bios.md) | Раздел BIOS: база хешей, проверка, копирование в сборку |
| [sd-repair.md](sd-repair.md) | Починка флешки: профили прошивок, источники, что не подтверждено / SD card repair: firmware profiles, sources, what is unconfirmed |
| [releasing.md](releasing.md) | Версионирование и выпуск релиза через GitHub Releases |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Ветки `main`/`dev`, pull request'ы, CI |
