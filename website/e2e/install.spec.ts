import { expect, test } from '@playwright/test';

const COPY = 'button[aria-label="Copy code to clipboard"]';
const ACTIVE_PANEL = '[data-install] [role=tabpanel]:not([hidden])';

const CLAUDE_CODE_LINES = [
  '/plugin marketplace add DietrichGebert/ponytail',
  '/plugin marketplace add ladamczyk-it/qoq',
  '/plugin install qoq@qoq-agent-skills',
];

for (const path of ['/', '/delivery', '/fullstack', '/why']) {
  test(`${path} has exactly one install block`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('[data-install]')).toHaveCount(1);
  });

  test(`${path} renders no "Install commands:" element`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('[data-install]')).toHaveCount(1);
    await expect(page.locator('[aria-label^="Install commands:"]')).toHaveCount(0);
  });
}

test.describe('copying', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('on /, the default tab copies the three Claude Code lines', async ({ page }) => {
    await page.goto('/');
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).waitFor({ state: 'attached' });
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).click();

    const copied = await page.evaluate(() => navigator.clipboard.readText());

    expect(copied.replace(/\n$/u, '')).toBe(CLAUDE_CODE_LINES.join('\n'));
  });

  test('on /fullstack, the default tab copies three lines ending in the qoq-fullstack install', async ({
    page,
  }) => {
    await page.goto('/fullstack');
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).waitFor({ state: 'attached' });
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).click();

    const copied = await page.evaluate(() => navigator.clipboard.readText());

    expect(copied.replace(/\n$/u, '')).toBe(
      [...CLAUDE_CODE_LINES.slice(0, 2), '/plugin install qoq-fullstack@qoq-agent-skills'].join(
        '\n'
      )
    );
  });

  test('on /, the "npx skills" tab copies the manual skills commands including mattpocock/skills', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).waitFor({ state: 'attached' });
    await page.locator('[data-install]').getByRole('tab', { name: 'npx skills' }).click();
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).click();

    const copied = await page.evaluate(() => navigator.clipboard.readText());

    expect(copied.replace(/\n$/u, '')).toBe(
      [
        'npx skills add ladamczyk-it/qoq --skill qoq',
        'npx skills add mattpocock/skills',
        'npx skills add DietrichGebert/ponytail',
      ].join('\n')
    );
  });

  test('on /fullstack, the "npx skills" tab copies the manual skills commands including qoq-fullstack and mattpocock/skills', async ({
    page,
  }) => {
    await page.goto('/fullstack');
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).waitFor({ state: 'attached' });
    await page.locator('[data-install]').getByRole('tab', { name: 'npx skills' }).click();
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).click();

    const copied = await page.evaluate(() => navigator.clipboard.readText());

    expect(copied.replace(/\n$/u, '')).toBe(
      [
        'npx skills add ladamczyk-it/qoq --skill qoq-fullstack --skill qoq',
        'npx skills add mattpocock/skills',
        'npx skills add DietrichGebert/ponytail',
      ].join('\n')
    );
  });

  test('on /, the "CLI only" tab copies the CLI command', async ({ page }) => {
    await page.goto('/');
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).waitFor({ state: 'attached' });
    await page.locator('[data-install]').getByRole('tab', { name: 'CLI only' }).click();
    await page.locator(`${ACTIVE_PANEL} ${COPY}`).click();

    const copied = await page.evaluate(() => navigator.clipboard.readText());

    expect(copied.replace(/\n$/u, '')).toBe('npx -y @ladamczyk/qoq-cli --init');
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('/ shows the copy button without hover', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator(`${ACTIVE_PANEL} ${COPY}`)).toHaveCSS('opacity', '1');
  });
});

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('/ keeps the copy button opaque while the pointer is over the code only', async ({
    page,
  }) => {
    await page.goto('/');

    const button = page.locator(`${ACTIVE_PANEL} ${COPY}`);

    await button.waitFor({ state: 'attached' });
    await page.locator(`${ACTIVE_PANEL} pre`).hover({ position: { x: 5, y: 5 } });

    await expect(button).toHaveCSS('opacity', '1');
  });

  test('/delivery caps the install block at 560px', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-install]')).toHaveCSS('max-width', '560px');
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('/delivery still contains the plugin install command', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-install]')).toContainText(
      '/plugin install qoq@qoq-agent-skills'
    );
  });
});

test('/delivery main has no "Read the docs" link', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-install]')).toHaveCount(1);
  await expect(page.locator('main').getByRole('link', { name: 'Read the docs' })).toHaveCount(0);
});

test('/delivery main has no "Install" heading', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-install]')).toHaveCount(1);
  await expect(
    page.locator('main').getByRole('heading', { name: 'Install', exact: true })
  ).toHaveCount(0);
});

test('/fullstack offers "Claude Code" and "npx skills" tabs, and no "CLI only" tab', async ({
  page,
}) => {
  await page.goto('/fullstack');

  const tabs = page.locator('[data-install] [role=tab]');

  await expect(tabs).toHaveCount(2);
  await expect(tabs).toHaveText(['Claude Code', 'npx skills']);
});

for (const path of ['/', '/delivery', '/fullstack', '/why']) {
  test(`${path} install block notes marketplace dependency auto-install and mattpocock-skills`, async ({
    page,
  }) => {
    await page.goto(path);

    const install = page.locator('[data-install]');

    await expect(install).toContainText(/Preferred\b[^.]*\bmattpocock-skills\b[^.]*\bponytail\b/u);
    await expect(install).not.toContainText('/plugin install mattpocock-skills');
  });
}

test('/why offers a "CLI only" tab', async ({ page }) => {
  await page.goto('/why');

  await expect(page.locator('[data-install]').getByRole('tab', { name: 'CLI only' })).toHaveCount(
    1
  );
});

test('/fullstack main has no "Read the docs" link', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('[data-install]')).toHaveCount(1);
  await expect(page.locator('main').getByRole('link', { name: 'Read the docs' })).toHaveCount(0);
});

for (const path of ['/fullstack', '/why']) {
  test(`${path} main has no "Install" heading`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('[data-install]')).toHaveCount(1);
    await expect(
      page.locator('main').getByRole('heading', { name: 'Install', exact: true })
    ).toHaveCount(0);
  });
}
