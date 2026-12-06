'use client';

import { methodFields, methodTitle, REGIONS, type PaymentMethod, type RegionCode } from '@/lib/payment-methods-types';
import { CopyButton } from './CopyButton';

/** "Otras formas de ayudar": datos para transferir, agrupados por país. */
export function OtherPaymentMethods({ methods }: { methods: PaymentMethod[] }) {
  if (methods.length === 0) return null;
  const regions = [...new Set(methods.map((m) => m.region))] as RegionCode[];
  return (
    <section aria-labelledby="otras-formas" className="mx-auto mt-10 max-w-2xl">
      <h2 id="otras-formas" className="text-center text-2xl font-bold text-slate-800">
        Otras formas de ayudar
      </h2>
      <p className="mt-1 text-center text-sm text-slate-500">
        Si no podés pagar con Mercado Pago, también podés aportar por estos medios.
      </p>
      <div className="mt-4 space-y-5">
        {regions.map((region) => (
          <div key={region}>
            <h3 className="mb-2 font-semibold text-slate-700">
              {REGIONS[region].flag} {REGIONS[region].label}
            </h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {methods
                .filter((m) => m.region === region)
                .map((method) => (
                  <li key={method.id} className="rounded-2xl bg-white/90 p-4 text-sm shadow-sm ring-1 ring-violet-100">
                    <p className="font-semibold text-violet-700">{methodTitle(method)}</p>
                    <dl className="mt-2 space-y-1.5">
                      {methodFields(method)
                        .filter((row) => !(method.kind === 'other' && row.label === 'Nombre del medio'))
                        .map((row) => (
                          <div key={row.label} className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <dt className="text-xs text-slate-400">{row.label}</dt>
                              <dd className="break-all font-medium text-slate-700">{row.value}</dd>
                            </div>
                            <CopyButton value={row.value} label={row.label} />
                          </div>
                        ))}
                    </dl>
                    {method.instructions && <p className="mt-2 text-slate-500">{method.instructions}</p>}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
