export function Input({ label, id, className = '', ...props }) {
  return (
    <label className="field" htmlFor={id}>
      {label ? <span className="field-label">{label}</span> : null}
      <input id={id} className={`input ${className}`} {...props} />
    </label>
  );
}

export function Select({ label, id, children, className = '', ...props }) {
  return (
    <label className="field" htmlFor={id}>
      {label ? <span className="field-label">{label}</span> : null}
      <select id={id} className={`select ${className}`} {...props}>
        {children}
      </select>
    </label>
  );
}

export function Textarea({ label, id, className = '', ...props }) {
  return (
    <label className="field" htmlFor={id}>
      {label ? <span className="field-label">{label}</span> : null}
      <textarea id={id} className={`textarea ${className}`} {...props} />
    </label>
  );
}
