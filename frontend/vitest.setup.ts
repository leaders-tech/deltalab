/*
This file loads shared test setup for frontend unit tests.
Edit this file when all frontend tests need another shared setup step.
Copy the setup style here when you add another global frontend test helper.
*/

import "@testing-library/jest-dom/vitest";

// The site picks its language from the browser, and jsdom says "en-US". The tests read the Russian texts,
// so they run in Russian; tests of other languages use translate() from src/shared/i18n.ts.
localStorage.setItem("deltalab_lang", "ru");
