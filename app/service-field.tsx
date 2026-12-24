'use client';
import {useState} from 'react';
import {HandHeart} from 'lucide-react';

/**
 * « Dans quel département sers-tu ? » (service à l'église) — Je sers / Je ne sers pas, puis le nom du département.
 * Sans `value` : champs de formulaire classiques (name="serves" et name="service_department"), lus par FormData.
 * Avec `value` + `onChange` : champs contrôlés (formulaires de modification).
 */
export default function ServiceField({required = false, value, department, onChange}: {
  required?: boolean; value?: string; department?: string;
  onChange?: (serves: string, department: string) => void;
}) {
  const controlled = onChange !== undefined;
  const [localServes, setLocalServes] = useState('');
  const [localDept, setLocalDept] = useState('');
  const serves = controlled ? value || '' : localServes;
  const dept = controlled ? department || '' : localDept;
  const pick = (v: string) => {
    const nextDept = v === 'oui' ? dept : '';
    if (controlled) onChange!(v, nextDept); else { setLocalServes(v); setLocalDept(nextDept); }
  };
  const typeDept = (d: string) => { if (controlled) onChange!(serves, d); else setLocalDept(d); };
  return (
    <fieldset className="vehicle-field service-field">
      <legend><HandHeart size={17}/> Dans quel département sers-tu ?{!required && <small> (facultatif)</small>}</legend>
      <div className="vehicle-options">
        {[['oui', 'Je sers'], ['non', 'Je ne sers pas']].map(([v, l]) => (
          <label key={v} className="vehicle-option">
            <input type="radio" name="serves" value={v} required={required} checked={serves === v} onChange={() => pick(v)}/>
            <span>{l}</span>
          </label>
        ))}
      </div>
      {serves === 'oui' && (
        <label className="service-department">Nom du département
          <input name="service_department" required maxLength={200} value={dept} onChange={(e) => typeDept(e.target.value)} placeholder="Ex. : accueil, louange, intercession, enfants…"/>
        </label>
      )}
    </fieldset>
  );
}
