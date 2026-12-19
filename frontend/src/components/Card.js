export function Card({ children, className = '' }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function CardBody({ children, className = '' }) {
  return <div className={`card-pad ${className}`}>{children}</div>;
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="card-header">
      <div>
        <h2 className="card-title">{title}</h2>
        {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
