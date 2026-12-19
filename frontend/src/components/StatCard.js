export default function StatCard({ label, value, change, icon: Icon }) {
  return (
    <article className="card stat-card">
      <div className="stat-top">
        <span>{label}</span>
        {Icon ? <Icon size={18} aria-hidden="true" /> : null}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{change}</div>
    </article>
  );
}
