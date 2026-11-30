import { expect, test, type Page } from '@playwright/test';
import { useBooksSession } from './helpers/session';

/**
 * A missing size of an article, typed in an invoice row, is created from the
 * item sidebar and lands on the row. Needs an article "Oxford Shoe" with Shoe
 * Size and Color and a 40 / Brown variant; `BOOKS_VARIANT_TEST=1` runs it.
 */
test.skip(
  !process.env.BOOKS_VARIANT_TEST,
  'Needs an Oxford Shoe article with sizes; set BOOKS_VARIANT_TEST=1.'
);

const shots = process.env.BOOKS_SCREENSHOTS;
if (shots) {
  test.use({ deviceScaleFactor: 2 });
}

useBooksSession();

async function typeMissingItem(page: Page, schemaName: string, text: string) {
  await page.goto(`/books/edit/${schemaName}/new-variant-${Date.now()}`);
  await page.getByText('Add row').first().click();
  const item = page.getByRole('row').nth(1).getByRole('combobox').first();
  await item.click();
  await item.fill(text);
  await page.getByRole('option', { name: /^Create/ }).click();
  return item;
}

test('a missing size and color is created from its article and set on the row', async ({
  page,
}) => {
  // A size made by an earlier run would already exist.
  await page.evaluate(() =>
    fetch('/api/v2/document/Books Item/Oxford Shoe-42-BLK', {
      method: 'DELETE',
      headers: { 'X-Frappe-CSRF-Token': (window as any).csrf_token },
    })
  );
  await typeMissingItem(page, 'PurchaseInvoice', 'Oxford Shoe Black 42');

  const panel = page.getByTestId('variant-quick-create');
  // The typed words pick the article, its size and color.
  await expect(panel.getByRole('radio', { name: '42' })).toHaveAttribute(
    'aria-checked',
    'true'
  );
  await expect(panel.getByRole('radio', { name: 'Black' })).toHaveAttribute(
    'aria-checked',
    'true'
  );
  await expect(panel.getByTestId('variant-summary')).toContainText(
    'Creates Oxford Shoe - 42 / Black'
  );
  await panel.getByTestId('variant-rate').fill('3400');
  if (shots) {
    await page.screenshot({ path: `${shots}/purchase-create-variant.png` });
  }

  await panel.getByRole('button', { name: 'Create and add to row' }).click();
  await expect(panel).toHaveCount(0);
  const item = page.getByRole('row').nth(1).getByRole('combobox').first();
  await expect(item).toHaveValue('Oxford Shoe-42-BLK');
  if (shots) {
    await expect(page.getByText('Calculating…')).toHaveCount(0);
    await page.screenshot({ path: `${shots}/purchase-row-filled.png` });
  }
});

test('an existing size and color goes on the row without a new item', async ({
  page,
}) => {
  await typeMissingItem(page, 'SalesInvoice', 'Oxford 40 Brown');

  const panel = page.getByTestId('variant-quick-create');
  await expect(panel.getByTestId('variant-summary')).toContainText(
    'already exists'
  );
  if (shots) {
    await page.screenshot({ path: `${shots}/sales-existing-variant.png` });
  }

  await panel.getByRole('button', { name: 'Add to row', exact: true }).click();
  const item = page.getByRole('row').nth(1).getByRole('combobox').first();
  await expect(item).toHaveValue('Oxford Shoe-40-BRN');
});

test('a name with no size or color stays a new item', async ({ page }) => {
  await typeMissingItem(page, 'SalesInvoice', 'Shoe Polish');

  await expect(page.getByTestId('item-create-mode')).toBeVisible();
  await expect(page.getByTestId('variant-quick-create')).toBeHidden();
  await page.getByRole('radio', { name: 'From article' }).click();
  await expect(page.getByTestId('variant-quick-create')).toBeVisible();
  if (shots) {
    await page.screenshot({ path: `${shots}/pick-article.png` });
  }
});
