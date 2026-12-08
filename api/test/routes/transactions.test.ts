import { test } from 'node:test'
import * as assert from 'node:assert'
import { build } from '../helper'
import { accounts, transactions } from '../../src/db/schema'

test('set and clear a transaction note', async (t) => {
  const app = await build(t)
  const [account] = app.db.insert(accounts).values({ name: 'Mono', currency: 'UAH', balanceCents: 0 }).returning().all()
  const [tx] = app.db
    .insert(transactions)
    .values({
      accountId: account.id,
      externalId: 'x',
      time: new Date(),
      description: 'Сільпо',
      mcc: 5411,
      amountCents: -100,
    })
    .returning()
    .all()
  const note = (value: unknown) =>
    app.inject({ method: 'PATCH', url: `/api/transactions/${tx.id}`, payload: { note: value } })
  const listed = async () => (await app.inject({ url: `/api/accounts/${account.id}/transactions` })).json()[0].note

  assert.deepEqual((await note('  на день народження ')).json(), { note: 'на день народження', essential: null })
  assert.equal(await listed(), 'на день народження')
  assert.deepEqual((await note('   ')).json(), { note: null, essential: null })
  assert.equal(await listed(), null)
  assert.equal((await note('x'.repeat(1001))).statusCode, 400)
  assert.equal(
    (await app.inject({ method: 'PATCH', url: '/api/transactions/999', payload: { note: 'x' } })).statusCode,
    404,
  )
})

test('essential comes from the category, then the merchant, then the transaction', async (t) => {
  const app = await build(t)
  const [account] = app.db.insert(accounts).values({ name: 'Mono', currency: 'UAH', balanceCents: 0 }).returning().all()
  const [grocery, shop, refund] = app.db
    .insert(transactions)
    .values([
      {
        accountId: account.id,
        externalId: 'a',
        time: new Date(3000),
        description: 'Сільпо',
        mcc: 5411,
        amountCents: -100,
      },
      {
        accountId: account.id,
        externalId: 'b',
        time: new Date(2000),
        description: 'Rozetka',
        mcc: 5262,
        amountCents: -200,
      },
      {
        accountId: account.id,
        externalId: 'c',
        time: new Date(1000),
        description: 'Скасування. Rozetka',
        mcc: 5262,
        amountCents: 200,
      },
    ])
    .returning()
    .all()
  const essentials = async () =>
    Object.fromEntries(
      (await app.inject({ url: `/api/accounts/${account.id}/transactions` }))
        .json()
        .map((x: { externalId: string; essential: boolean; essentialSource: string }) => [
          x.externalId,
          `${x.essential}/${x.essentialSource}`,
        ]),
    )
  const merchant = (description: string, essential: boolean | null) =>
    app.inject({ method: 'PUT', url: '/api/categories/merchants/essential', payload: { description, essential } })
  const own = (id: number, essential: boolean | null) =>
    app.inject({ method: 'PATCH', url: `/api/transactions/${id}`, payload: { essential } })

  // supermarket is essential by default, marketplaces are not
  assert.deepEqual(await essentials(), { a: 'true/auto', b: 'false/auto', c: 'false/auto' })
  // a merchant flag covers its refunds too
  assert.equal((await merchant('ROZETKA', true)).statusCode, 204)
  assert.deepEqual(await essentials(), { a: 'true/auto', b: 'true/merchant', c: 'true/merchant' })
  // a transaction's own flag wins
  assert.equal((await own(shop.id, false)).statusCode, 200)
  assert.deepEqual(await essentials(), { a: 'true/auto', b: 'false/transaction', c: 'true/merchant' })
  assert.equal((await own(grocery.id, false)).json().essential, false)
  assert.equal((await essentials()).a, 'false/transaction')
  // null resets each level
  await own(shop.id, null)
  await merchant('Rozetka', null)
  assert.deepEqual(await essentials(), { a: 'false/transaction', b: 'false/auto', c: 'false/auto' })
  assert.equal(refund.essential, null)
  assert.equal(
    (await app.inject({ method: 'PATCH', url: `/api/transactions/${shop.id}`, payload: {} })).statusCode,
    400,
  )
  assert.equal((await merchant('Rozetka', 'yes' as unknown as boolean)).statusCode, 400)
})

