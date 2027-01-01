/** Texto de las notas: párrafos, viñetas ("- ") y **negritas**. */
function negritas(texto: string): React.ReactNode {
  return texto.split(/\*\*(.+?)\*\*/g).map((parte, i) =>
    i % 2 ? <strong key={i} className="font-semibold">{parte}</strong> : parte,
  );
}

const VINETA = /^\s*(?:[-*•])\s+/;

export function renderCampo(valor: unknown): React.ReactNode {
  const lineas = Array.isArray(valor)
    ? valor.map((v) => `- ${String(v).replace(VINETA, "")}`)
    : String(valor).split("\n").filter((l) => l.trim());

  const bloques: React.ReactNode[] = [];
  let lista: React.ReactNode[] = [];
  const cerrarLista = () => {
    if (!lista.length) return;
    bloques.push(
      <ul key={`l${bloques.length}`} className="list-disc space-y-2 pl-5 marker:text-green-bright">
        {lista}
      </ul>,
    );
    lista = [];
  };

  lineas.forEach((linea, i) => {
    if (VINETA.test(linea)) {
      lista.push(<li key={i}>{negritas(linea.replace(VINETA, ""))}</li>);
    } else {
      cerrarLista();
      bloques.push(<p key={i}>{negritas(linea.replace(/^#{1,6}\s+/, ""))}</p>);
    }
  });
  cerrarLista();
  return <div className="flex flex-col gap-2 break-words">{bloques}</div>;
}
