import { useState, type FormEvent } from 'react'
import { AccountRow } from './AccountRow'
import { Allocation } from './Allocation'
import { Assets } from './Assets'
import { BalanceHistory } from './BalanceHistory'
import { ErrorBanner } from '../../components/ErrorBanner'
import { InfoTip } from '../../components/InfoTip'
import { KindToggle } from '../../components/KindToggle'
import { MoneyInput } from '../../components/MoneyInput'
import { Skeleton } from '../../components/Skeleton'
import { Landmark } from 'lucide-react'
import { CurrencyIcon } from '../../components/icons'
import { api } from '../../lib/api'
import { useFinance } from '../../lib/finance'
import { format, formatRate, symbols } from '../../lib/format'
import { card, muted, inputBox, button } from '../../lib/styles'
import { currencies, type Currency, type AccountKind, type Account } from '../../lib/types'

export function Balances() {
  const {
    accounts,
    setAccounts,
    rates,
    transactions,
    error,
    setError,
    currency: chartCurrency,
    convert,
    convertOn,
    totalIn,
    assets,
    ownedIn,
  } = useFinance({ withTransactions: true })
  const [name, setName] = useState('')
  const [balance, setBalance] = useState('')
  const [currency, setCurrency] = useState<Currency>('UAH')
  const [kind, setKind] = useState<AccountKind>('bank')

  async function add(e: FormEvent) {
    e.preventDefault()
    try {
      // api refetches the accounts before it returns, which already lists the new one
      await api('/accounts', {
        method: 'POST',
        body: JSON.stringify({ name, currency, kind, balance: Number(balance) }),
      })
      setName('')
      setBalance('')
      setError('')
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function move(index: number, by: -1 | 1) {
    const previous = accounts
    const next = [...accounts]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    setAccounts(next)
    try {
      await api('/accounts/order', { method: 'PUT', body: JSON.stringify({ ids: next.map((a) => a.id) }) })
    } catch (err) {
      setAccounts(previous)
      setError(`Reorder: ${(err as Error).message}`)
    }
  }

  const removeAccount = (id: number) => setAccounts((list) => list.filter((a) => a.id !== id))
  const replace = (updated: Account) => setAccounts((list) => list.map((a) => (a.id === updated.id ? updated : a)))

  return (
    <>
      <header className="flex items-center gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl tracking-tight text-zinc-900 dark:text-zinc-100">Balances</h1>
        <InfoTip label="About balances">
          USD, EUR and UAH accounts, converted at the National Bank of Ukraine rate.{' '}
          <a href="#/about?term=rates" className="underline">
            More…
          </a>
        </InfoTip>
      </header>

      <ErrorBanner>{error}</ErrorBanner>

      {/* desktop: the overview on the left, accounts beside it; phones and tablets: one column */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_28rem] xl:grid-cols-[minmax(0,1fr)_32rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:gap-4">
          {/* the total in the budget's currency, the one the charts below use, then the same total in the others */}
          <section className={card}>
            <p className={`flex items-center gap-2 ${muted}`}>
              <CurrencyIcon currency={chartCurrency} /> Total in {chartCurrency}
            </p>
            <p className="mt-1 truncate text-2xl font-semibold text-zinc-900 tabular-nums sm:text-3xl dark:text-zinc-100">
              {rates ? format(totalIn(chartCurrency)!, chartCurrency) : <Skeleton />}
            </p>
            {rates && (
              <>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-600 tabular-nums dark:text-zinc-300">
                  {currencies
                    .filter((c) => c !== chartCurrency)
                    .map((c) => (
                      <span key={c} className="flex items-center gap-1.5">
                        <CurrencyIcon currency={c} /> {format(totalIn(c)!, c)}
                      </span>
                    ))}
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <Landmark /> NBU rate · {rates.date}
                  </span>
                  {currencies
                    .filter((c) => c !== 'UAH')
                    .map((c) => (
                      <span key={c}>
                        1 {symbols[c]} = {formatRate(rates.rates[c])} ₴
                      </span>
                    ))}
                </p>
              </>
            )}
          </section>

          <BalanceHistory
            accounts={accounts}
            transactions={transactions}
            convertOn={convertOn}
            currency={chartCurrency}
          />

          <Allocation accounts={accounts} convert={convert} />

          <Assets
            assets={assets}
            cash={totalIn(chartCurrency)}
            owned={ownedIn(chartCurrency)}
            currency={chartCurrency}
          />
        </div>

        {/* the container lets account rows lay out by the list's width, not the screen's */}
        <section className={`${card} @container lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto`}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Accounts</h2>
            <span className={muted}>{accounts.length}</span>
          </div>
          <ul className="mt-2 divide-y divide-zinc-200 dark:divide-zinc-800">
            {accounts.map((a, i) => (
              <AccountRow
                key={`${a.id}-${a.updatedAt}`}
                account={a}
                onSaved={replace}
                onDeleted={removeAccount}
                onMoveUp={i > 0 ? () => move(i, -1) : undefined}
                onMoveDown={i < accounts.length - 1 ? () => move(i, 1) : undefined}
              />
            ))}
          </ul>
          {accounts.length === 0 && (
            <p className={`py-6 text-center ${muted}`}>No accounts yet. Add your first one below.</p>
          )}

          <form
            className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/50"
            onSubmit={add}
          >
            <input
              placeholder="Account name"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Account name"
              className={`min-w-40 flex-1 px-3 py-2 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 ${inputBox}`}
            />
            <KindToggle value={kind} onChange={setKind} />
            <div className="w-56">
              <MoneyInput
                label="Balance"
                required
                placeholder="Balance"
                value={balance}
                onChange={setBalance}
                currency={currency}
                onCurrency={setCurrency}
              />
            </div>
            <button className={button}>Add account</button>
          </form>
        </section>
      </div>
    </>
  )
}
