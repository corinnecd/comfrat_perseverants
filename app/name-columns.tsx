/** Noms en trois colonnes, dans l'ordre alphabétique de haut en bas. */
export default function NameColumns({names}: {names: string[]}) {
  return <ul className="name-columns" style={{gridTemplateRows: `repeat(${Math.ceil(names.length / 3)}, auto)`}}>{names.map((n, i) => <li key={i + n}>{n}</li>)}</ul>;
}
