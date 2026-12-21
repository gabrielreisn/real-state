import Link from 'next/link';
import { PortableText, type PortableTextBlock, type PortableTextComponents } from '@portabletext/react';
import { FaCheck } from 'react-icons/fa6';
import { formatPrice } from '@/lib/format';

type Callout = { title?: string; text?: string; tone?: 'highlight' | 'info' };
type UnitTable = { title?: string; note?: string; rows?: { _key: string; label?: string; area?: number; price?: number }[] };

const external = (href: string) => /^https?:\/\//.test(href);

// Mirrors the Studio editor (apps/studio/schemas/property-body.ts).
const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <p className="mt-4 whitespace-pre-line">{children}</p>,
    lead: ({ children }) => <p className="mt-4 text-lg font-medium whitespace-pre-line">{children}</p>,
    h3: ({ children }) => <h3 className="mt-7 text-xl font-bold">{children}</h3>,
  },
  list: {
    bullet: ({ children }) => <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">{children}</ul>,
    number: ({ children }) => <ol className="mt-4 list-decimal space-y-1 pl-5">{children}</ol>,
  },
  listItem: {
    bullet: ({ children }) => (
      <li className="flex items-start gap-2.5">
        <FaCheck aria-hidden className="mt-1 shrink-0 text-sm text-brand" />
        <span>{children}</span>
      </li>
    ),
  },
  marks: {
    link: ({ children, value }: { children: React.ReactNode; value?: { href?: string } }) =>
      value?.href ? (
        <a
          href={value.href}
          className="font-medium text-brand underline underline-offset-2"
          {...(external(value.href) ? { target: '_blank', rel: 'noreferrer' } : {})}
        >
          {children}
        </a>
      ) : (
        <>{children}</>
      ),
    propertyLink: ({ children, value }: { children: React.ReactNode; value?: { href?: string | null } }) =>
      value?.href ? (
        <Link href={value.href} className="font-medium text-brand underline underline-offset-2">
          {children}
        </Link>
      ) : (
        <>{children}</>
      ),
  },
  types: {
    callout: ({ value }: { value: Callout }) => (
      <aside
        className={`mt-6 rounded-lg border-l-4 p-4 ${value.tone === 'info' ? 'border-navy bg-mist' : 'border-brand bg-brand/5'}`}
      >
        {value.title ? <p className="font-bold">{value.title}</p> : null}
        {value.text ? <p className={`whitespace-pre-line ${value.title ? 'mt-1' : ''}`}>{value.text}</p> : null}
      </aside>
    ),
    unitTable: ({ value }: { value: UnitTable }) => {
      const rows = value.rows ?? [];
      if (rows.length === 0) return null;
      const hasArea = rows.some((row) => row.area);
      return (
        <figure className="mt-6">
          {value.title ? <figcaption className="mb-3 text-xl font-bold">{value.title}</figcaption> : null}
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-left">
              <thead className="bg-mist text-sm text-slate">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Unidade</th>
                  {hasArea ? <th scope="col" className="px-4 py-2.5 font-medium">Área</th> : null}
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row._key} className="border-t border-line">
                    <td className="px-4 py-3">{row.label}</td>
                    {hasArea ? <td className="px-4 py-3 whitespace-nowrap">{row.area ? `${row.area} m²` : '—'}</td> : null}
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                      {typeof row.price === 'number' ? formatPrice(row.price) : 'Sob consulta'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {value.note ? <p className="mt-2 text-sm text-slate">{value.note}</p> : null}
        </figure>
      );
    },
  },
};

export function PropertyDescription({ blocks, notes }: { blocks: PortableTextBlock[]; notes: string[] }) {
  return (
    <>
      <PortableText value={blocks} components={components} />
      {notes.length > 0 ? (
        <div className="mt-6 space-y-2 border-l-2 border-line pl-4 text-sm text-slate">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}
    </>
  );
}