test('a cancellation pairs with the purchase it reverses', async (t) => {
  const app = await build(t)
  const [account] = app.db.insert(accounts).values({ name: 'Mono', currency: 'UAH', balanceCents: 0 }).returning().all()
  const row = (
    externalId: string,
    time: number,
    description: string,
    amountCents: number,
    operationAmount?: number,
    operationCurrency?: number,
  ) => ({
    accountId: account.id,
    externalId,
    time: new Date(time),
    description,
    mcc: 5818,
    amountCents,
    operationAmount,
    operationCurrency,
  })
  app.db
    .insert(transactions)
    .values([
      // a dollar purchase cancelled at another day's rate: pairs on the dollar amount
      row('buy', 1000, 'Apple', -11000, -266, 840),
      row('undo', 3000, 'Скасування. Apple', 11917, 266, 840),
      // two equal purchases, one cancellation: only the closer earlier one pairs
      row('old', 1000, 'LASTPASS.COM', -178000, -3480, 978),
      row('new', 2000, 'LASTPASS.COM', -179000, -3480, 978),
      row('drop', 4000, 'Скасування. LASTPASS.COM', 178178, 3480, 978),
      // same amount in another currency, a partial refund, and a cancellation before its purchase pair with nothing
      row('eur', 1000, 'Steam', -500, -500, 978),
      row('usd', 2000, 'Скасування. Steam', 500, 500, 840),
      row('part', 3000, 'Скасування. Apple', 4000, 100, 840),
      row('early', 500, 'Скасування. Rozetka', 26000),
      row('late', 600, 'Rozetka', -26000),
      // rows synced before the operation columns pair on the account amount
      row('silpo', 1000, 'Сільпо', -9500),
      row('back', 2000, 'Скасування. СІЛЬПО', 9500),
      // a cancellation can add the location the purchase lacks
      row('paddle', 1000, 'PADDLE.NET* POCKETTUBE', -153633, -152516, 980),
      row('unpaddle', 2000, 'Скасування. PADDLE.NET* POCKETTUBE,LONDON,GB', 152516, 152516, 980),
      // OLX refunds come as transfers: from OLX's payout sender, or from a hidden one within 3 days
      row('olx', 1000, 'OLX', -153500),
      row('olxback', 2000, 'Від: OLX_DOSTAVKA UAPAY', 153500),
      row('sale', 2000, 'Від: OLX_DOSTAVKA UAPAY', 96000),
      row('lens', 1000, 'OLX', -1299500),
      row('hidden', 1000 + 864e5, 'Від: #traceable #traceable', 1299500),
      row('vinyl', 1000, 'OLX', -178833),
      row('tooLate', 1000 + 4 * 864e5, 'Від: #traceable #traceable', 178833),
    ])
    .run()
  const list = (await app.inject({ url: `/api/accounts/${account.id}/transactions` })).json()
  assert.deepEqual(
    list
      .filter((x: { cancelled: boolean }) => x.cancelled)
      .map((x: { externalId: string }) => x.externalId)
      .sort(),
    ['back', 'buy', 'drop', 'hidden', 'lens', 'new', 'olx', 'olxback', 'paddle', 'silpo', 'undo', 'unpaddle'],
  )
})

test('a transfer to an account without sync mirrors the transaction there and moves its balance', async (t) => {
  const app = await build(t)
  const [mono, cash, wallet, usd] = app.db
    .insert(accounts)
    .values([
      { name: 'Mono', currency: 'UAH', balanceCents: 0, monoAccountId: 'm' },
      { name: 'Cash', currency: 'UAH', balanceCents: 1000 },
      { name: 'Wallet', currency: 'UAH', balanceCents: 0 },
      { name: 'Dollars', currency: 'USD', balanceCents: 0 },
    ])
    .returning()
    .all()
  const [atm] = app.db
    .insert(transactions)
    .values({
      accountId: mono.id,
      externalId: 'atm',
      time: new Date(),
      description: 'Банкомат',
      mcc: 6011,
      amountCents: -50000,
    })
    .returning()
    .all()
  const link = (accountId: number | null, id = atm.id) =>
    app.inject({ method: 'PUT', url: `/api/transactions/${id}/transfer`, payload: { accountId } })
  const balance = (id: number) =>
    app.db
      .select()
      .from(accounts)
      .all()
      .find((a: { id: number }) => a.id === id)!.balanceCents
  const list = async (id: number) => (await app.inject({ url: `/api/accounts/${id}/transactions` })).json()

  assert.equal((await link(cash.id)).statusCode, 204)
  assert.equal(balance(cash.id), 51000)
  const [source] = await list(mono.id)
  assert.equal(source.category, 'own')
  assert.equal(source.transferAccountId, cash.id)
  const [mirror] = await list(cash.id)
  assert.equal(mirror.amount, 500)
  assert.equal(mirror.category, 'own')
  assert.equal((await link(null, mirror.id)).statusCode, 400)

  assert.equal((await link(wallet.id)).statusCode, 204)
  assert.equal(balance(cash.id), 1000)
  assert.equal(balance(wallet.id), 50000)
  assert.equal((await list(cash.id)).length, 0)

  assert.equal((await link(null)).statusCode, 204)
  assert.equal(balance(wallet.id), 0)
  const [unlinked] = await list(mono.id)
  assert.equal(unlinked.transferAccountId, null)
  assert.equal(unlinked.categorySource, 'auto')

  assert.equal((await link(usd.id)).statusCode, 400)
  assert.equal((await link(mono.id)).statusCode, 400)
  assert.equal((await link(999)).statusCode, 400)
})
