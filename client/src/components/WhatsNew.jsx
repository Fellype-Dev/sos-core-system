import { useState } from 'react';
import { ChevronDown, Megaphone } from 'lucide-react';

// Adicione a atualização mais recente no início, com um novo id.
const updates = [
  {
    id: 'frequencia-retroativa',
    title: 'Listas de presença do SOS e do SISC',
    items: [
      'Esqueceu de lançar a presença? Em “Lançar Lista de Presença”, escolha a data da atividade e confira os participantes antes de salvar.',
      'Para corrigir uma presença, falta ou justificativa, abra o histórico, encontre a lista e clique em “Editar”.',
    ],
  },
];

export default function WhatsNew() {
  const key = 'sigu:novidades';
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem(key) !== updates[0].id;
    } catch {
      return true;
    }
  });

  function toggle() {
    setExpanded(!expanded);
    try {
      if (expanded) localStorage.setItem(key, updates[0].id);
      else localStorage.removeItem(key);
    } catch {
      // O card continua funcionando sem armazenamento local.
    }
  }

  return (
    <section className="rounded-2xl border border-indigo-100 bg-indigo-50/60 text-slate-800">
      <button type="button" onClick={toggle} aria-expanded={expanded} aria-controls="sigu-news"
        className="flex w-full items-center gap-3 p-4 text-left font-bold text-indigo-900">
        <Megaphone className="h-5 w-5" />
        Novidades do SIGU
        <ChevronDown className={expanded ? 'ml-auto rotate-180' : 'ml-auto'} />
      </button>
      <div id="sigu-news" hidden={!expanded} className="space-y-4 px-5 pb-5 sm:pl-12">
        {updates.map(({ id, title, items }) => (
          <div key={id}>
            <h2 className="text-sm font-bold">{title}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed text-slate-700">
              {items.map(item => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
